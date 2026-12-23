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
  RelaxationTool -- the chapter "Relaxation: the first rung of recycle
  numerics" (C535, handbook form; DEV.md 4c C246).

  THE FIGURES.  (i) the cobweb with a draggable loop gain and a relaxation
  slider, the effective slope drawn as a second line; (ii) the error per pass
  on a log axis for direct substitution, relaxed, Wegstein and Newton;
  (iii) the (a, w) map; (iv) the engine: the change of the tear vector per
  pass of process03_recycle under `recycleSolver directSubstitution;
  recycleRelaxation w;` for three w, parsed from the engine's own log.

  Figures (i)-(iii) and Examples 1-7 are arithmetic on a one-variable linear
  toy declared in relaxationMath (origin mark "page"); figure (iv) and
  Examples 8-9 are the engine.  Colours and dash patterns per method are those
  of the Wegstein chapter (direct red, Wegstein orange, Newton blue); the
  relaxed method is green; each curve also differs by dash and marker.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import {
  Alert, Badge, Box, Group, Loader, SegmentedControl, Stack, Text, Title,
} from "@mantine/core";

import { Tex } from "./lessonStep.js";
import {
  RELAXATION_LIMITS, RELAXATION_OPENING, RELAXATION_QUIZ, RELAXATION_STEPS,
} from "./relaxationLesson.js";
import {
  LessonDocument, type LessonBlock, type LessonDoc, type Piece,
} from "./lessonDocument.js";
import { GainMap, RELAXED, SlopeCobweb } from "./RelaxationFigures.js";
import { DIRECT, ErrorPlot, NEWTON, WEGSTEIN } from "./WegsteinTool.js";
import { KnobSlider, type PanelKnob } from "./knobPanel.js";
import { useNarrowViewport } from "./methodsChrome.js";
import { useMethodRun } from "../../case/methodRun.js";
import { OriginMark } from "./origin.js";
import { recycleResidual } from "./wegsteinMath.js";
import {
  ENGINE_QMAX, ENGINE_QMIN, ENGINE_W_VALUES, GAIN_MAX, GAIN_MIN, OPEN_QMAX,
  OPEN_QMIN, RELAXATION_WITNESS, W_MAX, W_MIN, asymptoticRatio, drive,
  effectiveSlope, inexactDrive, optimalW, passCount, passesToReduce, region,
  relaxationOverrides, tearDeltas,
} from "./relaxationMath.js";

const GAIN: PanelKnob = {
  id: "a", label: "loop gain a", min: GAIN_MIN, max: GAIN_MAX, step: 0.01,
  why: "Slope of the plant's response G at the fixed point: the fraction of an error that "
    + "survives one trip round the loop.  Below -1 the loop overshoots with growing "
    + "amplitude; at 1 or above it runs away.  The red point of the cobweb sets the same value.",
};
const FACTOR: PanelKnob = {
  id: "w", label: "relaxation factor w", min: W_MIN, max: W_MAX, step: 0.01,
  why: "Fraction of the step from the old guess to G(x) that is taken.  The value 1 is plain "
    + "substitution.  The engine's recycleRelaxation accepts 0 < w <= 1; the range above 1 "
    + "is drawn for comparison with Wegstein.",
};
const LOG_ETA: PanelKnob = {
  id: "logEta", label: "log10 of the inner tolerance factor", min: -4, max: 0, step: 0.5,
  why: "The inner solve of each outer pass stops at this fraction of the current outer "
    + "error (the analogue of the 1e-3 of the rate-based segment).  The value -4 is nearly "
    + "exact; 0 makes the inner error as large as the outer error.",
};

/** Floor for the log plot: an exact zero (Newton's one-step landing) cannot be
 *  drawn on a log axis, so it is drawn at the machine floor. */
const FLOOR = 1e-16;

/** The engine's own verdict line, quoted rather than reconstructed. */
const verdictOf = (log: string | null | undefined): string | null =>
  (log ?? "").split("\n").map((l) => l.trim())
    .find((l) => /^(Recycle converged|WARNING: recycle)/.test(l)) ?? null;

/** One engine run of the witness at a given factor: a hook per factor, called
 *  at a FIXED count so the order never changes. */
function useWitnessRun(w: number) {
  return useMethodRun(
    RELAXATION_WITNESS, relaxationOverrides(w), `relax:${w}`, "choupoSolve");
}

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

/** A worked example, headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap="xs" mt={4}>{children}</Stack>
    </Box>
  );
}

const f = (v: number, d = 3): string => v.toFixed(d);
/** The size of an error in one digit; an exact zero is written 0. */
const err1 = (v: number): string => (v === 0 ? "0" : Math.abs(v).toExponential(1));

/** The example table: rows of text cells. */
function Rows({ head, rows }: { head: readonly string[]; rows: readonly (readonly string[])[] }): JSX.Element {
  return (
    <Box style={{ overflowX: "auto" }}>
      <table style={{ borderCollapse: "collapse", fontSize: 13 }}>
        <thead>
          <tr>{head.map((h) => (
            <th key={h} style={{ textAlign: "right", padding: "2px 10px", fontWeight: 600 }}>{h}</th>))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{r.map((c, j) => (
              <td key={j} style={{ textAlign: j === 0 ? "left" : "right", padding: "2px 10px",
                fontVariantNumeric: "tabular-nums" }}>{c}</td>))}
            </tr>))}
        </tbody>
      </table>
    </Box>
  );
}

export function RelaxationTool(): JSX.Element {
  const narrow = useNarrowViewport();

  const [a, setA] = useState(-1.5);
  const [w, setW] = useState(0.5);
  const [logEta, setLogEta] = useState(-3);
  const [clamp, setClamp] = useState<"engine" | "open">("engine");

  const qMin = clamp === "engine" ? ENGINE_QMIN : OPEN_QMIN;
  const qMax = clamp === "engine" ? ENGINE_QMAX : OPEN_QMAX;

  const runs = useMemo(() => ({
    direct: drive("direct", a, 1),
    relaxed: drive("relaxed", a, w),
    wegstein: drive("wegstein", a, w, { qMin, qMax }),
    newton: drive("newton", a, w),
  }), [a, w, qMin, qMax]);

  const exactRun = useMemo(() => inexactDrive(a, w, 0), [a, w]);
  const looseRun = useMemo(() => inexactDrive(a, w, Math.pow(10, logEta)), [a, w, logEta]);
  const aEff = effectiveSlope(a, w);
  const wOpt = optimalW(a);
  const reg = region(a, w);
  const passes = passesToReduce(a, w);
  const verdictText: Record<typeof reg, string> = {
    converges: passes === null ? "" : `Converges: the error is multiplied by ${Math.abs(aEff).toFixed(3)} per pass; ${passes} passes reduce it by 1e-6.`,
    "oscillates-out": "Does not converge: the effective slope is below -1, so the error alternates in sign and grows.  A smaller w brings it inside (-1, 1).",
    runaway: "Does not converge: the gain is at least 1, so the effective slope is at least 1 for every w from 0 to 1.",
    neutral: "Does not converge: the effective slope is exactly -1 or 1, so the error neither grows nor shrinks.",
  };

  // ---- The engine: three real runs ------------------------------------------
  const r0 = useWitnessRun(ENGINE_W_VALUES[0]);
  const r1 = useWitnessRun(ENGINE_W_VALUES[1]);
  const r2 = useWitnessRun(ENGINE_W_VALUES[2]);
  const engineRuns = [r0, r1, r2];
  const style = [
    { colour: DIRECT, dash: "", marker: "square" as const },
    { colour: RELAXED, dash: "5 3", marker: "circle" as const },
    { colour: WEGSTEIN, dash: "2 3", marker: "triangle" as const },
  ];
  const logOf = (r: typeof r0): string | undefined => r.result?.log ?? r.log ?? undefined;
  /** The engine's change of the tear vector per pass; the global mass imbalance when the
   *  log carries no table. */
  const seriesOf = (r: typeof r0): { values: number[]; what: "delta" | "mass" } | null => {
    const d = tearDeltas(logOf(r));
    if (d.length >= 2) return { values: d, what: "delta" };
    const m = recycleResidual(r.result?.convergence, "mass");
    return m ? { values: m, what: "mass" } : null;
  };
  const series = engineRuns.map(seriesOf);
  const engineTraces = series.flatMap((s, i) => s
    ? [{ label: `w = ${ENGINE_W_VALUES[i]}`, ...(style[i] as typeof style[0]),
      values: s.values.map((v) => Math.max(v, FLOOR)) }] : []);
  const drawn = series.every((s) => s === null || s.what === "delta")
    ? "|Δtear|_2 per pass, the engine's convergence quantity"
    : "the global mass imbalance per pass";
  const rail = narrow ? "1fr" : "minmax(220px, 280px) 1fr";

  const toTrace = (label: string, colour: string, dash: string,
    marker: "circle" | "square" | "triangle", e: number[]) =>
    ({ label, colour, dash, marker, values: e.map((v) => Math.max(v, FLOOR)) });

  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: RELAXATION_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

  // ---- The figure: controls and cobweb, drawn at once -------------------------
  const figure = bench(
    <Box style={{ display: "grid", gap: 16, gridTemplateColumns: rail }}>
      <Stack gap={8}>
        <OriginMark of="assumption" note="the loop gain and the factor set by the controls" />
        <KnobSlider knob={GAIN} value={a} showWhy
          onChange={(v) => setA(Math.min(GAIN_MAX, Math.max(GAIN_MIN, v)))} />
        <KnobSlider knob={FACTOR} value={w} showWhy
          onChange={(v) => setW(Math.min(W_MAX, Math.max(W_MIN, v)))} />
        <Group gap={6} wrap="wrap">
          <Badge variant="light" color="gray">effective slope {aEff.toFixed(3)}</Badge>
          <Badge variant="light" color="gray">
            optimal w {wOpt === null ? "not defined for a >= 1" : wOpt.toFixed(3)}
          </Badge>
        </Group>
        <Text size="sm" role="status">{verdictText[reg]}</Text>
      </Stack>
      <Stack gap={6}>
        <OriginMark of="page" note="this chapter's arithmetic on the one-variable loop" />
        <Title order={5}>Cobweb of the relaxed iteration</Title>
        <SlopeCobweb a={a} w={w} onGain={setA} />
        <Text size="xs" c="dimmed">
          Red solid line: the plant's return, <Tex mode="inline" src="y = a\,x" />.  Green dashed
          line: the relaxed map, whose slope is the effective slope.  Dotted red staircase: direct
          substitution.  Solid green staircase: relaxation.  The fixed point is where a line meets
          the dotted diagonal.  The loop gain is also set by the red point.
        </Text>
      </Stack>
    </Box>,
  );

  const errorPlot = bench(
    <Stack gap={6}>
      <OriginMark of="page" note="the four iterations run on the one-variable loop" />
      <Title order={5}>Error after each pass, four methods</Title>
      <Group gap="xs">
        <Text size="xs" fw={600}>Wegstein clamp</Text>
        <SegmentedControl size="xs" value={clamp}
          onChange={(v) => setClamp(v as "engine" | "open")}
          data={[
            { value: "engine", label: "engine default [-1, 0]" },
            { value: "open", label: "open [-5, 0.99]" },
          ]} />
      </Group>
      <ErrorPlot traces={[
        toTrace("direct", DIRECT, "", "square", runs.direct.err),
        toTrace("relaxed", RELAXED, "5 3", "circle", runs.relaxed.err),
        toTrace("Wegstein", WEGSTEIN, "2 3", "triangle", runs.wegstein.err),
        toTrace("Newton", NEWTON, "8 3", "circle", runs.newton.err),
      ]} />
      <Text size="xs" c="dimmed">
        A straight descending line is a constant effective slope; its steepness is the number of
        digits gained per pass.  On the linear loop Newton lands in one pass.  With the engine's
        default clamp Wegstein keeps w between 1 and 2, so on an oscillating loop it equals direct
        substitution; the open clamp reaches the optimal factor.
      </Text>
    </Stack>,
  );

  const gainMap = bench(
    <Stack gap={6}>
      <OriginMark of="page" note="the convergence condition evaluated over the (a, w) plane" />
      <Title order={5}>Map of convergent factors against loop gain</Title>
      <GainMap a={a} w={w} onPoint={(aa, ww) => { setA(aa); setW(ww); }} />
      <Text size="xs" c="dimmed">
        Green band: <Tex mode="inline" src={String.raw`\lvert 1 - w + w\,a \rvert < 1`} />, the
        iteration contracts.  Green curve: the optimal factor, where the effective slope is zero.
        Red region on the right: gain above 1, where no positive factor contracts.  Orange strip: w
        above 1, outside the range of recycleRelaxation.  The white point marks the controls; it
        moves with a click or a drag.
      </Text>
    </Stack>,
  );

  const inexact = bench(
    <Stack gap={8}>
      <OriginMark of="assumption" note="the one-variable loop, each pass's G(x) an inner iteration gaining one decade per step" />
      <Title order={5}>Inner iterations against outer passes</Title>
      <KnobSlider knob={LOG_ETA} value={logEta} showWhy
        onChange={(v) => setLogEta(Math.min(0, Math.max(-4, v)))} />
      <Group gap={6} wrap="wrap" role="status">
        <Badge variant="light" color="gray">
          exact inside: {exactRun.outer} outer, {exactRun.inner} inner
          {exactRun.stop === "converged" ? "" : ` (${exactRun.stop})`}
        </Badge>
        <Badge variant="light" color="gray">
          tolerance tied to the outer error: {looseRun.outer} outer, {looseRun.inner} inner
          {looseRun.stop === "converged" ? "" : ` (${looseRun.stop})`}
        </Badge>
      </Group>
      <Text size="xs" c="dimmed">
        The gain a and factor w of the controls above apply.  Each pass stops its inner solve at the
        factor times the current outer error (capped at 1e-3, and 1e-10 on the last pass); the exact
        run uses 1e-10 on every pass.  A larger factor lowers the inner work and raises the outer
        passes.  The inner rate is an assumption of the toy, so the counts show the trade-off and
        not the engine's numbers.
      </Text>
    </Stack>,
  );

  // ---- Examples on the toy (arithmetic of this chapter) ------------------------
  const ex1 = (() => {
    const aa = 0.8, n = passesToReduce(aa, 1);
    const d = drive("direct", -1.5, 1, { maxIter: 80 });
    return bench(
      <Example n={1} title="Passes of direct substitution">
        <OriginMark of="page" note="relaxationMath on a = 0.8 and a = -1.5" />
        <Text size="sm">
          A loop of gain a = {aa}: the error is multiplied by {aa} per pass, and ln(1e-6)/ln({aa}) rounds up to{" "}
          <b>{n}</b> passes for six digits.  A loop of gain a = -1.5: the factor 1.5 in magnitude
          gives an error that alternates in sign and exceeds 1e6 after {d.u.length - 1} passes
          ({d.stop}).
        </Text>
      </Example>);
  })();
  const ex2 = (() => {
    const aa = -1.5, ww = 0.5, ae = effectiveSlope(aa, ww), n = passesToReduce(aa, ww);
    return bench(
      <Example n={2} title="Relaxation of an oscillating loop">
        <OriginMark of="page" note="relaxationMath on a = -1.5, w = 0.5" />
        <Text size="sm">
          a = {aa}, w = {ww}: a_eff = 1 - {ww} + {ww} ({aa}) = <b>{f(ae, 2)}</b>.  The error alternates in sign and
          shrinks by a factor {f(Math.abs(ae), 2)} per pass: {n} passes for six digits, where direct
          substitution (a_eff = {aa}) diverges.
        </Text>
      </Example>);
  })();
  const ex3 = (() => {
    const aa = -3, bound = 2 / (1 - aa);
    return bench(
      <Example n={3} title="Largest convergent factor">
        <OriginMark of="page" note="the bound 2/(1 - a) at a = -3 and a = 1.2" />
        <Text size="sm">
          a = {aa}: w &lt; 2/(1 - a) = 2/{1 - aa} = <b>{f(bound, 2)}</b>.  At w = {f(bound - 0.01, 2)} the
          effective slope is {f(effectiveSlope(aa, bound - 0.01), 2)}; at w = {f(bound + 0.01, 2)} it is{" "}
          {f(effectiveSlope(aa, bound + 0.01), 2)}.  For a = 1.2 the effective slope is{" "}
          {f(effectiveSlope(1.2, 0.01), 3)} at w = 0.01 and {f(effectiveSlope(1.2, 1), 3)} at w = 1: at
          least 1 throughout.
        </Text>
      </Example>);
  })();
  const ex4 = (() => {
    const aa = 0.5, wo = optimalW(aa) as number;
    const r = drive("relaxed", aa, wo, { maxIter: 3, tol: 1e-12 });
    return bench(
      <Example n={4} title="Optimal factor of a loop with gain 0.5">
        <OriginMark of="page" note="relaxationMath on a = 0.5" />
        <Text size="sm">
          w_opt = 1/(1 - {aa}) = <b>{f(wo, 2)}</b>, an over-relaxation.  The first relaxed pass leaves an
          error of {err1(r.u[1] as number)}; direct substitution needs{" "}
          {passesToReduce(aa, 1)} passes for six digits, and the largest factor the engine accepts, w = 1,
          is direct substitution.
        </Text>
      </Example>);
  })();
  const ex5 = (() => {
    const aa = -1.5;
    const eng = drive("wegstein", aa, 1, { qMin: ENGINE_QMIN, qMax: ENGINE_QMAX, maxIter: 40 });
    const open = drive("wegstein", aa, 1, { qMin: OPEN_QMIN, qMax: OPEN_QMAX, maxIter: 40 });
    return bench(
      <Example n={5} title="Wegstein with the engine's clamp and with an open clamp">
        <OriginMark of="page" note="relaxationMath wegstein, a = -1.5, clamps [-1, 0] and [-5, 0.99]" />
        <Text size="sm">
          a = {aa}: the unclamped coefficient is q = a/(a - 1) = {f(aa / (aa - 1), 2)}, which lies above
          the engine's upper bound 0, so the engine's Wegstein takes q = 0 and follows direct
          substitution ({eng.stop} after {eng.u.length - 1} passes).  With the open clamp the
          method reaches w = 1 - q = {f(1 - aa / (aa - 1), 2)} = 1/(1 - a) and the error falls
          below 1e-12 in {open.u.length - 1} passes ({open.stop}).
        </Text>
      </Example>);
  })();
  const ex6 = (() => {
    const aa = -1.5, r = drive("newton", aa, 1, { maxIter: 3, tol: 1e-12 });
    return bench(
      <Example n={6} title="Newton's step on the linear loop">
        <OriginMark of="page" note="relaxationMath newton, a = -1.5" />
        <Text size="sm">
          r(x) has slope a - 1 = {f(aa - 1, 2)}; the step -r/(a - 1) from an error of 1 leaves{" "}
          {err1(r.u[1] as number)} after one pass, with no line search needed on a
          linear residual.
        </Text>
      </Example>);
  })();
  const ex7 = (() => {
    const aa = 0.5, ww = 1, ex = inexactDrive(aa, ww, 0), lo = inexactDrive(aa, ww, 1e-3);
    return bench(
      <Example n={7} title="Inner work with a tolerance tied to the outer error">
        <OriginMark of="assumption" note="inexactDrive on a = 0.5, w = 1; one decade of inner accuracy per inner iteration" />
        <Text size="sm">
          Exact inner solves (1e-10 every pass): {ex.outer} outer passes, {ex.inner} inner iterations.
          Tolerance 1e-3 times the outer error: {lo.outer} outer passes, {lo.inner} inner iterations,
          {" "}{f(100 * (1 - lo.inner / ex.inner), 0)} % less inner work.
        </Text>
      </Example>);
  })();

  // ---- Examples on the engine -------------------------------------------------
  const wIdx = (x: number) => ENGINE_W_VALUES.indexOf(x as typeof ENGINE_W_VALUES[number]);
  const allDeltas = engineRuns.map((r) => tearDeltas(logOf(r)));
  const rho = allDeltas.map((d) => asymptoticRatio(d, 3));
  const rho1 = rho[wIdx(1)] ?? null;
  const exEngineRuns = bench(
    <Example n={8} title="Passes and decay ratio of the tear change in process03_recycle">
      <OriginMark of="engine" note="three solves of process03_recycle under directSubstitution; the table is read from each run's log" />
      {engineRuns.some((r) => r.busy) && (
        <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">solving the flowsheet…</Text></Group>
      )}
      <Rows
        head={["w", "passes", "ratio, last 3 passes", "predicted 1 - w + w ρ(1)"]}
        rows={ENGINE_W_VALUES.map((x, i) => [
          String(x),
          String(passCount(logOf(engineRuns[i] as typeof r0)) ?? "-"),
          rho[i] === null || rho[i] === undefined ? "-" : f(rho[i] as number),
          rho1 === null ? "-" : f(1 - x + x * rho1),
        ])} />
      <Text size="sm">
        The ratio of successive |Δtear|_2 values is the effective slope of the iteration.  The
        w = 1 run gives the slowest decay ratio ρ(1) of the loop; the relaxation relation then
        predicts the other two ratios.  The first passes at w = 0.3 and 0.6 decay by 1 - w, the
        effective slope of a mode of gain near 0, and the ratio later rises to the value of the
        slowest mode.  Since the slowest mode has a gain between 0 and 1, its optimal factor lies
        above 1, and among the factors the engine accepts, w = 1 needs the fewest passes.
      </Text>
    </Example>,
  );
  const exEngineTear = bench(
    <Example n={9} title="The fixed point and the engine's verdict at each factor">
      <OriginMark of="engine" note="the tear stream and the verdict line of each run" />
      {engineRuns.some((r) => r.err) && engineRuns.map((r, i) => r.err ? (
        <Alert key={i} color="red" title={`The w = ${ENGINE_W_VALUES[i]} run did not finish`}>
          <Text size="sm">{r.err}</Text>
        </Alert>
      ) : null)}
      <Group gap="xs" wrap="wrap">
        {engineRuns.map((r, i) => {
          const v = verdictOf(logOf(r));
          const tear = r.result?.streams.find(
            (s) => s.name === "recycle" || s.name.endsWith(".recycle"));
          return v ? (
            <Box key={i} px="sm" py={4}
              style={{ borderLeft: "3px solid var(--mantine-color-default-border)" }}>
              <Text size="xs" fw={600}>w = {ENGINE_W_VALUES[i]}</Text>
              <Text size="xs" ff="monospace"
                style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{v}</Text>
              {tear && (
                <Text size="xs" c="dimmed">
                  tear F = {tear.F.toExponential(4)} kmol/s, T = {tear.T.toFixed(2)} K
                </Text>
              )}
            </Box>
          ) : null;
        })}
      </Group>
      <Text size="sm">
        The three tear flows agree to the convergence tolerance: the fixed point belongs to the
        topology and the feeds, and the factor decides the path.  On a loop that already converges
        a smaller w costs passes; a factor below 1 pays where direct substitution diverges, as in
        Example 2.
      </Text>
    </Example>,
  );

  const engineFigure = bench(
    <Stack gap={10}>
      <OriginMark of="engine" note="three recycle solves in this browser; every iterate is the engine's" />
      <Title order={5}>Tear change per pass of process03_recycle, three factors</Title>
      <Text size="xs" c="dimmed">
        Three complete runs of <Text span ff="monospace" size="xs">tutorials/{RELAXATION_WITNESS}</Text>{" "}
        with <Text span ff="monospace" size="xs">recycleSolver directSubstitution;</Text> and{" "}
        <Text span ff="monospace" size="xs">recycleRelaxation w;</Text> written into system/solverDict,
        for w = {ENGINE_W_VALUES.join(", ")}.  Drawn: {drawn}.
      </Text>
      {engineTraces.length > 0 && <ErrorPlot traces={engineTraces} yLabel="change of the tear per pass, |Δtear|_2" />}
    </Stack>,
  );

  const blocks: LessonBlock[] = [
    { id: "gain", title: RELAXATION_STEPS.find((s) => s.n === 1)!.title,
      pieces: [figure, { kind: "step", n: 1 }, ex1] },
    section("relaxation", 2, ex2),
    section("range", 3, ex3, gainMap),
    section("optimal", 4, ex4),
    section("wegstein", 5, errorPlot, ex5),
    section("newton", 6, ex6),
    section("segregated", 7),
    section("inexact", 8, inexact, ex7),
    section("engine", 9, engineFigure, exEngineRuns, exEngineTear),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Relaxation: the first rung of recycle numerics",
    question: RELAXATION_OPENING,
    steps: RELAXATION_STEPS,
    quiz: RELAXATION_QUIZ,
    limits: RELAXATION_LIMITS,
    blocks,
  };
  return <LessonDocument tool="relaxation" doc={doc} />;
}
