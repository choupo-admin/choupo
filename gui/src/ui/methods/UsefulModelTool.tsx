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
  UsefulModelTool -- the chapter "What makes a model useful?" (tool id
  `useful-model`, BACKLOG C1031).

  One decision, the motor of a pump that moves water through a line, answered
  by a law, by correlations and by a rule of thumb.  The page opens on stored
  native runs (usefulModelTable.json); the flow of water is one knob, shown at
  two places, and moving it runs the pipe case with its three friction
  correlations and then the pump case at the duty that the pipe run found.
\*---------------------------------------------------------------------------*/

import { useEffect, useState } from "react";
import { Anchor, Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun, useMethodRunSweep } from "../../case/methodRun.js";
import { KnobSlider, type PanelKnob } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { Tex } from "./lessonStep.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { METHOD_TOOLS, setActiveMethodTool, type MethodToolId } from "./registry.js";
import {
  BENCH_CASE, EXPERIMENTS, FLOW_KNOB, PIPE_CASE, POINTS, PUMP_CASE, SHIPPED, SHIPPED_FLOW, decisionMargin, estimate, frictionSpread, g2, kPa,
  livePoint, m3h, measurements, motorsText, p3, pct, pipeOverrides, pipeReading, pumpOverrides, spaced, type Point,
} from "./usefulModelFacts.js";
import { CorrelationFigure, FITTED, LineFigure, LineKey, MotorFigure, THEORY } from "./usefulModelFigures.js";
import { USEFUL_LIMITS, USEFUL_OPENING, USEFUL_PROBLEMS, USEFUL_QUIZ, USEFUL_STEPS } from "./usefulModelLesson.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const recorded = (c: string): EngineRun => ({ mode: "recorded", case: c, commit: "stored results" });
const engine = (c: string, note: string): JSX.Element => <OriginMark of="engine" run={recorded(c)} note={note} />;
const page = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const sources = <OriginMark of="reference" note="motor sizes: Regulation (EU) 2019/1781, Annex I, Table 1; line rule: Towler and Sinnott 2008, p. 265; pump rule: Couper et al. 2005, p. xv" />;

function Card({ id, title, marks, children }: { id: string; title: string; marks: React.ReactNode; children: React.ReactNode }): JSX.Element {
  return <Box p="xs" style={CARD} data-card={id}><Title order={5}>{title}</Title>{marks}<Stack gap="xs" mt={4}>{children}</Stack></Box>;
}
function Grid({ id, head, rows, words = 1 }: { id: string; head: readonly string[]; rows: readonly (readonly string[])[]; words?: number }): JSX.Element {
  return (
    <Box style={{ overflowX: "auto", maxWidth: "100%" }}>
      <Table withTableBorder withColumnBorders fz="xs" data-table={id}>
        <Table.Thead><Table.Tr>{head.map((h) => <Table.Th key={h}>{h}</Table.Th>)}</Table.Tr></Table.Thead>
        <Table.Tbody>{rows.map((r) => <Table.Tr key={r[0]} data-row={r[0]}>{r.map((c, i) => <Table.Td key={i} style={i >= words ? { textAlign: "right" } : undefined}>{c}</Table.Td>)}</Table.Tr>)}</Table.Tbody>
      </Table>
    </Box>
  );
}

// ---- the knob and its runs ---------------------------------------------------------

interface Live { flow: number; setFlow: (v: number) => void; point: Point; busy: boolean; err: string | null; run: (c: string) => EngineRun }
const KNOB: PanelKnob = { id: FLOW_KNOB.id, label: "Flow of water", min: FLOW_KNOB.min, max: FLOW_KNOB.max, step: FLOW_KNOB.step, unit: "kmol/h",
  why: "The lift stays the same; friction and fittings grow with the square of the flow." };

function useLine(): Live {
  const [flow, setFlow] = useState<number>(FLOW_KNOB.def);
  const [shown, setShown] = useState<Point>(SHIPPED);
  const moved = flow !== SHIPPED_FLOW;
  const pipes = useMethodRunSweep(moved ? PIPE_CASE : null, pipeOverrides(flow), String(flow), "choupoSolve");
  const duty = moved && !pipes.busy && pipes.done === 3 ? pipeReading(pipes.results[0])?.deltaP ?? null : null;
  const pump = useMethodRun(duty === null ? null : PUMP_CASE, duty === null ? [] : pumpOverrides(flow, duty), `${flow}/${duty}`, "choupoSolve");
  const fresh = duty === null ? null : livePoint(flow, pipes.results, pump.result);
  useEffect(() => { if (!moved) setShown(SHIPPED); else if (fresh) setShown(fresh); }, [moved, fresh?.flow_kmol_h, fresh?.pump.W_shaft]);
  const err = moved ? pipes.errs.find((e) => e) ?? pump.err : null;
  const busy = moved && !err && shown.flow_kmol_h !== flow;
  return { flow, setFlow, point: shown, busy, err, run: (c) => (shown === SHIPPED ? recorded(c) : { mode: "live", case: c, busy, runKey: String(shown.flow_kmol_h) }) };
}
function Knob({ live }: { live: Live }): JSX.Element {
  return (
    <Box>
      <Group align="end" gap="md"><Box style={{ flex: "0 1 420px", minWidth: 0 }}><KnobSlider knob={KNOB} value={live.flow} onChange={live.setFlow} showWhy /></Box>
        {live.busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">running the pipe and the pump</Text></Group>}</Group>
      {live.err && <Text size="xs" c="red" ff="monospace">{live.err}</Text>}
    </Box>
  );
}

// ---- the cards ---------------------------------------------------------------------

function LineCard({ live }: { live: Live }): JSX.Element {
  const p = live.point, e = estimate(p);
  return (
    <Card id="line" title="Example 1. The line and the pressure its pump supplies"
      marks={<><OriginMark of="engine" run={live.run(PIPE_CASE)} note="the three terms of the pressure difference and the velocity" />{page("pressures over 1000; volume flow = molar flow times molar volume; bound = volume flow times the lift term")}</>}>
      <Knob live={live} />
      <LineFigure p={p} /><LineKey p={p} />
      <Text size="sm" data-law-line="">Lift alone: {e.Q.toPrecision(4)} m³/s × {kPa(p.pipe.dP_elevation).toPrecision(4)} kPa = {p3(e.law)} kW. No motor below {e.motors.law} kW can do it.</Text>
    </Card>
  );
}

const colored = (c: string, s: string): string => `\\textcolor{${c}}{${s}}`;
const n = (s: string): string => colored(FITTED, s);
/** Churchill's expression as the engine evaluates it, the fitted numbers in one color and the rest in the other. */
export const CHURCHILL_TEX = colored(THEORY, String.raw`f = 8\left[\left(\frac{8}{\mathrm{Re}}\right)^{${n("12")}} + \frac{1}{(A+B)^{${n("3/2")}}}\right]^{1/${n("12")}}`);
export const CHURCHILL_AB_TEX = colored(THEORY, String.raw`A = \left[${n("2.457")}\,\ln\frac{1}{(${n("7")}/\mathrm{Re})^{${n("0.9")}} + ${n("0.27")}\,\varepsilon/D}\right]^{${n("16")}}`);
export const CHURCHILL_B_TEX = colored(THEORY, String.raw`B = \left(\frac{${n("37530")}}{\mathrm{Re}}\right)^{${n("16")}}`);

function CorrelationCard(): JSX.Element {
  return (
    <Card id="correlation" title="Example 2. One correlation in two colors"
      marks={<>{engine(BENCH_CASE, "the curve, at the relative roughness of the line")}{engine(PIPE_CASE, "the point of the line")}</>}>
      <Box style={{ overflowX: "auto", maxWidth: "100%", fontSize: "clamp(12px, 3.4vw, 16px)" }} data-formula="churchill">
        <Tex src={CHURCHILL_TEX} mode="display" /><Tex src={CHURCHILL_AB_TEX} mode="display" /><Tex src={CHURCHILL_B_TEX} mode="display" />
      </Box>
      <Text size="sm">Churchill&apos;s expression, the default of Choupo. <span style={{ color: THEORY, fontWeight: 600 }}>Blue is theory</span>: the two groups, the exact laminar term 8/Re, and the logarithm,
        which follows from the wide gap between the size of the pipe and the size of the smallest eddies. <span style={{ color: FITTED, fontWeight: 600 }}>Orange is calibrated</span>: numbers chosen to follow measured friction.
        The way the terms are added, with high powers, is a choice too: it joins the two regimes smoothly. The exponent 3/2 is fixed by the exponents 12 and 16.</Text>
      <CorrelationFigure />
    </Card>
  );
}
function ExperimentsCard(): JSX.Element {
  return (
    <Card id="experiments" title="Example 3. Measurements that theory saves" marks={page("ten levels of each variable that is left, every combination measured: ten to the power of their number")}>
      <Grid id="experiments" words={2} head={["what theory adds", "what is left to vary", "variables", "measurements at ten levels each"]}
        rows={EXPERIMENTS.map((r) => [r.step, r.left, String(r.count), spaced(measurements(r.count))])} />
    </Card>
  );
}
function MotorCard({ live }: { live: Live }): JSX.Element {
  const p = live.point;
  return (
    <Card id="motor" title="Example 4. Three estimates and the motor sizes"
      marks={<><OriginMark of="engine" run={live.run(PUMP_CASE)} note="pump efficiency, its uncertainty and the shaft power, at the pressure difference of the pipe run" />
        {page("volume flow times pressure difference over efficiency; the first motor size at or above it")}{sources}</>}>
      <Knob live={live} />
      <MotorFigure p={p} />
    </Card>
  );
}
function MarginCard(): JSX.Element {
  const m = decisionMargin(SHIPPED), q = SHIPPED.pump;
  return (
    <Card id="margin" title="Example 5. Uncertainty beside the decision margin"
      marks={<>{engine(PIPE_CASE, "friction by three correlations, and the fittings")}{engine(PUMP_CASE, "efficiency and its uncertainty")}{page(`change that brings the shaft power to ${m.motor} kW, the others held`)}</>}>
      <Grid id="margin" words={1} head={["quantity", "value", "uncertainty", `change that needs a motor above ${m.motor} kW`, "worth refining here"]} rows={[
        ["friction in the pipe", `${p3(kPa(SHIPPED.pipe.dP_friction))} kPa`, `${pct(frictionSpread(SHIPPED), 1)} % between three correlations`, `+${pct(m.friction)} %`, "no"],
        ["loss in the fittings", `${p3(kPa(SHIPPED.pipe.dP_fittings))} kPa`, "not stated", `+${pct(m.fittings)} %`, "only if the coefficients are doubtful"],
        ["efficiency of the pump", p3(q.eta), `± ${g2(q.eta_uncertainty)}`, `below ${p3(m.etaAtLimit)}`, "no"],
      ]} />
      <Grid id="flows" head={["flow, m³/h", "by the rule, kW", "by the correlations, kW", "motor by the rule, kW", "motor by the correlations, kW"]}
        rows={POINTS.map((p) => { const e = estimate(p); return [m3h(e.Q).toFixed(1), `${p3(e.rule.low)} to ${p3(e.rule.high)}`, `${p3(e.semi.low)} to ${p3(e.semi.high)}`, motorsText(e.motors.rule), motorsText(e.motors.semi)]; })} />
      <Text size="sm">Where two motors stand in the last column, the choice is open, and the efficiency of the pump is the quantity to refine.</Text>
    </Card>
  );
}

const NEXT: readonly { tool: MethodToolId; what: string }[] = [
  { tool: "logic-and-measurement", what: "what a run proves, and what it only assumes" },
  { tool: "fast-and-slow", what: "when a fast variable may be replaced by its average, and the error of doing so" },
  { tool: "correlation-simplicity", what: "why the function of the two groups is simple" },
  { tool: "choosing-a-model", what: "the same question for thermodynamic models" },
  { tool: "fitted-model-limits", what: "fitted parameters outside their data" },
  { tool: "rules-of-thumb", what: "rules of design against runs of the engine" },
];
function StopsCard(): JSX.Element {
  return (
    <Card id="stops" title="Example 6. What each kind needs, gives and hides" marks={engine(PUMP_CASE, "the specific speed at the higher speed of rotation, where the run stops")}>
      <Grid id="stops" words={4} head={["kind", "needs", "gives", "fails when"]} rows={[
        ["law", "density and geometry", "a bound that always holds", "a number for the size is asked of it"],
        ["semi-empirical correlation", "groups inside the measured range", "a value and an uncertainty", "a group leaves that range; Choupo prints a warning or stops"],
        ["rule of thumb", "the flow", "a first value with a wide margin", "the system differs from those behind the rule; nothing warns"],
      ]} />
      <Text size="sm">Every run names the source of each property and correlation it used, so each number can be traced to its kind. Further reading:</Text>
      <Box component="ul" style={{ margin: 0, paddingLeft: 18, fontSize: 14 }} data-next="">
        {NEXT.map((t) => <li key={t.tool}><Anchor component="button" type="button" size="sm" style={{ display: "inline", textAlign: "left" }} onClick={() => setActiveMethodTool(t.tool)}>{METHOD_TOOLS.find((m) => m.id === t.tool)!.label}</Anchor>: {t.what}.</li>)}
      </Box>
    </Card>
  );
}

function Problems(): JSX.Element {
  return (
    <Stack gap="sm" data-problems="">
      {engine(PIPE_CASE, "pressure terms at the flows of the problems")}
      {engine(PUMP_CASE, "efficiencies at the flows of the problems")}
      {page("products and quotients of those results")}
      {USEFUL_PROBLEMS.map((p) => (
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

export type UsefulParts = Record<"line" | "correlation" | "experiments" | "motor" | "margin" | "stops" | "problems", React.ReactNode>;
export function usefulBlocks(parts: UsefulParts): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const title = (k: number): string => USEFUL_STEPS.find((s) => s.n === k)!.title;
  return [
    { id: "law", title: title(1), pieces: [bench(parts.line), { kind: "step", n: 1 }] },
    { id: "friction", title: title(2), pieces: [{ kind: "step", n: 2 }, bench(parts.correlation), bench(parts.experiments)] },
    { id: "rule", title: title(3), pieces: [{ kind: "step", n: 3 }] },
    { id: "motor", title: title(4), pieces: [{ kind: "step", n: 4 }, bench(parts.motor), bench(parts.margin)] },
    { id: "stops", title: title(5), pieces: [{ kind: "step", n: 5 }, bench(parts.stops)] },
    { id: "problems", title: "Worked problems", pieces: [bench(parts.problems)] },
  ];
}

export function UsefulModelTool(): JSX.Element {
  const live = useLine(), e = estimate(SHIPPED);
  const doc: LessonDoc = {
    form: "handbook",
    title: "What makes a model useful?",
    question: USEFUL_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">For {m3h(e.Q).toFixed(1)} m³/h of water the law asks for at least {p3(e.law)} kW, the rule of thumb for a motor of {motorsText(e.motors.rule)} kW, and the correlations for one of {motorsText(e.motors.semi)} kW.</Text>
        {engine(PIPE_CASE, "pressure difference of the line")}{page("power from the flow, the pressure difference and the efficiency")}{sources}
      </Group>
    ),
    steps: USEFUL_STEPS, quiz: USEFUL_QUIZ, limits: USEFUL_LIMITS,
    blocks: usefulBlocks({
      line: <LineCard live={live} />, correlation: <CorrelationCard />, experiments: <ExperimentsCard />, motor: <MotorCard live={live} />,
      margin: <MarginCard />, stops: <StopsCard />, problems: <Problems />,
    }),
  };
  return <LessonDocument tool="useful-model" doc={doc} />;
}

export default UsefulModelTool;
