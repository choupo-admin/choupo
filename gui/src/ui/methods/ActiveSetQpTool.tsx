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
  ActiveSetQpTool -- handbook chapter (C535) on constrained quadratic
  programming by the active-set method.

  THE FIGURE AND ITS CONTROLS stand first: the engine's own check problem
  (`verifyActiveSetQP`, src/solver/ActiveSetQP.cpp) drawn in the plane, with
  the contours of the objective, the three half-planes and the path of the
  working set from the origin.  The path is recomputed by a transcription of
  the engine's loop (`activeSetQpMath`, origin "page"), because the engine
  publishes the answer and the final active set and not the sequence.  The
  answer at the default controls is the one the engine asserts to 1e-9, and
  Example 4 prints the comparison.

  THE ENGINE RUN: `analysis02_weighted_least_squares` is solved in the
  browser; the reconciliation table of Examples 5 and 6 is read out of the
  solved stream file the run wrote, and nothing in it is computed here
  except the residue of the identity of section 7 (origin "page").

  The normalisation of each law row in the reconciliation is
  src/streams/AnalysisReconciler.cpp:129-140 (section 7).

  ACCESSIBILITY.  A constraint in the working set is drawn heavier, named in
  the iteration table and listed in words beside the plot; the action of
  each iteration is a word, never a colour.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import {
  Alert, Badge, Box, Group, Loader, SegmentedControl, Stack, Table, Text, Title,
} from "@mantine/core";

import { Tex } from "./lessonStep.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { useNarrowViewport } from "./methodsChrome.js";
import { QP_LIMITS, QP_OPENING, QP_QUIZ, QP_STEPS } from "./activeSetQpLesson.js";
import { KnobSlider, PanelNote, type PanelKnob } from "./knobPanel.js";
import { useMethodRun } from "../../case/methodRun.js";
import { parse } from "../../dict/parser.js";
import { toJson } from "../../dict/json.js";
import { ink } from "../../theme/inks.js";
import {
  ALKALINITY_SIGMA_DEFAULT_PCT, HAND_WORKED, HAND_WORKED_ANSWER, QP_WITNESS,
  activeSetQP, alkalinitySigmaOverride, analysisLines, objective,
  readReconciliation, rowValue,
  type QPProblem, type QpTrace,
} from "./activeSetQpMath.js";
import { OriginMark, type EngineRun } from "./origin.js";

const GRID = "var(--mantine-color-default-border)";
const INK = "var(--mantine-color-dimmed)";
const CONTOUR = INK;
const INACTIVE = INK;

const VW = 420, VH = 360;
const PAD = 40;

const fmt = (v: number, d = 4): string =>
  Number.isFinite(v) ? v.toFixed(d).replace(/^-(0\.?0*)$/, "$1") : "-";

// ---- Knobs ------------------------------------------------------------------

const G1: PanelKnob = {
  id: "g1", label: "unconstrained minimum, d1", min: -1, max: 3, step: 0.1,
  why: "First coordinate of the unconstrained minimum, -g1. The engine stores the linear term g, so "
    + "moving the minimum moves g. Inside the feasible region every constraint is slack, the working "
    + "set stays empty and the method stops after one step.",
};
const G2: PanelKnob = {
  id: "g2", label: "unconstrained minimum, d2", min: -1, max: 3, step: 0.1,
  why: "Second coordinate of the same point. The segment from it to the answer shows which "
    + "constraints obstruct the unconstrained minimum.",
};
const BUDGET: PanelKnob = {
  id: "c", label: "budget line, d1 + d2 <= c", min: 0.2, max: 3.5, step: 0.1,
  why: "Row 0 of the engine's check problem. Above the unconstrained minimum's coordinate sum it is "
    + "slack; below, it binds, and its multiplier, the price of the budget, grows as the line tightens.",
};
const SIGMA: PanelKnob = {
  id: "sigma", label: "declared uncertainty of the alkalinity titration",
  min: 0.5, max: 20, step: 0.5, unit: "percent",
  why: "Weight of that measurement in the objective: the objective sums squared corrections in each "
    + "row's own sigma, so a precisely declared row is expensive to move and a loosely declared one is "
    + "cheap. A larger value moves the charge correction onto alkalinity.",
};

// ---- The drawing ------------------------------------------------------------

function QpPlot({ qp, path, active, answer }: {
  qp: QPProblem;
  path: readonly (readonly number[])[];
  active: readonly boolean[];
  answer: readonly number[];
}): JSX.Element {
  const ACTIVE = ink("warning"), PATH = ink("info"), ANSWER = ink("model");
  const lo = -0.6, hi = 3.2;
  const X = (v: number) => PAD + ((VW - 2 * PAD) * (v - lo)) / (hi - lo);
  const Y = (v: number) => VH - PAD - ((VH - 2 * PAD) * (v - lo)) / (hi - lo);
  //  B is the identity in every problem drawn here, so the contours are
  //  circles centred on the unconstrained minimum at -g; a general B would
  //  give ellipses.
  const cx = -(qp.g[0] ?? 0), cy = -(qp.g[1] ?? 0);
  const radii = [0.4, 0.8, 1.2, 1.6, 2.2, 2.8];

  /** A constraint row drawn as the line where it is exactly satisfied, over
   *  the whole window. */
  const line = (a: readonly number[], b: number): string => {
    const a1 = a[0] ?? 0, a2 = a[1] ?? 0;
    const pts: [number, number][] = [];
    if (Math.abs(a2) > 1e-12) {
      pts.push([lo, -(a1 * lo + b) / a2]);
      pts.push([hi, -(a1 * hi + b) / a2]);
    } else if (Math.abs(a1) > 1e-12) {
      pts.push([-b / a1, lo]);
      pts.push([-b / a1, hi]);
    }
    return pts.map(([u, v]) => `${X(u).toFixed(1)},${Y(v).toFixed(1)}`).join(" ");
  };

  return (
    <Box style={{ width: "100%", overflowX: "auto" }}>
      <svg viewBox={`0 0 ${VW} ${VH}`} width="100%"
        style={{ display: "block", minWidth: 300, maxWidth: 460 }}
        role="img"
        aria-label={"The quadratic programme in the plane: circular objective "
          + "contours, the constraint lines, and the path of the active-set "
          + "method from the origin to the answer"}>
        <defs>
          <clipPath id="qpwin">
            <rect x={PAD} y={PAD} width={VW - 2 * PAD} height={VH - 2 * PAD} />
          </clipPath>
        </defs>
        {/* axes */}
        <line x1={X(lo)} x2={X(hi)} y1={Y(0)} y2={Y(0)} stroke={GRID} />
        <line x1={X(0)} x2={X(0)} y1={Y(lo)} y2={Y(hi)} stroke={GRID} />
        <text x={X(hi)} y={Y(0) + 14} textAnchor="end" fontSize={10} fill={INK}>
          d1
        </text>
        <text x={X(0) + 6} y={PAD + 2} fontSize={10} fill={INK}>d2</text>

        <g clipPath="url(#qpwin)">
          {radii.map((r) => (
            <circle key={r} cx={X(cx)} cy={Y(cy)}
              r={((VW - 2 * PAD) * r) / (hi - lo)} fill="none"
              stroke={CONTOUR} strokeWidth={0.8} strokeDasharray="2 4" />
          ))}
          {qp.Aineq.map((a, k) => (
            <polyline key={k} points={line(a, qp.bineq[k] ?? 0)} fill="none"
              stroke={active[k] ? ACTIVE : INACTIVE}
              strokeWidth={active[k] ? 2.6 : 1.2} />
          ))}
          <polyline
            points={path.map((p) =>
              `${X(p[0] ?? 0).toFixed(1)},${Y(p[1] ?? 0).toFixed(1)}`).join(" ")}
            fill="none" stroke={PATH} strokeWidth={2} />
          {path.map((p, i) => (
            <g key={i}>
              <circle cx={X(p[0] ?? 0)} cy={Y(p[1] ?? 0)} r={3.2} fill={PATH} />
              <text x={X(p[0] ?? 0) + 6} y={Y(p[1] ?? 0) - 5} fontSize={9}
                fill={PATH}>{i}</text>
            </g>
          ))}
          <circle cx={X(cx)} cy={Y(cy)} r={3.6} fill="none" stroke={CONTOUR}
            strokeWidth={1.6} />
          <text x={X(cx) + 7} y={Y(cy) + 3} fontSize={9} fill={CONTOUR}>
            unconstrained
          </text>
          <polygon fill={ANSWER}
            points={`${X(answer[0] ?? 0)},${Y(answer[1] ?? 0) - 5} `
              + `${X(answer[0] ?? 0) - 4.5},${Y(answer[1] ?? 0) + 3.5} `
              + `${X(answer[0] ?? 0) + 4.5},${Y(answer[1] ?? 0) + 3.5}`} />
        </g>
        <text x={PAD} y={VH - 10} fontSize={9} fill={INK}>
          heavy line = in the working set · triangle = the answer
        </text>
      </svg>
    </Box>
  );
}


// ---- Tables shared by the figure and the examples ----------------------------

function actionWords(s: QpTrace["steps"][number], name: (k: number) => string): string {
  const row = s.row === null || s.row === undefined ? "a row" : name(s.row);
  switch (s.action) {
    case "add": return `${row} added: the step ran into it`;
    case "drop": return `${row} released: its multiplier is negative`;
    case "optimal": return "optimal: step zero, every multiplier non-negative";
    case "step": return "full step, no row blocks";
    case "licq": return "recovery: the working-set rows are linearly dependent";
    case "admit": return `${row} admitted: violated at the current point`;
    case "infeasible": return `infeasible: ${row} still violated, not certified`;
    default: return "working-set cap reached: the engine stops with an error";
  }
}

function TraceTable({ trace, labels }: { trace: QpTrace; labels: readonly string[] }): JSX.Element {
  const name = (k: number): string => labels[k] ?? `row ${k}`;
  return (
    <Box style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder fz="xs" miw={560}>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>iteration</Table.Th>
            <Table.Th>working set</Table.Th>
            <Table.Th>step p</Table.Th>
            <Table.Th>α</Table.Th>
            <Table.Th>multipliers</Table.Th>
            <Table.Th>event</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {trace.steps.map((s) => (
            <Table.Tr key={s.it}>
              <Table.Td ff="monospace">{s.it}</Table.Td>
              <Table.Td ff="monospace">
                {s.working.length > 0 ? s.working.map(name).join(", ") : "empty"}
              </Table.Td>
              <Table.Td ff="monospace">
                {s.p.length > 0 ? `(${fmt(s.p[0] ?? 0, 3)}, ${fmt(s.p[1] ?? 0, 3)})` : "-"}
              </Table.Td>
              <Table.Td ff="monospace">{fmt(s.alpha, 3)}</Table.Td>
              <Table.Td ff="monospace">
                {s.lambda.length > 0 ? s.lambda.map((l) => fmt(l, 3)).join(", ") : "-"}
              </Table.Td>
              <Table.Td>{actionWords(s, name)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Box>
  );
}

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap="xs" mt={4}>{children}</Stack>
    </Box>
  );
}

//  The check problem solved from the origin and from the warm start, once.
const COLD = activeSetQP(HAND_WORKED);
const WARM = activeSetQP(HAND_WORKED, [false, true, true]);
const LABELS = HAND_WORKED.ineqLabels ?? [];

/** Example 1: the equality-constrained step at the first working set. */
export function EqualityStepExample(): JSX.Element {
  const s = COLD.steps[1]!;                      // working set {row 0}
  const grad = [0, 1].map((i) =>
    (HAND_WORKED.B[i] ?? []).reduce((a, b, j) => a + b * (s.x[j] ?? 0), 0) + (HAND_WORKED.g[i] ?? 0));
  const cW = rowValue(HAND_WORKED.Aineq[0] ?? [], HAND_WORKED.bineq[0] ?? 0, s.x);
  return (
    <>
      <Text size="sm">
        On the check problem, after the first step the point is x = ({fmt(s.x[0] ?? 0, 4)}, {fmt(s.x[1] ?? 0, 4)})
        and the working set is {"{"}{s.working.map((k) => LABELS[k]).join(", ")}{"}"}. The gradient is
        grad = B x + g = ({fmt(grad[0] ?? 0, 4)}, {fmt(grad[1] ?? 0, 4)}), and the row's value at x is
        c_W = {fmt(cW, 6)}. The KKT system gives the step p = ({fmt(s.p[0] ?? 0, 4)}, {fmt(s.p[1] ?? 0, 4)})
        and the multiplier λ = {fmt(s.lambda[0] ?? 0, 4)}. The step ends at the point
        ({fmt(s.xNext[0] ?? 0, 4)}, {fmt(s.xNext[1] ?? 0, 4)}), on the bound d1 = 0.
      </Text>
      <OriginMark of="page" note="the transcription of the engine's active-set loop, run on the check problem from the origin" />
    </>
  );
}

/** Example 2: the step length from the origin. */
export function StepLengthExample(): JSX.Element {
  const s = COLD.steps[0]!;
  const rows = HAND_WORKED.Aineq.map((a, k) => {
    const slope = a.reduce((acc, v, j) => acc + v * (s.p[j] ?? 0), 0);
    const val = rowValue(a, HAND_WORKED.bineq[k] ?? 0, s.x);
    return { k, slope, val, alphaK: slope > 0 ? -val / slope : null };
  });
  return (
    <>
      <Text size="sm">
        From the origin the empty working set proposes p = ({fmt(s.p[0] ?? 0, 3)}, {fmt(s.p[1] ?? 0, 3)}), the
        unconstrained minimum. Each inequality is tested for blocking:
      </Text>
      <Box style={{ overflowX: "auto" }}>
        <Table striped withTableBorder fz="xs" miw={420}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>row</Table.Th><Table.Th>value at x</Table.Th>
              <Table.Th>slope along p</Table.Th><Table.Th>α_k</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {rows.map((r) => (
              <Table.Tr key={r.k}>
                <Table.Td ff="monospace">{LABELS[r.k]}</Table.Td>
                <Table.Td ff="monospace">{fmt(r.val, 4)}</Table.Td>
                <Table.Td ff="monospace">{fmt(r.slope, 4)}</Table.Td>
                <Table.Td ff="monospace">{r.alphaK === null ? "does not block" : fmt(r.alphaK, 4)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">
        Only the budget row has a positive slope. The step is cut to α = {fmt(s.alpha, 4)}, the point moves to
        ({fmt(s.xNext[0] ?? 0, 4)}, {fmt(s.xNext[1] ?? 0, 4)}) and the budget row joins the working set.
      </Text>
      <OriginMark of="page" note="the transcription of the engine's active-set loop, run on the check problem from the origin" />
    </>
  );
}

/** Example 3: release of a constraint from a warm start. */
export function ReleaseExample(): JSX.Element {
  const first = WARM.steps[0]!;
  return (
    <>
      <Text size="sm">
        With both bounds in the working set at the origin, the step is zero and the multipliers are
        ({first.lambda.map((l) => fmt(l, 3)).join(", ")}), both negative: the objective decreases when the
        point leaves either bound. The most negative one, of the row {LABELS[first.row ?? 0]}, is released; the iterations that follow:
      </Text>
      <TraceTable trace={WARM} labels={LABELS} />
      <OriginMark of="page" note="the transcription of the engine's active-set loop, started with both bounds in the working set, as the SQP driver warm-starts it" />
    </>
  );
}

/** Example 4: the anchor against the engine's own assertion. */
export function AnchorExample(): JSX.Element {
  const dGap = Math.max(...HAND_WORKED_ANSWER.d.map((v, i) => Math.abs((COLD.d[i] ?? 0) - v)));
  const lGap = Math.max(...HAND_WORKED_ANSWER.lambdaIneq.map((v, i) => Math.abs((COLD.lambdaIneq[i] ?? 0) - v)));
  const worst = Math.max(dGap, lGap);
  return (
    <>
      <Text size="sm">
        On the check problem the transcription answers ({fmt(COLD.d[0] ?? 0, 6)}, {fmt(COLD.d[1] ?? 0, 6)}) with
        multipliers ({COLD.lambdaIneq.map((l) => fmt(l, 4)).join(", ")}). The engine asserts (0, 1) and
        (1, 0, 0); the largest difference is {worst.toExponential(2)}. The point d1 = 0 lies on its own bound
        with a multiplier of zero: a degenerate vertex.
      </Text>
      <OriginMark of={["engine", "page"]} note="the asserted answer is read from the engine's self-check; the transcription's answer is computed here" />
    </>
  );
}

// ---- The tool ---------------------------------------------------------------

export function ActiveSetQpTool(): JSX.Element {
  //  ONE COLUMN ON A PHONE: a knob rail beside a drawing leaves each about 190 px at 400 px.
  const narrow = useNarrowViewport();
  const rail = narrow ? "minmax(0, 1fr)" : "minmax(190px, 240px) minmax(0, 1fr)";

  const [g1, setG1] = useState(1);
  const [g2, setG2] = useState(2);
  const [budget, setBudget] = useState(1);
  const [start, setStart] = useState<"cold" | "bounds">("cold");

  const qp: QPProblem = useMemo(() => ({
    ...HAND_WORKED,
    g: [-g1, -g2],
    bineq: [-budget, 0, 0],
    ineqLabels: [`d1 + d2 <= ${budget}`, "d1 >= 0", "d2 >= 0"],
  }), [g1, g2, budget]);

  const warm = start === "bounds" ? [false, true, true] : undefined;
  const trace = useMemo(() => activeSetQP(qp, warm), [qp, warm]);

  const path = useMemo(() => {
    const pts: number[][] = [];
    for (const s of trace.steps) {
      if (pts.length === 0) pts.push([...s.x]);
      const last = pts[pts.length - 1]!;
      if (Math.hypot((s.xNext[0] ?? 0) - (last[0] ?? 0),
        (s.xNext[1] ?? 0) - (last[1] ?? 0)) > 1e-12) pts.push([...s.xNext]);
    }
    return pts;
  }, [trace]);

  // ---- The engine ----------------------------------------------------------
  const [sigmaPct, setSigmaPct] = useState(ALKALINITY_SIGMA_DEFAULT_PCT);
  const run = useMethodRun(QP_WITNESS, alkalinitySigmaOverride(sigmaPct),
    String(sigmaPct), "choupoSolve");
  const rec = useMemo(() => readReconciliation(
    run.result?.convergedFiles,
    (t) => toJson(parse(t, { sourceName: "converged/feed" })) as
      { [k: string]: unknown }), [run.result]);
  const lines = analysisLines(run.log);
  const live: EngineRun = { mode: "live", case: QP_WITNESS, busy: run.busy,
    responds: [SIGMA.label], runKey: String(sigmaPct) };

  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: QP_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

  //  ---- the figure: the check problem and its working-set path, drawn at once ------
  const figure = bench(
    <Stack gap="sm" data-active-set-figure="">
      <Text size="sm">
        The check problem of the engine, which it solves and asserts before every constrained
        optimisation:
      </Text>
      <Tex mode="display" src={String.raw`\min\ \tfrac{1}{2}\left(d_1^2 + d_2^2\right) - d_1 - 2\,d_2 \qquad \text{subject to} \qquad d_1 + d_2 \le 1, \quad d_1 \ge 0, \quad d_2 \ge 0`} />
      <Box style={{ display: "grid", gap: 16, gridTemplateColumns: rail }}>
        <Stack gap={8}>
          <OriginMark of="assumption" note="the two coordinates of the unconstrained minimum, the budget and the starting working set" />
          <KnobSlider knob={G1} value={g1} showWhy onChange={setG1} />
          <KnobSlider knob={G2} value={g2} showWhy onChange={setG2} />
          <KnobSlider knob={BUDGET} value={budget} showWhy onChange={setBudget} />
          <Box>
            <Text size="xs" fw={600} mb={4}>starting working set</Text>
            <SegmentedControl size="xs" fullWidth orientation="vertical" value={start}
              onChange={(v) => setStart(v as "cold" | "bounds")}
              data={[
                { value: "cold", label: "cold: empty" },
                { value: "bounds", label: "warm: both bounds" },
              ]} />
          </Box>
          <PanelNote>
            The warm start is how the SQP driver calls the solver: the active set of the previous
            iteration is the guess for the next. At the origin both bounds are tight and both
            multipliers are negative, so the rows are released one at a time (Example 3).
          </PanelNote>
          <PanelNote>
            B is the identity in every problem drawn here, so the contours are circles; a general
            positive definite B gives ellipses and leaves the method unchanged.
          </PanelNote>
        </Stack>
        <Stack gap={10}>
          <OriginMark of="page" note="the transcription of the engine's active-set QP, run on the problem drawn; Example 4 compares it with the values the engine's self-check asserts" />
          <QpPlot qp={qp} path={path} active={trace.active} answer={trace.d} />
          <Group gap="xs" wrap="wrap">
            <Badge variant="light" color={trace.converged ? "teal" : "red"}>
              {trace.converged ? trace.reason : "did not settle"}
            </Badge>
            <Badge variant="outline" tt="none">
              answer ({fmt(trace.d[0] ?? 0, 4)}, {fmt(trace.d[1] ?? 0, 4)})
            </Badge>
            <Badge variant="outline" tt="none">f = {fmt(objective(qp, trace.d), 4)}</Badge>
            <Badge variant="outline" tt="none">
              active: {trace.active
                .map((a, k) => (a ? qp.ineqLabels?.[k] ?? `row ${k}` : null))
                .filter(Boolean).join(", ") || "none"}
            </Badge>
          </Group>
          <TraceTable trace={trace} labels={qp.ineqLabels ?? []} />
          <Box>
            <Text size="xs" c="dimmed" fw={700} mb={4}>constraint values at the answer</Text>
            {qp.Aineq.map((a, k) => {
              const v = rowValue(a, qp.bineq[k] ?? 0, trace.d);
              return (
                <Text key={k} size="xs" ff="monospace">
                  {qp.ineqLabels?.[k] ?? `row ${k}`}: {fmt(v, 6)}{" "}
                  {trace.active[k] ? "(tight, in the working set)" : "(slack)"}; multiplier{" "}
                  {fmt(trace.lambdaIneq[k] ?? 0, 4)}
                </Text>
              );
            })}
          </Box>
        </Stack>
      </Box>
    </Stack>,
  );

  //  ---- Example 5: the engine's reconciliation, with its control ------------------
  const reconciliation = bench(
    <Example n={5} title="Reconciliation of a water analysis">
      <Text size="sm">
        One run of <code>tutorials/{QP_WITNESS}</code>. The sheet reports calcium, chloride, alkalinity
        and total hardness with their declared uncertainties. The engine sets up the QP of this section and
        passes it to the solver drawn above; the table is read from the solved stream file.
      </Text>
      <Box style={{ display: "grid", gap: 16, gridTemplateColumns: rail }}>
        <Stack gap={8}>
          <OriginMark of="assumption" note="the alkalinity uncertainty set by the control" />
          <KnobSlider knob={SIGMA} value={sigmaPct} showWhy onChange={setSigmaPct} />
          {run.busy && (
            <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">reconciling</Text></Group>
          )}
          <PanelNote>
            The control writes the declared <code>uncertainty</code> of the alkalinity row in the case's
            own <code>0/feed</code>, in per cent, and nothing else.
          </PanelNote>
        </Stack>
        <Stack gap={10}>
          {run.err && (
            <Alert color="red" title="The run did not finish"><Text size="sm">{run.err}</Text></Alert>
          )}
          {rec ? (
            <>
              <Group gap="xs" wrap="wrap">
                <Badge variant="light" tt="none">method {rec.method === "weightedLeastSquares" ? "weighted least squares" : rec.method}</Badge>
                <Badge variant="outline" tt="none">
                  <Tex mode="inline" src={String.raw`\sum \left(\frac{x-m}{\sigma}\right)^2`} /> = {fmt(rec.objective, 4)}
                </Badge>
                <Badge variant="outline">
                  {rec.workingSetChanges} working-set change{rec.workingSetChanges === 1 ? "" : "s"}
                </Badge>
                <Badge variant="outline">
                  charge imbalance {fmt(rec.imbalanceBeforePct, 4)} % to {fmt(rec.imbalanceAfterPct, 4)} %
                </Badge>
                {rec.maxCorrectionSigma !== null && (
                  <Badge variant="outline" tt="none">limit {rec.maxCorrectionSigma} σ</Badge>
                )}
              </Group>
              <Box style={{ width: "100%", overflowX: "auto" }}>
                <Table striped withTableBorder fz="xs" miw={600}>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>measurement</Table.Th><Table.Th>reported [kmol/h]</Table.Th>
                      <Table.Th>reconciled [kmol/h]</Table.Th><Table.Th>σ declared</Table.Th>
                      <Table.Th>correction</Table.Th><Table.Th>parts, by law</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {rec.rows.map((r) => (
                      <Table.Tr key={r.label}>
                        <Table.Td ff="monospace">{r.label}</Table.Td>
                        <Table.Td ff="monospace">{r.reported.toExponential(4)}</Table.Td>
                        <Table.Td ff="monospace">{r.adjusted.toExponential(4)}</Table.Td>
                        <Table.Td ff="monospace">{Number.isFinite(r.sigmaPct) ? `${r.sigmaPct} %` : "-"}</Table.Td>
                        <Table.Td ff="monospace">
                          {r.correctionSigma >= 0 ? "+" : ""}{fmt(r.correctionSigma, 4)} σ
                          {r.atBound ? " (at its bound)" : ""}
                        </Table.Td>
                        <Table.Td>
                          {r.causedBy.map((c) =>
                            `${c.law}: ${c.deltaSigma >= 0 ? "+" : ""}${fmt(c.deltaSigma, 4)} σ`).join("  ·  ")}
                        </Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </Box>
            </>
          ) : !run.busy && !run.err ? (
            <Text size="sm" c="dimmed">The run published no reconciliation block, so the table is empty.</Text>
          ) : null}
          <OriginMark of={["engine", "assumption"]} run={live} set={[SIGMA.label]} note="the reconciliation block of the witness, read from the solved stream file; the declared uncertainty of the alkalinity row is the control's" />
          {lines.length > 0 && (
            <Box component="details" px="sm" py={6} style={{ borderLeft: `3px solid ${GRID}` }}>
              <Box component="summary" style={{ cursor: "pointer", fontSize: "var(--mantine-font-size-sm)" }}>
                Console lines of the run
              </Box>
              {lines.map((l, i) => (
                <Text key={i} size="xs" ff="monospace" mt={4}
                  style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{l}</Text>
              ))}
            </Box>
          )}
        </Stack>
      </Box>
    </Example>,
  );

  //  ---- Example 6: the decomposition and the price of each law -------------------
  const decomposition = bench(
    <Example n={6} title="Parts of each correction and the price of each law">
      {rec ? (() => {
        const residue = Math.max(...rec.rows.map((r) =>
          Math.abs(r.causedBy.reduce((a, c) => a + c.deltaSigma, 0) - r.correctionSigma)));
        return (
          <>
            <Text size="sm">
              For each row of Example 5 the parts of the last column add to the correction beside them. The
              largest difference between the sum of the parts and the correction, over the rows of this
              run, is {residue.toExponential(2)} σ (rows at a non-negativity bound carry that bound's
              multiplier as a part of their own).
            </Text>
            <Box>
              {rec.laws.map((l) => (
                <Text key={l.name} size="xs">
                  <Text span ff="monospace" fw={600}>{l.name}</Text>{" "}
                  multiplier {fmt(l.multiplier, 4)} {l.binding ? "(binding)" : "(slack)"}: {l.meaning}
                </Text>
              ))}
            </Box>
            <OriginMark of={["engine", "page"]} run={live} note="parts, multipliers and meanings are the witness's; the sum of the parts and its difference from the correction are computed here" />
          </>
        );
      })() : (
        <Text size="sm" c="dimmed">The decomposition is read from the reconciliation of Example 5.</Text>
      )}
    </Example>,
  );

  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "quadratic-programme", title: QP_STEPS.find((s) => s.n === 1)!.title,
      pieces: [figure, { kind: "step", n: 1 }] },
    section("working-set", 2, bench(<Example n={1} title="Equality-constrained step on the first working set"><EqualityStepExample /></Example>)),
    section("step-length", 3, bench(<Example n={2} title="Step length from the origin"><StepLengthExample /></Example>)),
    section("multipliers", 4, bench(<Example n={3} title="Release of a constraint from a warm start"><ReleaseExample /></Example>)),
    section("termination", 5, bench(<Example n={4} title="Check problem against the engine's assertion"><AnchorExample /></Example>)),
    section("reconciliation", 6, reconciliation),
    section("price-in-sigma", 7, decomposition),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Constrained quadratic programming: the active-set method",
    question: QP_OPENING,
    steps: QP_STEPS,
    quiz: QP_QUIZ,
    limits: QP_LIMITS,
    blocks,
  };
  return <LessonDocument tool="active-set-qp" doc={doc} />;
}
