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
  WegsteinTool -- the chapter "Wegstein acceleration of a recycle" (C535,
  handbook form).

  THE FIGURES.  (i) the recursion on a two-variable linear toy declared in
  wegsteinMath: error per sweep of direct substitution, Wegstein and Newton,
  with the loop gains, the coupling and the clamp as controls; (ii) the
  secant drawn through the last two sweeps of one variable (cobweb); (iii) the
  table of secants and coefficients, one row per variable per sweep, in a
  selectable unit system; (iv) the engine: four solves of process03_recycle
  (direct substitution and Wegstein at three clamps), read from the engine's
  own log.

  Figures (i)-(iii) and Examples 1-6 are arithmetic on the toy (origin mark
  "page"; `wegsteinStep` transcribes src/solver/Wegstein.cpp:51-96, and the
  engine publishes neither s nor q); figure (iv) and Examples 7-9 are the
  engine.  Curves differ by dash pattern and marker shape as well as colour.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import {
  Alert, Badge, Box, Group, Loader, SegmentedControl, Slider, Stack, Switch,
  Table, Text, Title,
} from "@mantine/core";

import { WegsteinCobweb } from "./WegsteinCobweb.js";
import { SlopeHandle } from "./RelaxationFigures.js";
import { useNarrowViewport } from "./methodsChrome.js";
import {
  WEGSTEIN_LIMITS, WEGSTEIN_OPENING, WEGSTEIN_QUIZ, WEGSTEIN_STEPS,
} from "./wegsteinLesson.js";
import {
  LessonDocument, type LessonBlock, type LessonDoc, type Piece,
} from "./lessonDocument.js";
import { KnobSlider, PanelNote, type PanelKnob } from "./knobPanel.js";
import { useMethodRun } from "../../case/methodRun.js";
import { asymptoticRatio, passCount, tearDeltas } from "./relaxationMath.js";
import {
  DISPLAY_UNITS, ENGINE_RUNS, RECYCLE_QMAX_DEFAULT, RECYCLE_QMIN_DEFAULT,
  TOY_DEFAULTS, TOY_F_SEED, TOY_F_STAR, TOY_T_SEED, TOY_T_STAR,
  WEGSTEIN_WITNESS, WITNESS_TEAR,
  clampSummary, driveDirect, driveNewton, driveWegstein, driveWegsteinInUnits,
  engineRunOverrides, normL2, rescale, toyEigenvalues, toyG, toySpectralRadius,
  wegsteinStep,
  type DisplayUnits, type SolveTrace, type ToyMap,
} from "./wegsteinMath.js";
import { OriginMark } from "./origin.js";

/** The engine's own unit system, named once so no reader of this file has to
 *  know that it is the first entry of the list. */
const SI_UNITS: DisplayUnits = DISPLAY_UNITS[0] ?? {
  id: "si", label: "SI", scale: [1, 1], offset: [0, 0], names: ["kmol/s", "K"],
};

// ---- Drawing constants ------------------------------------------------------

const GRID = "var(--mantine-color-default-border)";
const INK = "var(--mantine-color-dimmed)";
export const DIRECT = "#ef9a9a";
export const WEGSTEIN = "#ffb74d";
export const NEWTON = "#64b5f6";
export const MEASURED = "#26c6da";

const VW = 720;
const VH = 220;
const X0 = 56, X1 = VW - 96, Y0 = 16, Y1 = VH - 30;

const fmt = (v: number | null | undefined, d = 4): string =>
  v === null || v === undefined || !Number.isFinite(v) ? "—" : v.toFixed(d);
const fmtExp = (v: number | null | undefined, d = 3): string =>
  v === null || v === undefined || !Number.isFinite(v)
    ? "—" : v.toExponential(d);

/** A semilog-y error plot over an integer iteration axis.  Hand-drawn rather
 *  than reached through the plotting bundle: three short polylines and a
 *  decade grid do not justify pulling Plotly into this module. */
export function ErrorPlot({ traces, yLabel = "distance to the answer (scaled)" }: {
  traces: readonly { label: string; colour: string; dash: string;
    marker: "circle" | "square" | "triangle"; values: number[] }[];
  yLabel?: string;
}): JSX.Element {
  const all = traces.flatMap((t) => t.values)
    .filter((v) => v > 0 && Number.isFinite(v));
  const kMax = Math.max(4, ...traces.map((t) => t.values.length - 1));
  const hi = all.length > 0 ? Math.max(...all) : 1;
  const lo = all.length > 0 ? Math.min(...all) : 1e-10;
  const eHi = Math.ceil(Math.log10(hi));
  const eLo = Math.min(eHi - 2, Math.floor(Math.log10(Math.max(lo, 1e-14))));
  const x = (k: number) => X0 + ((X1 - X0) * k) / kMax;
  const y = (v: number) => {
    const e = Math.log10(Math.max(v, Math.pow(10, eLo)));
    return Y1 - ((Y1 - Y0) * (e - eLo)) / (eHi - eLo);
  };
  const decades: number[] = [];
  //  Never more than about ten decades written: the labels would run into one another.
  const eStep = Math.max(1, Math.ceil((eHi - eLo) / 10));
  for (let e = eHi; e >= eLo; e -= eStep) decades.push(e);
  const kTicks: number[] = [];
  const kStep = Math.max(1, Math.round(kMax / 8));
  for (let k = 0; k <= kMax; k += kStep) kTicks.push(k);
  //  The label of each curve stands at its last point; labels that would
  //  overlap are moved apart, lowest curve last.
  const ends = traces.map((t) => ({ label: t.label, k: t.values.length - 1, v: t.values[t.values.length - 1] ?? 0 }))
    .filter((e) => e.k >= 0 && e.v > 0)
    .map((e) => ({ label: e.label, x: Math.min(x(e.k) + 6, X1 + 4), y: y(e.v) + 3 }))
    .sort((p, q) => p.y - q.y);
  const labelY = new Map<string, number>();
  const placed: { x: number; y: number }[] = [];
  for (const e of ends) {
    let at = e.y;
    for (const p of placed) if (Math.abs(p.x - e.x) < 120 && Math.abs(at - p.y) < 11) at = p.y + 11;
    placed.push({ x: e.x, y: at });
    labelY.set(e.label, at);
  }
  return (
    <Box style={{ width: "100%", overflowX: "auto" }}>
      <svg viewBox={`0 0 ${VW} ${VH}`} width="100%"
        style={{ display: "block", minWidth: 320 }}
        role="img"
        aria-label={"Scaled distance to the fixed point against sweep number, "
          + "one curve per solver"}>
        {decades.map((e) => (
          <g key={e}>
            <line x1={X0} x2={X1} y1={y(Math.pow(10, e))} y2={y(Math.pow(10, e))}
              stroke={GRID} strokeWidth={1} strokeDasharray="2 4" />
            <text x={X0 - 6} y={y(Math.pow(10, e)) + 3} textAnchor="end"
              fontSize={9} fill={INK}>1e{e}</text>
          </g>
        ))}
        {kTicks.map((k) => (
          <text key={`k${k}`} x={x(k)} y={Y1 + 14} textAnchor="middle"
            fontSize={9} fill={INK}>{k}</text>
        ))}
        <line x1={X0} x2={X1} y1={Y1} y2={Y1} stroke={GRID} strokeWidth={1} />
        <text x={X0} y={Y1 + 26} fontSize={9} fill={INK}>
          sweep k (each is one full pass through the plant)
        </text>
        <text x={X0 - 48} y={Y0 - 4} fontSize={9} fill={INK}>
          {yLabel}
        </text>
        {traces.map((t) => {
          const pts = t.values
            .map((v, k) => (v > 0 && Number.isFinite(v)
              ? `${x(k).toFixed(1)},${y(v).toFixed(1)}` : ""))
            .filter(Boolean).join(" ");
          const last = t.values.length - 1;
          const lastV = t.values[last] ?? 0;
          return (
            <g key={t.label}>
              <polyline points={pts} fill="none" stroke={t.colour}
                strokeWidth={2} strokeDasharray={t.dash} />
              {t.values.map((v, k) => (v > 0 && Number.isFinite(v) ? (
                t.marker === "circle"
                  ? <circle key={k} cx={x(k)} cy={y(v)} r={2.6} fill={t.colour} />
                  : t.marker === "square"
                  ? <rect key={k} x={x(k) - 2.4} y={y(v) - 2.4} width={4.8}
                      height={4.8} fill={t.colour} />
                  : <polygon key={k} fill={t.colour}
                      points={`${x(k)},${y(v) - 3} ${x(k) - 3},${y(v) + 2.4} `
                        + `${x(k) + 3},${y(v) + 2.4}`} />
              ) : null))}
              {last >= 0 && lastV > 0 && (
                <text x={Math.min(x(last) + 6, X1 + 4)} y={labelY.get(t.label) ?? y(lastV) + 3}
                  fontSize={9} fill={t.colour}>{t.label}</text>
              )}
            </g>
          );
        })}
      </svg>
    </Box>
  );
}

// ---- Knobs ------------------------------------------------------------------

const GAIN_F: PanelKnob = {
  id: "a", label: "loop gain on the flow", min: 0, max: 0.98, step: 0.01,
  why: "Fraction of a disturbance in the assumed recycle flow that survives one pass round the "
    + "loop.  A gain near 1 is a plant that recycles most of what it makes, and it is what makes "
    + "direct substitution slow.",
};
const GAIN_T: PanelKnob = {
  id: "b", label: "loop gain on the temperature", min: 0, max: 0.98, step: 0.01,
  why: "The same fraction for the temperature direction.  The two directions are independent "
    + "while the coupling below is zero.",
};
const COUPLE: PanelKnob = {
  id: "c", label: "coupling between them", min: 0, max: 0.4, step: 0.01,
  why: "Fraction of a disturbance in the flow that returns as a disturbance in the temperature, "
    + "and the reverse.  The per-variable secants of Wegstein ignore it; the Jacobian of Newton "
    + "contains it.",
};
const QMIN: PanelKnob = {
  id: "qmin", label: "clamp lower bound q_min", min: -8, max: 0, step: 0.1,
  why: "The most negative coefficient allowed.  The value 0 collapses the clamp to a point and "
    + "Wegstein reduces to direct substitution; -1 is the engine's recycle default and -5 the "
    + "default of the Wegstein class.",
};
const QMAX: PanelKnob = {
  id: "qmax", label: "clamp upper bound q_max", min: 0, max: 0.9, step: 0.05,
  why: "The largest coefficient allowed.  The value 0, used by every shipped case, replaces every "
    + "positive coefficient by 0.  A positive bound admits the damping that a slope between -1 "
    + "and 0 asks for; a slope above 1 asks for q above 1, which the bound still limits.",
};

// ---- The table of secants ---------------------------------------------------

function VariableTable({ trace, units }: {
  trace: SolveTrace; units: DisplayUnits;
}): JSX.Element {
  const rows = trace.iterates.slice(0, 12);
  return (
    <Box style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder fz="xs" miw={620}>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>k</Table.Th>
            <Table.Th>variable</Table.Th>
            <Table.Th>assumed x</Table.Th>
            <Table.Th>returned G(x)</Table.Th>
            <Table.Th>secant s</Table.Th>
            <Table.Th>q before clamp</Table.Th>
            <Table.Th>q used</Table.Th>
            <Table.Th>branch</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.flatMap((it) => {
            const xd = rescale(it.x, units);
            const gd = rescale(it.gx, units);
            return [0, 1].map((i) => (
              <Table.Tr key={`${it.k}-${i}`}>
                {i === 0
                  ? <Table.Td rowSpan={2} ff="monospace">{it.k}</Table.Td>
                  : null}
                <Table.Td>
                  {i === 0 ? "F" : "T"}{" "}
                  <Text span c="dimmed">[{units.names[i]}]</Text>
                </Table.Td>
                <Table.Td ff="monospace">
                  {i === 0 ? fmtExp(xd[0]) : fmt(xd[1], 3)}
                </Table.Td>
                <Table.Td ff="monospace">
                  {i === 0 ? fmtExp(gd[0]) : fmt(gd[1], 3)}
                </Table.Td>
                <Table.Td ff="monospace">{fmt(it.vars[i]?.s ?? null)}</Table.Td>
                <Table.Td ff="monospace">{fmt(it.vars[i]?.qRaw ?? null)}</Table.Td>
                <Table.Td ff="monospace" fw={600}>
                  {it.vars[i] ? fmt(it.vars[i].q) : "—"}
                </Table.Td>
                <Table.Td>{it.vars[i]?.why ?? "converged"}</Table.Td>
              </Table.Tr>
            ));
          })}
        </Table.Tbody>
      </Table>
    </Box>
  );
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

/** The loop's passes to reduce the error by 1e-6, rounded up. */
const passesFor = (a: number): number => Math.ceil(Math.log(1e-6) / Math.log(a));

/** The engine's own verdict line, quoted rather than reconstructed. */
const verdictOf = (log: string | null | undefined): string | null =>
  (log ?? "").split("\n").map((l) => l.trim())
    .find((l) => /^(Recycle converged|WARNING: recycle)/.test(l)) ?? null;

/** One engine run of the witness; a hook per run, called at a FIXED count. */
function useWitnessRun(i: number) {
  const spec = ENGINE_RUNS[i]!;
  return useMethodRun(WEGSTEIN_WITNESS, engineRunOverrides(spec), `wegstein:${spec.id}`, "choupoSolve");
}

/** The floor of the log plot: an exact zero cannot be drawn on a log axis. */
const FLOOR = 1e-16;

const TOY_OPTS = { tol: 1e-10, maxIter: 40 } as const;

// ---- The tool ---------------------------------------------------------------

export function WegsteinTool(): JSX.Element {
  const narrow = useNarrowViewport();
  const rail = narrow ? "1fr" : "minmax(200px, 250px) 1fr";

  // ---- The recursion (declared toy) ----------------------------------------
  const [map, setMap] = useState<ToyMap>(TOY_DEFAULTS);
  const [qMin, setQMin] = useState(RECYCLE_QMIN_DEFAULT);
  const [qMax, setQMax] = useState(RECYCLE_QMAX_DEFAULT);
  const [unitId, setUnitId] = useState<string>(SI_UNITS.id);
  const [showNewton, setShowNewton] = useState(true);
  /** The variable the cobweb opens on and the sweep whose secant it draws,
   *  both clamped at render: the trajectory shortens whenever a control moves. */
  const [cobVar, setCobVar] = useState<0 | 1>(0);
  const [cobK, setCobK] = useState(1);

  const units: DisplayUnits =
    DISPLAY_UNITS.find((u) => u.id === unitId) ?? SI_UNITS;
  const opts = { ...TOY_OPTS, units };

  const weg = useMemo(
    () => driveWegstein(map, { ...opts, qMin, qMax }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [map, qMin, qMax, units]);
  const dir = useMemo(
    () => driveDirect(map, { ...opts, qMin: 0, qMax: 0 }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [map, units]);
  const newt = useMemo(
    () => driveNewton(map, { ...opts, qMin, qMax }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [map, units]);

  const cobMaxK = weg.iterates.length - 1;
  const cobShownK = Math.min(Math.max(cobK, 1), Math.max(cobMaxK, 1));
  const cobStep = weg.iterates[cobShownK]?.vars[cobVar] ?? null;

  const eig = toyEigenvalues(map);
  const e1 = eig[0], e2 = eig[1];
  const contracting = toySpectralRadius(map) < 1;

  /** The same run, re-expressed: the coefficients must stay and the unscaled
   *  norm must move.  Two computations: the SI run, and a run whose whole
   *  state (secants, clamp, update, epsilons) lives in the selected units. */
  const invariance = useMemo(() => {
    const si = driveWegstein(map, { ...opts, qMin, qMax, units: SI_UNITS });
    const inUnits = driveWegsteinInUnits(map, { ...opts, qMin, qMax, units });
    const k = Math.min(3, si.iterates.length - 1, inUnits.iterates.length - 1);
    const a = si.iterates[k], b = inUnits.iterates[k];
    if (k < 0 || !a || !b) return null;
    let worst = 0;
    for (let i = 0; i < 2; ++i)
      worst = Math.max(worst, Math.abs((a.vars[i]?.q ?? 0) - (b.vars[i]?.q ?? 0)));
    return { k, qGap: worst, siNorm: a.deltaL2, displayNorm: b.deltaL2Display };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, qMin, qMax, units, weg]);

  // ---- The engine: four real runs -------------------------------------------
  const r0 = useWitnessRun(0);
  const r1 = useWitnessRun(1);
  const r2 = useWitnessRun(2);
  const r3 = useWitnessRun(3);
  const engineRuns = [r0, r1, r2, r3];
  const logOf = (r: typeof r0): string | undefined => r.result?.log ?? r.log ?? undefined;
  const deltas = engineRuns.map((r) => tearDeltas(logOf(r)));
  const style = [
    { colour: DIRECT, dash: "", marker: "square" as const },
    { colour: WEGSTEIN, dash: "5 3", marker: "circle" as const },
    { colour: NEWTON, dash: "2 3", marker: "triangle" as const },
    { colour: MEASURED, dash: "8 3", marker: "circle" as const },
  ];
  const engineTraces = deltas.flatMap((d, i) => d.length >= 2
    ? [{ label: ENGINE_RUNS[i]!.label, ...(style[i] as typeof style[0]),
      values: d.map((v) => Math.max(v, FLOOR)) }] : []);
  const rhoDirect = asymptoticRatio(deltas[0] ?? [], 3);
  const qEst = rhoDirect === null ? null : rhoDirect / (rhoDirect - 1);
  const tearOf = (r: typeof r0) => r.result?.streams.find(
    (s) => s.name === WITNESS_TEAR || s.name.endsWith(`.${WITNESS_TEAR}`));

  // ---- Arithmetic of the examples (toy, at its declared defaults) -----------
  const defaultDirect = driveDirect(TOY_DEFAULTS, { ...TOY_OPTS, qMin: 0, qMax: 0 });

  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const titleOf = (n: number): string => WEGSTEIN_STEPS.find((s) => s.n === n)!.title;
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: titleOf(n), pieces: [{ kind: "step", n }, ...after] });

  // ---- The figure: controls, error curves, badges, drawn at once -------------
  const figure = bench(
    <Box style={{ display: "grid", gap: 16, gridTemplateColumns: rail }}>
      <Stack gap={8}>
        <OriginMark of="assumption" note="the loop gains, the coupling, the clamp and the unit system set by the controls" />
        <KnobSlider knob={GAIN_F} value={map.a} showWhy
          onChange={(v) => setMap((m) => ({ ...m, a: v }))} />
        <KnobSlider knob={GAIN_T} value={map.b} showWhy
          onChange={(v) => setMap((m) => ({ ...m, b: v }))} />
        <KnobSlider knob={COUPLE} value={map.c} showWhy
          onChange={(v) => setMap((m) => ({ ...m, c: v }))} />
        <KnobSlider knob={QMIN} value={qMin} showWhy onChange={setQMin} />
        <KnobSlider knob={QMAX} value={qMax} showWhy onChange={setQMax} />
        <Box>
          <Text size="xs" fw={600} mb={4}>unit system of the tear vector</Text>
          <SegmentedControl size="xs" fullWidth orientation="vertical"
            value={unitId} onChange={setUnitId}
            data={DISPLAY_UNITS.map((u) => ({ value: u.id, label: u.label }))} />
        </Box>
        <Switch size="xs" checked={showNewton} label="Newton curve"
          onChange={(e) => setShowNewton(e.currentTarget.checked)} />
        <PanelNote>
          The fixed point of the toy is F = {TOY_F_STAR.toExponential(1)} kmol/s at T = {TOY_T_STAR} K;
          the first assumption is {TOY_F_SEED.toExponential(1)} kmol/s at {TOY_T_SEED} K.  The engine
          packs the Wegstein tear in kmol/s, K and bar only; the unit system of the selector is a
          question about the method.
        </PanelNote>
      </Stack>
      <Stack gap={10}>
        <OriginMark of="page" note="this chapter's transcription of the engine's Wegstein update, run on the two-variable linear loop" />
        <Title order={5}>Error after each sweep: direct substitution, Wegstein and Newton</Title>
        {!contracting && (
          <Alert color="orange" title="Loop outside the contraction range">
            The larger eigenvalue of the map is {fmt(Math.max(Math.abs(e1), Math.abs(e2)), 3)}, at
            or above 1: direct substitution diverges on this loop, and the curves show the problem
            rather than the accelerator.  The loop contracts when both eigenvalues lie inside (-1, 1).
          </Alert>
        )}
        <ErrorPlot traces={[
          { label: "direct substitution", colour: DIRECT, dash: "6 3",
            marker: "triangle", values: dir.iterates.map((i) => i.errScaled) },
          { label: "Wegstein", colour: WEGSTEIN, dash: "",
            marker: "square", values: weg.iterates.map((i) => i.errScaled) },
          ...(showNewton ? [{ label: "Newton", colour: NEWTON, dash: "2 3",
            marker: "circle" as const, values: newt.iterates.map((i) => i.errScaled) }] : []),
        ]} />
        <Group gap="xs" wrap="wrap">
          <Badge variant="light" color="red">
            direct substitution: {dir.iterates.length} sweeps{dir.converged ? "" : " (not converged)"}
          </Badge>
          <Badge variant="light" color="orange">
            Wegstein: {weg.iterates.length} sweeps{weg.converged ? "" : ` (${weg.stop === "cap" ? "not converged" : weg.stop})`}
          </Badge>
          {showNewton && (
            <Badge variant="light" color="blue">
              Newton: {newt.iterates.length} sweeps{newt.converged ? "" : ` (${newt.stop === "cap" ? "not converged" : newt.stop})`}
            </Badge>
          )}
          <Badge variant="outline">eigenvalues {fmt(e1, 3)} and {fmt(e2, 3)}</Badge>
        </Group>
        <Text size="xs" c="dimmed">
          The error is the distance to the fixed point in units of the declared disturbance of each
          variable.  On a linear map Newton lands on the fixed point in one step at any coupling,
          because its Jacobian is exact.
        </Text>
      </Stack>
    </Box>,
  );

  // ---- The cobweb: the secant through the last two sweeps --------------------
  const cobweb = bench(
    <Stack gap={6}>
      <OriginMark of="page" note="the secant drawn from the sweeps of the table, on the toy loop" />
      <Title order={5}>Secant through the last two sweeps and its crossing of the diagonal</Title>
      {cobMaxK >= 1 ? (
        <>
          <Group gap="md" align="flex-end" wrap="wrap" mb={6}>
            <Box>
              <Text size="xs" fw={600} mb={4}>variable</Text>
              <SegmentedControl size="xs" value={String(cobVar)}
                onChange={(v) => setCobVar(v === "1" ? 1 : 0)}
                data={[
                  { value: "0", label: `F [${units.names[0]}]` },
                  { value: "1", label: `T [${units.names[1]}]` },
                ]} />
            </Box>
            <Box style={{ flex: 1, minWidth: 180 }}>
              <Text size="xs" fw={600} mb={4}>sweep {cobShownK}</Text>
              <Slider size="xs" min={1} max={cobMaxK} step={1}
                value={cobShownK} onChange={setCobK}
                marks={cobMaxK <= 12
                  ? Array.from({ length: cobMaxK }, (_, i) => ({
                      value: i + 1, label: String(i + 1) }))
                  : undefined} />
            </Box>
          </Group>
          <Group gap="md" align="flex-start" wrap="wrap">
            <Box>
              <Text size="xs" fw={600} mb={4}>
                loop gain of {cobVar === 0 ? "F" : "T"}
              </Text>
              <SlopeHandle
                a={cobVar === 0 ? map.a : map.b} lo={0} hi={0.98}
                label={cobVar === 0 ? "loop gain on the flow" : "loop gain on the temperature"}
                onGain={(g) => setMap((m) => cobVar === 0
                  ? { ...m, a: g } : { ...m, b: g })} />
            </Box>
            <Box style={{ flex: 1, minWidth: 280 }}>
              <WegsteinCobweb iterates={weg.iterates} varIndex={cobVar}
                units={units} map={map} k={cobShownK} />
            </Box>
          </Group>
          {cobStep && (
            <Text size="sm" mt={6} role="status">
              Sweep {cobShownK}, variable {cobVar === 0 ? "F" : "T"}: secant slope{" "}
              <Text span ff="monospace">{cobStep.s === null ? "undefined" : fmt(cobStep.s, 5)}</Text>,
              coefficient{" "}
              <Text span ff="monospace">q = {fmt(cobStep.q, 5)}</Text>
              {cobStep.why === "clamped" && cobStep.qRaw !== null
                ? <> (the secant gives <Text span ff="monospace">{fmt(cobStep.qRaw, 5)}</Text>; the
                  clamp replaces it, so the crossing and the iterate taken are two marks)</>
                : <> ({cobStep.why})</>}.
            </Text>
          )}
        </>
      ) : (
        <Text size="sm" c="dimmed">
          The run reached its tolerance in one sweep: two visited points are needed for a secant.
        </Text>
      )}
    </Stack>,
  );

  // ---- The table of secants and coefficients (section 5) ----------------------
  const variableTable = bench(
    <Stack gap={6}>
      <OriginMark of="page" note="the same transcription, one row per variable per sweep" />
      <Title order={5}>Secant and coefficient of each variable, sweep by sweep</Title>
      <VariableTable trace={weg} units={units} />
    </Stack>,
  );

  // ---- Examples on the toy -----------------------------------------------------
  const ex1 = bench(
    <Example n={1} title="Passes of direct substitution against the loop gain">
      <OriginMark of="page" note="k = ln(1e-6)/ln(a), and the toy's declared gains" />
      <Text size="sm">
        The error after k passes is a^k e_0, so a reduction by 1e-6 needs k = ln(1e-6)/ln(a) rounded up:{" "}
        <b>{passesFor(0.5)}</b> passes at a = 0.5, <b>{passesFor(0.85)}</b> at a = 0.85 and{" "}
        <b>{passesFor(0.95)}</b> at a = 0.95.  The toy of the figure at its declared gains
        ({TOY_DEFAULTS.a} and {TOY_DEFAULTS.b}, no coupling) {defaultDirect.converged
          ? <>takes {defaultDirect.iterates.length} sweeps of direct substitution to a change of {fmtExp(TOY_OPTS.tol, 0)}</>
          : <>has not converged by direct substitution at the cap of {TOY_OPTS.maxIter} sweeps</>}, the slower
        direction setting the count.
      </Text>
    </Example>);

  const ex2 = (() => {
    const prev = { x: [1], gx: [1.3] };
    const free = wegsteinStep([2], [2.2], prev, -1e9, 1e9)[0]!;
    const eng = wegsteinStep([2], [2.2], prev, -1, 0)[0]!;
    return bench(
      <Example n={2} title="One Wegstein step on a loop of slope 0.9">
        <OriginMark of="page" note="wegsteinStep on the points (1, 1.3) and (2, 2.2) of G(x) = 0.9 x + 0.4" />
        <Text size="sm">
          Two passes of the loop G(x) = 0.9 x + 0.4 gave (x, G) = (1, 1.3) and (2, 2.2).  The secant
          slope is s = (2.2 - 1.3)/(2 - 1) = <b>{fmt(free.s, 2)}</b> and q = s/(s - 1) =
          <b> {fmt(free.qRaw, 2)}</b>, so x_next = q (2) + (1 - q)(2.2) = <b>{fmt(free.next, 2)}</b>: the
          fixed point of the loop, x = 4, which direct substitution would reach only
          asymptotically (it takes 2.2 here).  The engine's clamp [-1, 0] holds q at {fmt(eng.q, 2)}{" "}
          and gives {fmt(eng.next, 2)}, a step twice as long as the direct one.
        </Text>
      </Example>);
  })();

  const ex3 = bench(
    <Example n={3} title="Coefficients in two unit systems">
      <OriginMark of="page" note="two separate runs of the toy: SI and the selected unit system" />
      {invariance ? (
        <Text size="sm">
          At sweep {invariance.k} the largest difference between a coefficient computed in SI and the
          same coefficient computed in the selected units ({units.label}) is{" "}
          <b>{fmtExp(invariance.qGap, 1)}</b>.  The unscaled norm of the change over the same sweep is{" "}
          <b>{fmtExp(invariance.siNorm)}</b> in SI and <b>{fmtExp(invariance.displayNorm)}</b> in the
          selected units: the first number belongs to the method, the second to the unit of the
          bookkeeping.  The second run forms its secants, clamps and updates on the variables in the
          selected units and converts back only for the comparison.
        </Text>
      ) : (
        <Text size="sm" c="dimmed">The run converged before sweep 1; a comparison needs one sweep of history.</Text>
      )}
    </Example>);

  const ex4 = (() => {
    const clamps = [[0, 0], [-1, 0], [-5, 0], [-5, 0.9]] as const;
    const rows = clamps.map(([lo, hi]) => {
      const t = driveWegstein(TOY_DEFAULTS, { ...TOY_OPTS, qMin: lo, qMax: hi });
      return [`[${lo}, ${hi}]`, String(t.iterates.length), t.converged ? "converged" : t.stop === "cap" ? "not converged at the cap" : t.stop];
    });
    return bench(
      <Example n={4} title="Sweeps of the toy loop at four clamps">
        <OriginMark of="page" note="driveWegstein on the toy at its declared gains, four clamps" />
        <Rows head={["clamp [q_min, q_max]", "sweeps", "stop"]} rows={rows} />
        <Text size="sm">
          The clamp [0, 0] is direct substitution.  Widening the lower bound lengthens the allowed
          step to (1 - q_min) times the direct one; on this linear loop the secant is exact once a
          history exists, and it asks for q = {fmt(TOY_DEFAULTS.a / (TOY_DEFAULTS.a - 1), 2)} on the flow, outside every
          clamp of the table, so the bound acts at every accelerated step.
        </Text>
      </Example>);
  })();

  const ex5 = (() => {
    const rows = [0, 0.1, 0.2].map((c) => {
      const m = { ...TOY_DEFAULTS, c };
      const d = driveDirect(m, { ...TOY_OPTS, qMin: 0, qMax: 0 });
      const w = driveWegstein(m, { ...TOY_OPTS, qMin: -1, qMax: 0 });
      const n = driveNewton(m, { ...TOY_OPTS, qMin: -1, qMax: 0 });
      const count = (t: { iterates: readonly unknown[]; converged: boolean }): string =>
        t.converged ? String(t.iterates.length) : `${t.iterates.length} (not converged)`;
      return [String(c), toySpectralRadius(m).toFixed(3), count(d), count(w), count(n)];
    });
    return bench(
      <Example n={5} title="Sweeps against the coupling between the variables">
        <OriginMark of="page" note="the toy at its declared gains and three couplings" />
        <Rows head={["coupling c", "spectral radius", "direct", "Wegstein", "Newton"]} rows={rows} />
        <Text size="sm">
          Newton's count stays at its one-step landing while the coupling grows, because its
          Jacobian contains the coupling; the scalar-secant method loses convergence within the cap of
          {" "}{TOY_OPTS.maxIter} sweeps.
          The cost of that Jacobian in the engine is 2 (N_c + 2) sweeps per tear and step.
        </Text>
      </Example>);
  })();

  const ex6 = (() => {
    const x0: [number, number] = [TOY_F_SEED, TOY_T_SEED];
    const g0 = toyG(map, x0);
    const dF = g0[0] - x0[0], dT = g0[1] - x0[1];
    const norm = normL2(g0, x0);
    return bench(
      <Example n={6} title="Which entry the unscaled norm measures">
        <OriginMark of="page" note="toyG at the first assumption, the controls' gains" />
        <Text size="sm">
          The first sweep of the toy returns a change of {fmtExp(dF, 2)} kmol/s in the flow and{" "}
          {fmt(dT, 2)} K in the temperature.  The unscaled norm is {fmtExp(norm, 3)}, of which the
          temperature entry supplies {fmt(100 * dT * dT / (norm * norm), 4)} % of the sum of squares.
          A tolerance on this norm tests the temperature; the flow, whose change relative to its own
          size is {fmt(100 * Math.abs(dF) / TOY_F_STAR, 1)} % of the fixed-point flow, needs a scaled
          norm.
        </Text>
      </Example>);
  })();

  // ---- The engine ----------------------------------------------------------------
  const engineFigure = bench(
    <Stack gap={10}>
      <OriginMark of="engine" note="four recycle solves in this browser; every iterate is the engine's" />
      <Title order={5}>Tear change per pass of process03_recycle, four solver settings</Title>
      <Text size="xs" c="dimmed">
        Four complete runs of <Text span ff="monospace" size="xs">tutorials/{WEGSTEIN_WITNESS}</Text>:
        direct substitution, and Wegstein with the clamp [-1, 0] (the engine default) and with the
        keys recycleWegsteinQmin and recycleWegsteinQmax appended to system/solverDict for [-5, 0] and
        [-5, 0.9].  Drawn: |Δtear|_2 per pass, the engine's convergence quantity.
      </Text>
      {engineRuns.some((r) => r.busy) && (
        <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">solving the flowsheet…</Text></Group>
      )}
      {engineRuns.map((r, i) => r.err ? (
        <Alert key={i} color="red" title={`The run "${ENGINE_RUNS[i]!.label}" did not finish`}>
          <Text size="sm">{r.err}</Text>
        </Alert>
      ) : null)}
      {engineTraces.length > 0 && <ErrorPlot traces={engineTraces} yLabel="change of the tear per pass, |Δtear|_2" />}
    </Stack>,
  );

  const exPasses = (() => {
    const rows = ENGINE_RUNS.map((spec, i) => {
      const r = engineRuns[i] as typeof r0;
      const c = clampSummary(logOf(r));
      return [spec.label, String(passCount(logOf(r)) ?? "-"),
        c ? `${c.cut} of ${c.updates}` : "-"];
    });
    const counts = engineRuns.map((r) => passCount(logOf(r)));
    const known = counts.every((c) => c !== null);
    const best = known
      ? ENGINE_RUNS[counts.indexOf(Math.min(...(counts as number[])))]!.label : null;
    return bench(
      <Example n={7} title="Passes and clamp cuts of process03_recycle">
        <OriginMark of="engine" note="four solves of process03_recycle; the pass count is the verdict line and the cuts are the engine's closing summary" />
        <Rows head={["solver setting", "passes", "secants cut by the clamp"]} rows={rows} />
        <Text size="sm">
          The pass count is the engine's verdict, "Recycle converged in N … iteration(s)", and the
          third column its closing summary of the secants that the clamp cut, per tear.
          {best !== null && <> The fewest passes among the four settings: <b>{best}</b>.</>}{" "}
          A cut secant is one whose q fell outside [q_min, q_max], so the update taken differs from the
          one the secant asked for; a high share of cuts on a non-linear loop with several coupled
          variables is the expected state of the method, not a malfunction.
        </Text>
      </Example>);
  })();

  const exRatio = bench(
    <Example n={8} title="Decay ratio under direct substitution and the coefficient it implies">
      <OriginMark of="engine" note="the ratio is read from the |Δtear|_2 column of the direct-substitution run; q = a/(a - 1) is this chapter's relation" />
      {rhoDirect === null ? (
        <Text size="sm" c="dimmed">The direct-substitution run has not published enough passes.</Text>
      ) : (
        <Text size="sm">
          The change of the tear decays under direct substitution with the geometric mean ratio{" "}
          <b>{rhoDirect.toFixed(3)}</b> over its last three passes, the loop gain of the slowest
          mode.  Treated as the gain of a one-variable linear loop, the secant would ask for q = a/(a - 1) ={" "}
          <b>{(qEst as number).toFixed(3)}</b> and a step of (1 - q) = {(1 - (qEst as number)).toFixed(3)} times
          the direct one{(qEst as number) < RECYCLE_QMIN_DEFAULT
            ? ", below the lower bound of the clamp [-1, 0], which holds q at -1"
            : ", inside the clamp [-1, 0]"}.  The loop
          holds several coupled variables and a non-linear reactor and flash, so the single
          coefficient is an estimate of the dominant mode and the observed pass counts of Example 7
          differ from the one-step landing of the linear loop.
        </Text>
      )}
    </Example>);

  const exTear = bench(
    <Example n={9} title="The fixed point and the verdict of each setting">
      <OriginMark of="engine" note="the tear stream and the verdict line of each run" />
      <Group gap="xs" wrap="wrap">
        {engineRuns.map((r, i) => {
          const v = verdictOf(logOf(r));
          const tear = tearOf(r);
          return v ? (
            <Box key={i} px="sm" py={4}
              style={{ borderLeft: "3px solid var(--mantine-color-default-border)" }}>
              <Text size="xs" fw={600}>{ENGINE_RUNS[i]!.label}</Text>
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
        The tear flows and temperatures agree to the convergence tolerance: the fixed point belongs to
        the topology and the feeds, and the solver decides the path.  The tolerance applies to the
        unscaled norm of Section 8, so agreement is judged on the temperature first.
      </Text>
    </Example>);

  const blocks: LessonBlock[] = [
    { id: "fixed-point", title: titleOf(1), pieces: [figure, { kind: "step", n: 1 }] },
    section("tear-vector", 2),
    section("direct", 3, ex1),
    section("wegstein", 4, ex2, cobweb),
    section("per-variable", 5, variableTable, ex3),
    section("clamp", 6, ex4),
    section("coupling", 7, ex5),
    section("stopping", 8, ex6),
    section("engine", 9, engineFigure, exPasses, exRatio, exTear),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Wegstein acceleration of a recycle",
    question: WEGSTEIN_OPENING,
    steps: WEGSTEIN_STEPS,
    quiz: WEGSTEIN_QUIZ,
    limits: WEGSTEIN_LIMITS,
    blocks,
  };
  return <LessonDocument tool="wegstein" doc={doc} />;
}
