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
  ControlValveTool -- the control-valve chapter (C509), a handbook chapter
  with a live engine (C535, docs/design/c535-handbook-chapter.md).  The prose
  is DATA (controlValveLesson.ts), the arithmetic is controlValveMath.ts's,
  the drawings controlValveDrawings.tsx's; LessonDocument draws the chapter.

  FORM.  The opening paragraph (the summary) and the authority of the line on
  screen; the pressure-balance figure with its controls, drawn by the engine
  at once; then one section per quantity (flow coefficient, inherent
  characteristics, authority, installed characteristic, valve gain,
  rangeability, choked flow, fail position), each with a worked example
  computed from the run on screen; problems and limits last.

  WHAT IS THE ENGINE'S.  The pump and the pipe
  (pumpSystem01_operating_point, swept over the flow, choupoSolve in the
  browser): the pump's rise and head, the line's drop, static head and
  velocity are READ; the valve's authority comes from them, never from a typed
  number.  The water's vapour pressure is a choupoProps run (purelaws02, its
  first temperature moved to the control's).  What is the PAGE's, and marked
  so: the flow coefficient (the engine's valve unit takes a downstream
  pressure only), the three inherent characteristics (conventions), the
  installed-flow relation, the gain, the turndown, and the choking arithmetic,
  which is letdown.ts's.  The fail-position section is AUTHORED text, marked
  as not computed.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { Alert, Anchor, Badge, Box, Button, Group, Loader, SegmentedControl, Stack, Table,
  Text, Title } from "@mantine/core";

import { useCaseFilesRun, useMethodRun, type MethodRunState } from "../../case/methodRun.js";
import { tutorialByName } from "../../cases/tutorials.js";
import {
  CV_LINE_WITNESS, CV_PROPS_WITNESS, CV_WATER_T_MAX, CV_WATER_T_MIN, CV_SHAPES, N1_M3H_BAR,
  R_DEFAULT, SHAPE_LABEL, X_MIN_DEFAULT, capacityForFlow, deviationOpening, engineValveDrop,
  equivalentK, gainRange, inherent, installedFlow, installedTurndown, lineDensity, loopGain,
  maxFlowOfCapacity, minControllableFlow, openingForFlow, quadraticityRatio, readLine, readPsatWater,
  siFlowCoefficient, sizeValve, splitAt, tradeFlowCoefficient, volumetricFlow, waterCase, type Shape,
} from "./controlValveMath.js";
import {
  CurveChart, HUE_A, HUE_B, HUE_C, SeriesLoopDrawing, type CurveSeries,
} from "./controlValveDrawings.js";
import {
  CV_LIMITS, CV_OPENING, CV_QUIZ, CV_STEPS, FAIL_SERVICES, type FailAction,
} from "./controlValveLesson.js";
import {
  cavitationIndex, chokedLiquidDrop, FL_DEFAULT, liquidCriticalRatioFactor, liquidRegime, recordScalar,
} from "./letdown.js";
import { DEFAULT_PUMP_KNOBS, findPumpSystemSweep, pumpSystemOverrides } from "./PumpSystemTool.js";
import { KnobSlider, PanelNote } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark, type EngineRun } from "./origin.js";
import { setActiveMethodTool } from "./registry.js";

const KNOB_GRID = {
  display: "grid", gap: 12,
  gridTemplateColumns: "repeat(auto-fit, minmax(min(200px, 100%), 1fr))",
} as const;
const BORDER = "1px solid var(--mantine-color-default-border)";

const fx = (v: number | null | undefined, d: number): string =>
  typeof v === "number" && Number.isFinite(v) ? v.toFixed(d) : "—";
const bar = (pa: number | undefined, d = 2): string =>
  typeof pa === "number" && Number.isFinite(pa) ? (pa / 1e5).toFixed(d) : "—";

function Figure({ children, caption }: { children: React.ReactNode; caption: React.ReactNode }): JSX.Element {
  return (
    <Box component="figure" m={0} mt={8} mb={8} style={{ minWidth: 0 }}>
      {children}
      <Text component="figcaption" size="xs" c="dimmed" mt={4}
        style={{ whiteSpace: "normal", overflowWrap: "anywhere", lineHeight: 1.35 }}>
        {caption}
      </Text>
    </Box>
  );
}

function PanTable({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder withColumnBorders fz="xs" mt={6}>{children}</Table>
    </Box>
  );
}

function Waiting({ runs, what }: { runs: MethodRunState[]; what: string }): JSX.Element | null {
  const err = runs.find((r) => r.err !== null)?.err ?? null;
  if (err !== null) {
    return (
      <Alert color="red" variant="light" title="The engine reported an error: its message, verbatim">
        <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{err}</Text>
      </Alert>
    );
  }
  if (runs.some((r) => r.busy || r.result === null)) {
    return (
      <Group gap="sm" wrap="nowrap" align="center" data-cv-waiting="">
        <Loader size="xs" />
        <Text size="xs" c="dimmed">{what}</Text>
      </Group>
    );
  }
  return null;
}

function ShapePicker({ value, onChange }: { value: Shape; onChange: (s: Shape) => void }): JSX.Element {
  return (
    <SegmentedControl size="xs" fullWidth value={value} onChange={(v) => onChange(v as Shape)}
      data={CV_SHAPES.map((s) => ({ value: s, label: SHAPE_LABEL[s] }))} aria-label="inherent characteristic" />
  );
}

const grid = (n: number, x0 = 0, x1 = 1): number[] =>
  Array.from({ length: n + 1 }, (_, i) => x0 + ((x1 - x0) * i) / n);

const CARD = { border: BORDER, borderRadius: 6 } as const;
const MONO = { size: "xs", ff: "monospace" } as const;

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

/** The gain band the Control Valve Handbook gives as a guideline (section 2.1.4): 4:1. */
const GAIN_BAND = 4;

const SHAPE_STYLE: Record<Shape, { color: string; dash?: string; labelX: number; dy: number }> = {
  linear: { color: HUE_A, labelX: 0.55, dy: 16 },
  equalPercentage: { color: HUE_B, dash: "7 4", labelX: 0.8, dy: 46 },
  quickOpening: { color: HUE_C, dash: "2 3", labelX: 0.2, dy: -26 },
};

export function ControlValveTool(): JSX.Element {
  // ---- state ----------------------------------------------------------------
  const [W, setW] = useState(DEFAULT_PUMP_KNOBS.W_shaft);
  const [ratedKmolH, setRated] = useState(2880);   // 0.8 kmol/s: a sweep point
  const [minKmolH, setMin] = useState(1440);       // 0.4 kmol/s: the sweep's lowest
  const [opening, setOpening] = useState(0.6);
  const [R, setR] = useState(R_DEFAULT);
  const [shape, setShape] = useState<Shape>("linear");
  const [aOverride, setAOverride] = useState<number | null>(null);
  const [xMin, setXMin] = useState(X_MIN_DEFAULT);
  const [startScale, setStartScale] = useState(0.6);
  const [gmLow, setGmLow] = useState(3);
  const [FL, setFL] = useState(FL_DEFAULT);
  const [Tw, setTw] = useState(300);
  const [service, setService] = useState(FAIL_SERVICES[0]!.id);
  const [action, setAction] = useState<FailAction>("closed");
  const [qLoadOverride, setQLoadOverride] = useState<number | null>(null);

  // ---- the engine runs ------------------------------------------------------
  const knobs = useMemo(() => ({ ...DEFAULT_PUMP_KNOBS, W_shaft: W }), [W]);
  const lineRun = useMethodRun(CV_LINE_WITNESS, pumpSystemOverrides(knobs),
    JSON.stringify(knobs), "choupoSolve");
  const propsRun = useCaseFilesRun(() => waterCase(Tw), String(Tw), "choupoProps");
  const sweep = useMemo(() => findPumpSystemSweep(lineRun.result?.csvFiles), [lineRun.result]);
  const Psat = readPsatWater(propsRun.result);
  const Pc = (recordScalar(tutorialByName(CV_PROPS_WITNESS)?.files.rawFiles, "water", "Pc") ?? NaN) * 1e5;

  const rated = useMemo(() => readLine(sweep, ratedKmolH / 3600), [sweep, ratedKmolH]);
  const low = useMemo(() => readLine(sweep, minKmolH / 3600), [sweep, minKmolH]);
  const sizing = useMemo(() => sizeValve(rated), [rated]);
  const aEngine = sizing?.a ?? null;
  const a = aOverride ?? aEngine ?? 0.5;
  const qLow = rated && low ? low.F / rated.F : 0.5;

  const lineEngine: EngineRun = {
    mode: "live", case: CV_LINE_WITNESS, busy: lineRun.busy,
    responds: ["pump shaft power"], runKey: JSON.stringify(knobs),
  };
  const propsEngine: EngineRun = {
    mode: "live", case: CV_PROPS_WITNESS, busy: propsRun.busy,
    responds: ["water temperature"], runKey: String(Tw),
  };
  /** The origin marks of a worked example on the line's run. */
  const marks = (arithmetic: string, set: readonly string[] = ["pump shaft power", "rated flow"]) => (
    <Group gap={6} wrap="wrap">
      <OriginMark of={["engine", "assumption"]} run={lineEngine} set={set} />
      <OriginMark of="page" arithmetic={arithmetic} />
    </Group>
  );
  const pending = (
    <Text size="xs" c="dimmed" data-example-pending="">
      The numbers of this example are read from the engine&apos;s run and appear when it has finished.
    </Text>
  );

  const aStatus = aOverride !== null
    ? `a = ${fx(aOverride, 2)}, set by hand (the engine's line gives ${fx(aEngine, 2)})`
    : aEngine !== null ? `a = ${fx(aEngine, 2)}, from the engine's line at the rated flow`
    : "a = 0.50, a placeholder until the engine has run";

  const aControl = (
    <Box mt={8} style={KNOB_GRID}>
      <KnobSlider knob={{ id: "a", label: "authority a", min: 0.05, max: 1, step: 0.01 }}
        value={Math.round(a * 100) / 100} onChange={(v) => setAOverride(v)} />
      <Stack gap={4} justify="flex-end">
        <Text size="xs" c="dimmed" data-cv-a-status="">{aStatus}</Text>
        <Button size="xs" variant="light" disabled={aOverride === null || aEngine === null}
          onClick={() => setAOverride(null)}>use the engine&apos;s a again</Button>
      </Stack>
    </Box>
  );

  // ---- the pressure balance: figure, controls, the engine's table --------------
  const lin = installedFlow(opening, a);
  const split = sizing ? splitAt(sizing.Pt, a, lin) : null;
  const card1 = (
    <Box data-cv-card="series">
      <OriginMark of={["engine", "page", "assumption"]} run={lineEngine}
        set={["pump shaft power", "rated flow", "minimum flow", "valve opening"]}
        note="the pump's rise and the line's drop are the engine's (pumpSystem01 swept over the flow, run in this browser); the valve is the page's linear valve, moved by the opening control" />
      <Box mt={8}><Waiting runs={[lineRun]} what="the engine is running the pump and the line over the flow" /></Box>
      {rated && sizing === null && (
        <Alert color="orange" variant="light" mt={8} data-cv-unsizable="">
          At {fx(rated.F * 3600, 0)} kmol/h the line alone takes all that the pump gives
          ({bar(rated.systemDP)} bar against a rise of {bar(rated.pumpDP)} bar): a valve cannot be sized
          at this rated flow. A lower rated flow or a higher shaft power restores a share for the valve.
        </Alert>
      )}
      {rated && sizing && split && (
        <Figure caption={<>Pressure balance of the line, in bar, with the pump&apos;s rise held at its value at the rated flow: the static head (green) is the
          engine&apos;s; the line (orange) and the valve (blue) share the rest of the pump&apos;s rise.
          Wide open at the rated flow the valve takes {bar(sizing.dpValveOpen)} bar of
          the {bar(sizing.Pt)} bar the two share: authority {fx(sizing.a, 2)}. At the opening
          x = {fx(opening, 2)} of a linear valve the flow is {fx(lin * 100, 0)} % of the rated flow and
          the valve holds {bar(split.valve)} bar.</>}>
          <SeriesLoopDrawing elevation={rated.elevation} line={split.line} valve={split.valve}
            opening={opening} />
        </Figure>
      )}
      <Box mt={8} style={KNOB_GRID}>
        <KnobSlider knob={{ id: "W", label: "pump shaft power", unit: "kW", min: 1, max: 20, step: 0.5 }}
          value={W} onChange={setW} />
        <KnobSlider knob={{ id: "rated", label: "rated flow (valve wide open)", unit: "kmol/h", min: 1800, max: 5400, step: 360 }}
          value={ratedKmolH} onChange={setRated} />
        <KnobSlider knob={{ id: "min", label: "minimum flow", unit: "kmol/h", min: 1440, max: 3600, step: 360 }}
          value={minKmolH} onChange={setMin} />
        <KnobSlider knob={{ id: "x", label: "valve opening x", min: 0.05, max: 1, step: 0.01 }}
          value={opening} onChange={setOpening} />
      </Box>
      <PanTable>
        <Table.Thead>
          <Table.Tr><Table.Th>from the engine</Table.Th><Table.Th>at the rated flow</Table.Th><Table.Th>at the minimum flow</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          <Table.Tr><Table.Td>flow [kmol/h]</Table.Td><Table.Td>{fx(rated ? rated.F * 3600 : undefined, 0)}</Table.Td><Table.Td>{fx(low ? low.F * 3600 : undefined, 0)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>pump&apos;s pressure rise [bar]</Table.Td><Table.Td>{bar(rated?.pumpDP)}</Table.Td><Table.Td>{bar(low?.pumpDP)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>line: friction and fittings [bar]</Table.Td><Table.Td>{bar(rated?.lineLoss, 3)}</Table.Td><Table.Td>{bar(low?.lineLoss, 3)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>static head [bar]</Table.Td><Table.Td>{bar(rated?.elevation, 3)}</Table.Td><Table.Td>{bar(low?.elevation, 3)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>remainder for the valve [bar]</Table.Td><Table.Td>{rated ? bar(engineValveDrop(rated)) : "—"}</Table.Td><Table.Td>{low ? bar(engineValveDrop(low)) : "—"}</Table.Td></Table.Tr>
        </Table.Tbody>
      </PanTable>
      <PanelNote>
        Runs {CV_LINE_WITNESS} (a 13-point sweep of the feed flow) with the shaft power of
        the control. The rated and the minimum flow are read at the nearest sweep point. The pump curve and
        the system curve of the same case are the subject of the{" "}
        <Anchor component="button" type="button" onClick={() => setActiveMethodTool("pump-system")}>pump and system chapter</Anchor>.
      </PanelNote>
    </Box>
  );

  // ---- Example 1: the remainder at the rated flow ------------------------------
  const Qrated = rated ? volumetricFlow(rated, knobs.D) : undefined;
  const example1 = (
    <Example n={1} title="Pressure left for the valve at the rated flow">
      {marks("ΔP_v0 = ΔP_p − ΔP_line − ΔP_z;  Q = v·πD²/4;  ηW/Q is a division")}
      {!rated ? pending : (
        <>
          <Text size="sm">
            At {fx(rated.F * 3600, 0)} kmol/h the engine reports a pump rise of {bar(rated.pumpDP, 3)} bar,
            a line drop (friction and fittings) of {bar(rated.lineLoss, 3)} bar and a static head
            of {bar(rated.elevation, 3)} bar.
          </Text>
          <Text {...MONO} data-example-arithmetic="">
            ΔP_v0 = {bar(rated.pumpDP, 3)} − {bar(rated.lineLoss, 3)} − {bar(rated.elevation, 3)}
            {" "}= {bar(engineValveDrop(rated), 3)} bar
            {Qrated !== undefined && (
              <>;  Q = {fx(rated.velocity, 3)} m/s × π × ({fx(knobs.D, 2)} m)²/4 = {fx(Qrated * 3600, 1)} m³/h;
                {" "}ηW/Q = {fx(knobs.eta, 2)} × {fx(W, 1)} kW / Q = {bar(knobs.eta * W * 1000 / Qrated, 3)} bar</>
            )}
          </Text>
          <Text size="sm">
            {sizing === null
              ? "The remainder is not positive: the line takes all the pump gives at this flow."
              : "The remainder is the drop a valve must take wide open for the line to pass the rated flow. "
                + "The last figure recomputes the pump's rise from the constant-power relation with the flow "
                + "at the pipe's velocity; the engine divides by the volumetric flow at the pump inlet."}
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 2: the flow coefficient -----------------------------------------
  const rhoRated = rated ? lineDensity(rated) : undefined;
  const Cmax = sizing && Qrated !== undefined ? siFlowCoefficient(Qrated, sizing.dpValveOpen) : undefined;
  const example2 = (
    <Example n={2} title="Flow coefficient of the valve sized at the rated flow">
      {marks("C = Q/√ΔP_v0;  C_v = q/(N1·√(ΔP/G)) with G = 1 and F_P = 1;  ρ = ΔP_p/(g·H);  K = ΔP_v0/(ρv²/2)")}
      <OriginMark of="reference"
        note={`N1 = ${N1_M3H_BAR} for a flow in m³/h and pressures in bar: Control Valve Handbook, Equation Constants table`} />
      {!(rated && sizing && Qrated !== undefined && Cmax !== undefined && rhoRated !== undefined && rated.velocity !== undefined) ? pending : (
        <>
          <Text {...MONO} data-example-arithmetic="">
            Q = {fx(Qrated * 3600, 1)} m³/h = {Qrated.toExponential(3)} m³/s;  ΔP_v0 = {bar(sizing.dpValveOpen, 3)} bar;
            {" "}C_max = {Cmax.toExponential(3)} m³/(s·Pa^0.5);
            {" "}C_v = {fx(Qrated * 3600, 1)} / ({N1_M3H_BAR} × √{bar(sizing.dpValveOpen, 3)}) = {fx(tradeFlowCoefficient(Qrated, sizing.dpValveOpen, 1), 0)}
            {" "}(specific gravity taken as 1);
            {" "}ρ = {fx(rhoRated, 1)} kg/m³;  K = {fx(equivalentK(sizing.dpValveOpen, rhoRated, rated.velocity), 1)}
          </Text>
          <Text size="sm">
            The wide-open valve is worth {fx(equivalentK(sizing.dpValveOpen, rhoRated, rated.velocity), 1)} velocity
            heads of the {fx(knobs.D, 2)} m pipe. The density is recovered from the two forms in which the engine
            publishes the pump&apos;s rise, as a pressure and as a head of {fx(rated.head, 2)} m.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- the inherent characteristics --------------------------------------------
  const xs = grid(100);
  const inherentSeries: CurveSeries[] = CV_SHAPES.map((s) => ({
    name: SHAPE_LABEL[s], pts: xs.map((x) => [x, inherent(s, x, R)] as [number, number]),
    color: SHAPE_STYLE[s].color, dash: SHAPE_STYLE[s].dash, labelX: SHAPE_STYLE[s].labelX,
    labelDy: SHAPE_STYLE[s].dy,
  }));
  const card2 = (
    <Box data-cv-card="inherent">
      <OriginMark of={["page", "assumption"]} set={["rangeability R"]}
        note="three conventions drawn by this page; the rangeability is the control's" />
      <Box mt={8} style={KNOB_GRID}>
        <KnobSlider knob={{ id: "R", label: "rangeability R of the equal-percentage trim", min: 10, max: 200, step: 5 }}
          value={R} onChange={setR} />
      </Box>
      <Figure caption={<>The flow coefficient relative to its value wide open, against the opening,
        for the three conventional shapes, each for a constant pressure drop across the valve.
        With R = {R} the equal-percentage trim passes {fx(inherent("equalPercentage", 0, R) * 100, 1)} %
        of the full coefficient at zero opening.</>}>
        <CurveChart series={inherentSeries} xMax={1} yMax={1.05} xLabel="opening x"
          yLabel="f = C / C_max" xTicks={[0, 0.25, 0.5, 0.75, 1]} yTicks={[0, 0.5, 1]}
          aria={`Three inherent characteristics against the opening, with R = ${R}.`} />
      </Figure>
    </Box>
  );
  const example3 = (
    <Example n={3} title="Capacity fraction at half travel">
      <Group gap={6} wrap="wrap">
        <OriginMark of={["page", "assumption"]} set={["rangeability R"]}
          arithmetic="f_lin = x;  f_eq = R^(x−1);  f_qo = √x, at x = 0.5" />
      </Group>
      <Text {...MONO} data-example-arithmetic="">
        linear: {fx(inherent("linear", 0.5, R), 3)};  equal percentage (R = {R}): {R}^(−0.5) = {fx(inherent("equalPercentage", 0.5, R), 3)};
        {" "}quick opening: √0.5 = {fx(inherent("quickOpening", 0.5, R), 3)}
      </Text>
      <Text size="sm">
        At half travel the three trims pass {fx(inherent("linear", 0.5, R) * 100, 0)} %,
        {" "}{fx(inherent("equalPercentage", 0.5, R) * 100, 0)} % and {fx(inherent("quickOpening", 0.5, R) * 100, 0)} % of
        the wide-open coefficient.
      </Text>
    </Example>
  );

  // ---- Example 4: authority against the rated flow -----------------------------
  const example4 = (
    <Example n={4} title="Authority against the rated flow">
      {marks("P_t = ΔP_p − ΔP_z;  ΔP_v0 = ΔP_p − ΔP_line − ΔP_z;  a = ΔP_v0/P_t", ["pump shaft power"])}
      {!sweep ? pending : (
        <>
          <PanTable>
            <Table.Thead>
              <Table.Tr><Table.Th>rated flow [kmol/h]</Table.Th><Table.Th>pump rise [bar]</Table.Th><Table.Th>line and static head [bar]</Table.Th><Table.Th>P_t [bar]</Table.Th><Table.Th>ΔP_v0 [bar]</Table.Th><Table.Th>authority a</Table.Th></Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {sweep.F.map((F) => {
                const r = readLine(sweep, F);
                const z = sizeValve(r);
                return r === null ? null : (
                  <Table.Tr key={F} data-cv-authority-row={fx(F * 3600, 0)}
                    {...(rated && r.F === rated.F ? { style: { fontWeight: 700 } } : {})}>
                    <Table.Td>{fx(r.F * 3600, 0)}</Table.Td><Table.Td>{bar(r.pumpDP, 3)}</Table.Td>
                    <Table.Td>{bar(r.systemDP, 3)}</Table.Td><Table.Td>{bar(r.pumpDP - r.elevation, 3)}</Table.Td>
                    <Table.Td>{z ? bar(z.dpValveOpen, 3) : "—"}</Table.Td>
                    <Table.Td>{z ? fx(z.a, 2) : "not sizable"}</Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </PanTable>
          <Text size="sm">
            One row per flow of the engine&apos;s sweep; the row of the rated flow is in bold. The authority
            falls along the sweep as the pump&apos;s rise falls and the line&apos;s drop grows, and past the
            crossing of the two curves the remainder is negative.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- the installed characteristic ---------------------------------------------
  const inst = (s: Shape): CurveSeries => ({
    name: `${SHAPE_LABEL[s]}, installed`,
    pts: xs.map((x) => [x, installedFlow(inherent(s, x, R), a)] as [number, number]),
    color: SHAPE_STYLE[s].color, width: 2.8, labelX: 0.14, labelDy: -38,
  });
  const inherentOf = (s: Shape): CurveSeries => ({
    name: "inherent",
    pts: xs.map((x) => [x, inherent(s, x, R)] as [number, number]),
    color: "var(--mantine-color-dimmed)", dash: "4 4", width: 1.6, labelX: 0.72, labelDy: 24,
  });
  const xDev = deviationOpening(shape, a, R);
  const card3 = (
    <Box data-cv-card="installed">
      <OriginMark of={["page", "engine", "assumption"]} run={lineEngine} set={["trim", "authority a"]}
        note="the installed-flow relation is this page's; a is the engine's line at the rated flow unless it is set by hand" />
      <Box mt={8}><ShapePicker value={shape} onChange={setShape} /></Box>
      {aControl}
      <Figure caption={<>Installed flow (solid) and inherent characteristic (dashed) against the opening,
        for the {SHAPE_LABEL[shape]} trim at {aStatus}. The two meet at full travel; below it the
        installed flow lies above the inherent curve.
        {xDev === null
          ? " At this authority the installed flow stays within a tenth of the inherent curve at every opening."
          : <> Below the opening x = {fx(xDev, 2)} (dotted line) it is more than a tenth above it.</>}</>}>
        <CurveChart series={[inherentOf(shape), inst(shape)]} xMax={1} yMax={1.05} xLabel="opening x"
          yLabel="q = Q / Q at wide open" xTicks={[0, 0.25, 0.5, 0.75, 1]} yTicks={[0, 0.5, 1]}
          marks={xDev !== null && xDev > 0 ? [{ x: xDev, label: "+10 %", color: "var(--mantine-color-dimmed)" }] : []}
          aria={`Installed flow against the opening for the ${SHAPE_LABEL[shape]} trim at authority ${fx(a, 2)}, over the inherent curve.`} />
      </Figure>
    </Box>
  );
  const fHalf = inherent(shape, 0.5, R);
  const example5 = (
    <Example n={5} title="Installed flow at half travel">
      <Group gap={6} wrap="wrap">
        <OriginMark of={["engine", "assumption"]} run={lineEngine} set={["trim", "authority a", "rangeability R"]} />
        <OriginMark of="page" arithmetic="q = f/√(a + (1−a)f²) at x = 0.5" />
      </Group>
      <Text {...MONO} data-example-arithmetic="" data-cv-q-half="">
        {SHAPE_LABEL[shape]} trim: f(0.5) = {fx(fHalf, 3)};  a = {fx(a, 2)};
        {" "}q = {fx(fHalf, 3)}/√({fx(a, 2)} + {fx(1 - a, 2)} × {fx(fHalf, 3)}²) = {fx(installedFlow(fHalf, a), 3)}
      </Text>
      <Text size="sm">
        At half travel the installed flow is {fx(installedFlow(fHalf, a), 3)} of the wide-open flow, where the
        inherent characteristic gives {fx(fHalf, 3)}.
      </Text>
    </Example>
  );
  const modelLow = sizing ? splitAt(sizing.Pt, sizing.a, qLow).valve : undefined;
  const example6 = (
    <Example n={6} title="Valve drop at the minimum flow: constant available pressure and the engine's pump">
      {marks("model: ΔP_v = P_t(1 − (1−a)q²) with the engine's a;  engine: ΔP_v = ΔP_p − ΔP_line − ΔP_z at the minimum flow",
        ["pump shaft power", "rated flow", "minimum flow"])}
      {!(rated && low && sizing && modelLow !== undefined) ? pending : (
        <>
          <Text {...MONO} data-example-arithmetic="" data-cv-quadratic="">
            q = {fx(low.F * 3600, 0)}/{fx(rated.F * 3600, 0)} = {fx(qLow, 3)};
            {" "}model: {bar(sizing.Pt, 3)} × (1 − {fx(1 - sizing.a, 3)} × {fx(qLow, 3)}²) = {bar(modelLow, 3)} bar;
            {" "}engine: {bar(low.pumpDP, 3)} − {bar(low.lineLoss, 3)} − {bar(low.elevation, 3)} = {bar(engineValveDrop(low), 3)} bar;
            {" "}pump rise, minimum over rated: {fx(low.pumpDP / rated.pumpDP, 2)};
            {" "}line loss against flow squared, rated over minimum: {rated.F !== low.F ? fx(quadraticityRatio(rated, low), 3) : "—"}
          </Text>
          <Text size="sm">
            {rated.F === low.F
              ? "The minimum flow equals the rated flow: both figures are the wide-open drop."
              : <>Under the engine&apos;s constant-power pump the valve must take {fx(engineValveDrop(low) / modelLow, 2)} times
                the drop of the constant-pressure relation at this flow, because the pump&apos;s rise is
                {" "}{fx(low.pumpDP / rated.pumpDP, 2)} times its rated value. The line&apos;s loss follows the
                square of the flow to a factor {fx(quadraticityRatio(rated, low), 3)} (1 would be exactly
                quadratic; the friction factor varies with the Reynolds number). The curves of this chapter use
                the constant-pressure relation.</>}
          </Text>
        </>
      )}
    </Example>
  );

  // ---- the gain -----------------------------------------------------------------
  const gains = CV_SHAPES.map((s) => ({ s, g: gainRange(s, a, R) }));
  const gainMax = Math.max(...gains.map((e) => e.g.max)) * 1.05;
  const gainSeries: CurveSeries[] = CV_SHAPES.map((s) => ({
    name: SHAPE_LABEL[s],
    pts: grid(90, 0.1, 1).map((x) => [x, loopGain(s, x, a, R)] as [number, number]),
    color: SHAPE_STYLE[s].color, dash: SHAPE_STYLE[s].dash,
    labelX: s === "quickOpening" ? 0.72 : s === "linear" ? 0.78 : 0.88,
    labelDy: s === "equalPercentage" ? -6 : 14,
  }));
  const card4 = (
    <Box data-cv-card="gain">
      <OriginMark of={["page", "engine", "assumption"]} run={lineEngine} set={["authority a", "rangeability R", "gain margin"]}
        note="the gain is the analytic slope of the page's installed flow; a is the engine's unless it is set by hand" />
      {aControl}
      <Figure caption={<>Installed valve gain against the opening for the three trims at {aStatus},
        over the working travel from x = 0.1 to full travel.</>}>
        <CurveChart series={gainSeries} xMax={1} yMax={gainMax} xLabel="opening x" yLabel="gain dq/dx"
          xTicks={[0, 0.25, 0.5, 0.75, 1]}
          yTicks={Array.from(new Set([0, Math.round(gainMax / 2 * 10) / 10, Math.round(gainMax * 10) / 10]))}
          aria={`Valve gain against the opening for the three shapes at authority ${fx(a, 2)}.`} />
      </Figure>
      <Box mt={8} style={KNOB_GRID}>
        <KnobSlider knob={{ id: "gm", label: "gain margin of the loop at the opening of lowest gain", min: 1.5, max: 10, step: 0.5 }}
          value={gmLow} onChange={setGmLow} />
      </Box>
      <PanTable>
        <Table.Thead>
          <Table.Tr><Table.Th>trim</Table.Th><Table.Th>largest gain</Table.Th><Table.Th>smallest gain</Table.Th><Table.Th>ratio</Table.Th><Table.Th>margin at the highest-gain opening</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {gains.map(({ s, g }) => (
            <Table.Tr key={s} data-cv-gain-row={s}>
              <Table.Td>{SHAPE_LABEL[s]}</Table.Td>
              <Table.Td>{fx(g.max, 2)} at x = {fx(g.xAtMax, 2)}</Table.Td>
              <Table.Td>{fx(g.min, 2)} at x = {fx(g.xAtMin, 2)}</Table.Td>
              <Table.Td>{fx(g.ratio, 2)}</Table.Td>
              <Table.Td>{fx(gmLow / g.ratio, 2)}{gmLow / g.ratio < 1 ? " (below 1: unstable there)" : ""}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
    </Box>
  );
  const gSel = gainRange(shape, a, R);
  const example7 = (
    <Example n={7} title="Gain ratio over the working travel and the gain margin it leaves">
      <Group gap={6} wrap="wrap">
        <OriginMark of={["engine", "assumption"]} run={lineEngine} set={["trim", "authority a", "rangeability R", "gain margin"]} />
        <OriginMark of="page" arithmetic="ratio = G_v,max/G_v,min over x = 0.1 to 1;  GM_high = GM_low/ratio" />
        <OriginMark of="reference" note="the 4:1 band of loop gain: Control Valve Handbook, section 2.1.4, given there as a guideline" />
      </Group>
      <Text {...MONO} data-example-arithmetic="">
        {SHAPE_LABEL[shape]} trim, a = {fx(a, 2)}:  G_v,max = {fx(gSel.max, 2)} at x = {fx(gSel.xAtMax, 2)};
        {" "}G_v,min = {fx(gSel.min, 2)} at x = {fx(gSel.xAtMin, 2)};  ratio = {fx(gSel.ratio, 2)};
        {" "}GM_high = {fx(gmLow, 1)}/{fx(gSel.ratio, 2)} = {fx(gmLow / gSel.ratio, 2)}
      </Text>
      <Text size="sm" data-cv-gain-band="">
        The ratio {fx(gSel.ratio, 2)} is {gSel.ratio <= GAIN_BAND ? "within" : "outside"} the 4:1 band.
        {gmLow / gSel.ratio < 1
          ? " A loop with this margin at the opening of lowest gain is unstable at the opening of highest gain."
          : " A loop with this margin at the opening of lowest gain keeps a margin above 1 at the opening of highest gain."}
      </Text>
    </Example>
  );

  // ---- rangeability ---------------------------------------------------------------
  const qMinLoad = Math.min(0.9, Math.max(0.02, qLow));
  const qLoad = qLoadOverride ?? qMinLoad;
  const bigOpening = openingForFlow(shape, qLoad, a, R, 1);
  const smallOpening = openingForFlow(shape, qLoad, a, R, startScale);
  const bigTurndown = installedTurndown(shape, a, R, xMin, 1);
  const smallTurndown = installedTurndown(shape, a, R, xMin, startScale);
  const smallMax = maxFlowOfCapacity(a, startScale);
  const card5 = (
    <Box data-cv-card="rangeability">
      <OriginMark of={["page", "engine", "assumption"]} run={lineEngine}
        set={["trim", "authority a", "minimum load", "lowest controlling opening", "starting valve's capacity"]}
        note="the arithmetic is this page's; a and the default minimum load come from the engine's line; the lowest controlling opening and the starting valve's capacity are controls" />
      <Box mt={8}><ShapePicker value={shape} onChange={setShape} /></Box>
      {aControl}
      <Box mt={8} style={KNOB_GRID}>
        <KnobSlider knob={{ id: "qLoad", label: "minimum load, as a fraction of the rated flow", min: 0.05, max: 0.9, step: 0.01 }}
          value={qLoad} onChange={setQLoadOverride} />
        <KnobSlider knob={{ id: "xmin", label: "lowest opening at which the valve controls (a declared value)", min: 0.02, max: 0.3, step: 0.01 }}
          value={xMin} onChange={setXMin} />
        <KnobSlider knob={{ id: "s", label: "starting valve's capacity, relative to the large valve", min: 0.1, max: 0.9, step: 0.05 }}
          value={startScale} onChange={setStartScale} />
      </Box>
      <PanTable>
        <Table.Thead>
          <Table.Tr><Table.Th /><Table.Th>one large valve</Table.Th><Table.Th>starting valve alone</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          <Table.Tr><Table.Td>opening at the minimum load</Table.Td>
            <Table.Td data-cv-open-big="">{bigOpening === null ? "cannot carry it" : `${fx(bigOpening * 100, 0)} %`}{bigOpening !== null && bigOpening < xMin ? " (below the controlling opening)" : ""}</Table.Td>
            <Table.Td data-cv-open-small="">{smallOpening === null ? "cannot carry it (its wide-open flow is " + fx(smallMax * 100, 0) + " % of the rated)" : `${fx(smallOpening * 100, 0)} %`}{smallOpening !== null && smallOpening < xMin ? " (below the controlling opening)" : ""}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>smallest flow that is controlled, % of the rated</Table.Td>
            <Table.Td>{fx(minControllableFlow(shape, a, R, xMin, 1) * 100, 1)}</Table.Td>
            <Table.Td>{fx(minControllableFlow(shape, a, R, xMin, startScale) * 100, 1)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>installed turndown (wide open over smallest controlled)</Table.Td>
            <Table.Td data-cv-turndown-big="">{fx(bigTurndown, 1)}</Table.Td>
            <Table.Td data-cv-turndown-small="">{fx(smallTurndown * smallMax, 1)} on its own range; with the running valve, {fx(smallTurndown, 1)} from its smallest flow to the running valve wide open</Table.Td></Table.Tr>
        </Table.Tbody>
      </PanTable>
      <Text size="xs" c="dimmed" mt={4}>
        The starting valve&apos;s own turndown is its wide-open flow ({fx(smallMax * 100, 0)} % of the rated)
        over its smallest controlled flow; the pair reach from that smallest flow to the running valve&apos;s
        wide-open flow.
      </Text>
    </Box>
  );
  const fLoad = capacityForFlow(qLoad, a);
  const example8 = (
    <Example n={8} title="Opening at the minimum load and installed turndown">
      <Group gap={6} wrap="wrap">
        <OriginMark of={["engine", "assumption"]} run={lineEngine}
          set={["trim", "authority a", "minimum load", "lowest controlling opening", "rangeability R"]} />
        <OriginMark of="page" arithmetic="f = q√a/√(1 − (1−a)q²);  x from the inverse of the inherent characteristic;  turndown = 1/q(f(x_min))" />
      </Group>
      <Text {...MONO} data-example-arithmetic="">
        q = {fx(qLoad, 2)}, a = {fx(a, 2)}:  f = {fx(fLoad, 3)};
        {" "}{SHAPE_LABEL[shape]} trim: x = {bigOpening === null ? "—" : fx(bigOpening, 3)};
        {" "}f(x_min = {fx(xMin, 2)}) = {fx(inherent(shape, xMin, R), 3)};  q_min = {fx(minControllableFlow(shape, a, R, xMin, 1), 3)};
        {" "}turndown = {fx(bigTurndown, 1)}{shape === "equalPercentage" ? `;  rangeability R = ${R}` : ""}
      </Text>
      <Text size="sm">
        The large valve carries the minimum load at {bigOpening === null ? "no opening" : `${fx(bigOpening * 100, 0)} % of travel`}
        {bigOpening !== null && bigOpening < xMin ? ", below the lowest controlling opening" : ""}. Its installed
        turndown is {fx(bigTurndown, 1)}, against a ratio of {fx(1 / inherent(shape, xMin, R), 1)} between its
        wide-open coefficient and its coefficient at the lowest controlling opening.
      </Text>
    </Example>
  );

  // ---- choked flow and cavitation -------------------------------------------------
  const qs = grid(90, 0.1, 1);
  const P2 = rated?.P_in;
  const chokeReady = sizing !== null && P2 !== undefined && Psat !== undefined && Number.isFinite(Pc);
  const valveDrop = (q: number): number => (sizing ? splitAt(sizing.Pt, a, q).valve : NaN);
  const rows6 = chokeReady && sizing && P2 !== undefined && Psat !== undefined
    ? [qLow, 1].map((q) => {
      const dp = valveDrop(q);
      const P1 = P2 + dp;
      return { q, dp, P1, choke: chokedLiquidDrop(P1, Psat, Pc, FL),
        sigma: cavitationIndex(P1, P2, Psat), regime: liquidRegime(P1, P2, Psat, FL) };
    }) : null;
  const chart6: CurveSeries[] = chokeReady && sizing && P2 !== undefined && Psat !== undefined ? [
    { name: "valve drop", pts: qs.map((q) => [q, valveDrop(q) / 1e5] as [number, number]),
      color: HUE_A, width: 2.8, labelX: 0.28, labelDy: -8 },
    { name: "choked drop", pts: qs.map((q) => [q, chokedLiquidDrop(P2 + valveDrop(q), Psat, Pc, FL) / 1e5] as [number, number]),
      color: HUE_B, dash: "7 4", labelX: 0.62, labelDy: -8 },
  ] : [];
  const yMax6 = chart6.length ? Math.max(...chart6.flatMap((s) => s.pts.map((p) => p[1]))) * 1.08 : 1;
  const card6 = (
    <Box data-cv-card="choke">
      <OriginMark of={["engine", "page", "assumption"]} run={propsEngine} set={["water temperature", "F_L", "authority a"]}
        note="the available pressure and the downstream pressure come from the engine's line; the vapour pressure from a choupoProps run at the temperature of the control; the choking and cavitation arithmetic is the letdown chapter's; the recovery factor is a control" />
      <Box mt={8} style={KNOB_GRID}>
        <KnobSlider knob={{ id: "Tw", label: "water temperature (only the vapour pressure follows it)", unit: "K", min: CV_WATER_T_MIN, max: CV_WATER_T_MAX, step: 1 }}
          value={Tw} onChange={setTw} />
        <KnobSlider knob={{ id: "FL", label: "\\(F_L\\), the valve's pressure recovery factor", min: 0.5, max: 0.99, step: 0.01 }}
          value={FL} onChange={setFL} />
      </Box>
      <Text size="xs" c="dimmed" mt={4}>
        The pump&apos;s shaft power (the first control of the chapter, now {fx(W, 1)} kW), the rated flow and
        the authority set the pressure the valve shares; a higher power brings the left end of the curve
        toward the choked drop.
      </Text>
      <Box mt={8}><Waiting runs={[lineRun, propsRun]} what="the engine is evaluating the line and the water's vapour pressure" /></Box>
      {chart6.length > 0 && (
        <Figure caption={<>Pressure drop across the valve against the relative flow (solid, constant-pressure
          relation), and the choked drop for the set <i>F</i><sub>L</sub> (dashed), in bar. The vapour pressure
          of water at {fx(Tw, 0)} K is {fx(Psat !== undefined ? Psat / 1e3 : undefined, 2)} kPa, from the engine.</>}>
          <CurveChart series={chart6} xMax={1} yMax={yMax6} xLabel="relative flow q"
            yLabel="pressure drop [bar]" xTicks={[0, 0.25, 0.5, 0.75, 1]}
            yTicks={[0, Math.round(yMax6 * 5) / 10, Math.round(yMax6 * 10) / 10]}
            aria="The valve's pressure drop against the relative flow, falling from small to large flow, with the choked drop for comparison." />
        </Figure>
      )}
      {rows6 && (
        <PanTable>
          <Table.Thead>
            <Table.Tr><Table.Th>at</Table.Th><Table.Th>valve inlet P1 [bar]</Table.Th><Table.Th>valve drop [bar]</Table.Th><Table.Th>choked drop [bar]</Table.Th><Table.Th>choked</Table.Th><Table.Th>cavitation index σ</Table.Th><Table.Th>regime (vena-contracta test)</Table.Th></Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {rows6.map((r) => (
              <Table.Tr key={r.q} data-cv-risk-row={r.q === 1 ? "max" : "min"}>
                <Table.Td>{r.q === 1 ? "rated flow" : `minimum flow (${fx(r.q * 100, 0)} % of rated)`}</Table.Td>
                <Table.Td>{bar(r.P1)}</Table.Td><Table.Td>{bar(r.dp)}</Table.Td><Table.Td>{bar(r.choke)}</Table.Td>
                <Table.Td>{r.dp >= r.choke ? "yes" : "no"}</Table.Td>
                <Table.Td>{fx(r.sigma, 2)}</Table.Td>
                <Table.Td>{r.regime}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </PanTable>
      )}
      <PanelNote>
        Runs {CV_PROPS_WITNESS} with its first temperature moved to the control&apos;s; the
        case names that operation for 350 K, its shipped value. P2, the pressure at the discharge vessel,
        is the engine&apos;s pump inlet pressure. The choking relations are evaluated by the functions of
        the{" "}
        <Anchor component="button" type="button" onClick={() => setActiveMethodTool("letdown")}>letdown chapter</Anchor>.
      </PanelNote>
    </Box>
  );
  const rowMin = rows6?.[0];
  const FF = Psat !== undefined && Number.isFinite(Pc) ? liquidCriticalRatioFactor(Psat, Pc) : undefined;
  const engineLowDrop = low && P2 !== undefined ? engineValveDrop(low) : undefined;
  const example9 = (
    <Example n={9} title="Choked drop at the minimum flow">
      <Group gap={6} wrap="wrap">
        <OriginMark of={["engine", "assumption"]} run={propsEngine} set={["water temperature", "F_L", "minimum flow", "authority a"]} />
        <OriginMark of="page" arithmetic="P1 = P2 + ΔP_v;  F_F = 0.96 − 0.28√(P_v/P_c);  ΔP_choked = F_L²(P1 − F_F·P_v);  σ = (P1 − P_v)/(P1 − P2)" />
      </Group>
      {!(rowMin && FF !== undefined && P2 !== undefined && Psat !== undefined) ? pending : (
        <>
          <Text {...MONO} data-example-arithmetic="">
            P2 = {bar(P2, 3)} bar;  ΔP_v = {bar(rowMin.dp, 3)} bar;  P1 = {bar(rowMin.P1, 3)} bar;
            {" "}P_v = {fx(Psat / 1e3, 2)} kPa;  P_c = {bar(Pc, 1)} bar;  F_F = {fx(FF, 3)};
            {" "}ΔP_choked = {fx(FL, 2)}² × ({bar(rowMin.P1, 3)} − {fx(FF, 3)} × {bar(Psat, 4)}) = {bar(rowMin.choke, 3)} bar;
            {" "}σ = {fx(rowMin.sigma, 2)}
          </Text>
          <Text size="sm">
            At the minimum flow the valve&apos;s drop is {fx(rowMin.dp / rowMin.choke * 100, 0)} % of the choked
            drop: the flow is {rowMin.dp >= rowMin.choke ? "choked" : "not choked"}, and the vena-contracta test
            of the letdown chapter reports {rowMin.regime === "neither" ? "neither cavitation nor flashing" : rowMin.regime}.
            {engineLowDrop !== undefined && aOverride === null && (
              <> With the drop the engine&apos;s pump leaves at this flow, {bar(engineLowDrop, 3)} bar (Example 6),
                the choked drop is {bar(chokedLiquidDrop(P2 + engineLowDrop, Psat, Pc, FL), 3)} bar and the flow
                is {engineLowDrop >= chokedLiquidDrop(P2 + engineLowDrop, Psat, Pc, FL) ? "choked" : "not choked"}.</>
            )}
          </Text>
        </>
      )}
    </Example>
  );

  // ---- the fail position (authored) -------------------------------------------------
  const svc = FAIL_SERVICES.find((s) => s.id === service) ?? FAIL_SERVICES[0]!;
  const ACTIONS: { value: FailAction; label: string }[] = [
    { value: "open", label: "fails open" }, { value: "closed", label: "fails closed" },
    { value: "inPlace", label: "fails in place" },
  ];
  const card7 = (
    <Box data-cv-card="fail">
      <Group gap={6}>
        <Badge size="sm" variant="light" color="orange" data-cv-authored="">authored, not computed</Badge>
        <Text size="xs" c="dimmed">
          The consequences below are written text. Nothing here is computed and the engine has not checked them.
        </Text>
      </Group>
      <Stack gap={8} mt={8}>
        <SegmentedControl size="xs" fullWidth orientation="vertical" value={service} onChange={setService}
          data={FAIL_SERVICES.map((s) => ({ value: s.id, label: s.service }))} aria-label="service" />
        <SegmentedControl size="xs" fullWidth value={action} onChange={(v) => setAction(v as FailAction)}
          data={ACTIONS} aria-label="fail action" />
        <Box px="sm" py={8} style={{ border: BORDER, borderRadius: 4 }} data-cv-fail-consequence={`${svc.id}:${action}`}>
          <Text size="xs" c="dimmed">{svc.role}</Text>
          <Text size="sm" mt={4}><b>If the air is lost and it {ACTIONS.find((a2) => a2.value === action)!.label}:</b> {svc.consequence[action]}</Text>
          <Text size="sm" mt={6}><b>The opposing consideration:</b> {svc.pull}</Text>
          <Text size="xs" mt={6}>
            The quantities that decide a real case:{" "}
            <Anchor component="button" type="button" onClick={() => setActiveMethodTool(svc.tool)}>{svc.toolLabel}</Anchor>.
          </Text>
        </Box>
      </Stack>
    </Box>
  );

  // ---- the chapter: one section per quantity or method, titled by it ---------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const titleOf = (n: number): string => CV_STEPS.find((s) => s.n === n)!.title;
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: titleOf(n), pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "balance", title: titleOf(1), pieces: [bench(card1), { kind: "step", n: 1 }, bench(example1)] },
    section("flow-coefficient", 2, bench(example2)),
    section("inherent", 3, bench(card2), bench(example3)),
    section("authority", 4, bench(example4)),
    section("installed", 5, bench(card3), bench(example5), bench(example6)),
    section("gain", 6, bench(card4), bench(example7)),
    section("rangeability", 7, bench(card5), bench(example8)),
    section("choked-flow", 8, bench(card6), bench(example9)),
    section("fail-position", 9, bench(card7)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Control valves: flow coefficient, installed characteristic and gain",
    question: CV_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {rated && sizing
            ? <>The line of the figure, at a rated flow of {fx(rated.F * 3600, 0)} kmol/h: the wide-open valve
              takes {bar(sizing.dpValveOpen)} bar of the {bar(sizing.Pt)} bar shared with the line, an authority
              of {fx(sizing.a, 2)}.</>
            : rated
              ? <>At a rated flow of {fx(rated.F * 3600, 0)} kmol/h the line of the figure takes all the pump
                gives: a valve cannot be sized there.</>
              : <>The authority of the line of the figure is formed from the engine&apos;s run and appears when
                it has finished.</>}
        </Text>
        <OriginMark of="engine" run={lineEngine} />
      </Group>
    ),
    steps: CV_STEPS, quiz: CV_QUIZ, limits: CV_LIMITS,
    blocks,
  };
  return <LessonDocument tool="control-valve" doc={doc} />;
}
