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
  LeastSquaresTool -- the chapter "Least squares: what a fitted parameter is
  worth" (a handbook chapter, docs/design/c535-handbook-chapter.md), on one real
  fit.

  EVERY ENGINE NUMBER IS THE ENGINE'S.  The chapter runs
  `props/curation/curate02_vle_heldout_ethanol_water` in the browser under
  `choupoProps` and draws what the run publishes: its own `fit_history.csv`
  (the Levenberg-Marquardt trace), its own `parity.csv` (the fitted points
  against the model), and the operation's `diagnostics` and `curation` objects
  (the held-out deviation, the identifiability statistics and the verdict).
  The worked examples do arithmetic ON those numbers, marked as the chapter's
  own; the optimiser is not recomputed (see the head of leastSquaresRun.ts).

  ONE RUN feeds every section: the three knobs (damping, iteration ceiling,
  acceptance band) pose one question and the engine answers it once.  The band
  knob changes the published word and not the residual; it stands in the
  section on the band for that reason.

  ACCESSIBILITY.  Both drawings have a table beside them and neither carries
  information in colour alone; the verdict is a word.

  WHAT WAS VERIFIED WHEN THE PAGE WAS FIRST WRITTEN, AND WHAT WAS NOT.  The
  witness runs to exit 0 under the NATIVE `choupoProps`, sealed (no catalogue
  reachable), and `tests/leastSquaresRun.test.ts` pins that it is bundled, is
  a choupoProps case, ships its evidence under constant/experiments/, and names
  the two CSVs.  Not checked: a browser fetching the .wasm and returning an
  answer.  If that link fails, the chapter says so in words and draws nothing
  in place of the engine.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { Alert, Badge, Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { useNarrowViewport } from "./methodsChrome.js";
import { LS_LIMITS, LS_OPENING, LS_QUIZ, LS_STEPS } from "./leastSquaresLesson.js";
import { KnobSlider, PanelNote, type PanelKnob } from "./knobPanel.js";
import { useMethodRun } from "../../case/methodRun.js";
import { tutorialByName } from "../../cases/tutorials.js";
import { ink } from "../../theme/inks.js";
import {
  COVERAGE_95, LS_BAND_DEFAULT_PCT, LS_FIT_LOG, LS_LAMBDA0_DEFAULT_EXP,
  LS_MAXITER_DEFAULT, LS_OP, LS_PARITY, LS_PROPS_FILE, LS_WITNESS,
  bandInKelvin, dampingMove, declaredOption, evidenceLines, fdStepOf,
  inverseTSpread, lambda0Of, lsOverrides, meanHeldOutT, readDataset,
  readFitHistory, readParity, stdErrorOf, weightedSum, widening,
  type DataRow, type FitHistory, type ParityRow,
} from "./leastSquaresRun.js";
import { heldOutRows } from "./dataSourcesCase.js";
import { OriginMark } from "./origin.js";

const GRID = "var(--mantine-color-default-border)";
const INK = "var(--mantine-color-dimmed)";
const BORDER = "var(--mantine-color-default-border)";

const VW = 460, VH = 300, PAD = 46;

const fmt = (v: number, d = 4): string => (Number.isFinite(v) ? v.toFixed(d) : "—");
/** A condition estimate: a plain number while it is small, a power of ten beyond. */
const condText = (v: number): string => (Math.abs(v) < 1e4 ? v.toPrecision(3) : v.toExponential(2));
const sci = (v: number, d = 3): string => (Number.isFinite(v) ? v.toExponential(d) : "—");

// ---- Knobs ------------------------------------------------------------------

const LAMBDA: PanelKnob = {
  id: "lambda0", label: "starting damping, as a power of ten",
  min: -6, max: 4, step: 1,
  why: "The case declares lambda0; the control writes 10 to this power into it.  A small value is "
    + "nearly the Gauss-Newton step and, on this problem from this start, converges in few "
    + "iterations; a large one is a short step down the gradient and takes many.  When the "
    + "iteration ceiling is reached, the engine reports the parameters it holds.",
};
const MAXITER: PanelKnob = {
  id: "maxIter", label: "iteration ceiling", min: 5, max: 120, step: 5,
  why: "The number of Levenberg-Marquardt iterations the operation may spend.  Reaching it is "
    + "reported as max iters reached, with the parameters held at that point.",
};
const BAND: PanelKnob = {
  id: "maxAAD", label: "acceptance band on the held-out deviation",
  min: 0.02, max: 0.5, step: 0.01, unit: "percent",
  why: "The criterion the case declares before the fit, with the reason it was set where it was.  "
    + "A change here alters the published verdict and leaves the residual as it was; a band set "
    + "after a residual has been seen is not a band.",
};

// ---- Plots -------------------------------------------------------------------

/** chi2 and lambda against iteration, each on a logarithmic scale of its own
 *  decades, drawn in one frame; the table of the example carries the numbers. */
function TracePlot({ hist }: { hist: FitHistory }): JSX.Element {
  const CHI = ink("info"), LAM = ink("warning");
  const rows = hist.rows;
  const nMax = rows[rows.length - 1]!.iter;
  const logs = (pick: (r: typeof rows[number]) => number): number[] =>
    rows.map((r) => Math.log10(Math.max(pick(r), 1e-30)));
  const lc = logs((r) => r.chi2);
  const ll = logs((r) => r.lambda);
  const lo = Math.min(...lc, ...ll);
  const hi = Math.max(...lc, ...ll);
  const span = hi - lo < 1e-9 ? 1 : hi - lo;
  const X = (i: number): number => PAD + (VW - 2 * PAD) * (nMax === 0 ? 0 : i / nMax);
  const Y = (v: number): number => VH - PAD - (VH - 2 * PAD) * ((v - lo) / span);
  const path = (vals: number[]): string =>
    vals.map((v, k) => `${k === 0 ? "M" : "L"}${X(rows[k]!.iter)},${Y(v)}`).join(" ");
  const decades: number[] = [];
  for (let d = Math.ceil(lo); d <= Math.floor(hi); ++d) decades.push(d);

  return (
    <Box style={{ width: "100%", overflowX: "auto" }}>
      <svg viewBox={`0 0 ${VW} ${VH}`} width="100%" style={{ maxWidth: VW, display: "block" }}
        role="img"
        aria-label="Levenberg-Marquardt trace: the sum of squares and the damping against iteration number, both on a logarithmic scale">
        {decades.map((d) => (
          <g key={d}>
            <line x1={PAD} x2={VW - PAD} y1={Y(d)} y2={Y(d)} stroke={GRID} strokeWidth={0.5} />
            <text x={PAD - 6} y={Y(d) + 3} fontSize={9} fill={INK} textAnchor="end">1e{d}</text>
          </g>
        ))}
        <line x1={PAD} x2={VW - PAD} y1={VH - PAD} y2={VH - PAD} stroke={GRID} />
        <text x={VW / 2} y={VH - 10} fontSize={10} fill={INK} textAnchor="middle">
          iteration (0 = the declared starting guess)
        </text>
        <path d={path(lc)} fill="none" stroke={CHI} strokeWidth={2} />
        <path d={path(ll)} fill="none" stroke={LAM} strokeWidth={2} strokeDasharray="5 3" />
        <text x={PAD + 4} y={16} fontSize={10} fill={CHI}>chi2 (solid)</text>
        <text x={PAD + 4} y={30} fontSize={10} fill={LAM}>lambda (dashed)</text>
      </svg>
    </Box>
  );
}

/** Bubble temperature against composition for the FITTED points: measured as
 *  open circles, the model's value as crosses. */
function ParityPlot({ rows }: { rows: readonly ParityRow[] }): JSX.Element {
  const MEAS = ink("experimental"), MODEL = ink("model");
  const ts = rows.flatMap((r) => [r.T_exp, r.T_model]).filter(Number.isFinite);
  const tLo = Math.min(...ts) - 0.6, tHi = Math.max(...ts) + 0.6;
  const X = (x: number): number => PAD + (VW - 2 * PAD) * x;
  const Y = (t: number): number =>
    VH - PAD - (VH - 2 * PAD) * ((t - tLo) / Math.max(tHi - tLo, 1e-9));
  return (
    <Box style={{ width: "100%", overflowX: "auto" }}>
      <svg viewBox={`0 0 ${VW} ${VH}`} width="100%" style={{ maxWidth: VW, display: "block" }}
        role="img"
        aria-label="Bubble temperature against ethanol mole fraction for the ten fitted points: the measurement and the model's value">
        <line x1={PAD} x2={VW - PAD} y1={VH - PAD} y2={VH - PAD} stroke={GRID} />
        <line x1={PAD} x2={PAD} y1={PAD} y2={VH - PAD} stroke={GRID} />
        {[0, 0.2, 0.4, 0.6, 0.8, 1].map((x) => (
          <text key={x} x={X(x)} y={VH - PAD + 14} fontSize={9} fill={INK} textAnchor="middle">{x.toFixed(1)}</text>
        ))}
        <text x={VW / 2} y={VH - 10} fontSize={10} fill={INK} textAnchor="middle">
          x1, mole fraction of ethanol in the liquid
        </text>
        <text x={12} y={VH / 2} fontSize={10} fill={INK} transform={`rotate(-90 12 ${VH / 2})`}
          textAnchor="middle">bubble temperature / K</text>
        {rows.map((r, k) => (
          <circle key={`m${k}`} cx={X(r.x1)} cy={Y(r.T_exp)} r={4} fill="none" stroke={MEAS} strokeWidth={1.6} />
        ))}
        {rows.filter((r) => Number.isFinite(r.T_model)).map((r, k) => (
          <g key={`p${k}`} stroke={MODEL} strokeWidth={1.6}>
            <line x1={X(r.x1) - 4} x2={X(r.x1) + 4} y1={Y(r.T_model) - 4} y2={Y(r.T_model) + 4} />
            <line x1={X(r.x1) - 4} x2={X(r.x1) + 4} y1={Y(r.T_model) + 4} y2={Y(r.T_model) - 4} />
          </g>
        ))}
        <text x={PAD + 4} y={16} fontSize={10} fill={MEAS}>measured (circles)</text>
        <text x={PAD + 4} y={30} fontSize={10} fill={MODEL}>fitted model (crosses)</text>
      </svg>
    </Box>
  );
}

// ---- Small cards --------------------------------------------------------------

const CARD = { border: `1px solid ${BORDER}`, borderRadius: 6 } as const;

/** A worked example: headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

function Tbl({ children, miw = 520 }: { children: React.ReactNode; miw?: number }): JSX.Element {
  return (
    <Box style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder fz="xs" miw={miw}>{children}</Table>
    </Box>
  );
}

const PENDING = "The example is evaluated when the run of the case has finished.";

const lastOf = (p: string): string => p.split(".").slice(-1)[0] ?? p;

// ---- The chapter ---------------------------------------------------------------

export function LeastSquaresTool(): JSX.Element {
  const narrow = useNarrowViewport();
  const rail = narrow ? "1fr" : "minmax(190px, 240px) 1fr";

  const [bandPct, setBandPct] = useState(LS_BAND_DEFAULT_PCT);
  const [lamExp, setLamExp] = useState(LS_LAMBDA0_DEFAULT_EXP);
  const [maxIter, setMaxIter] = useState(LS_MAXITER_DEFAULT);

  const overrides = lsOverrides(bandPct, lamExp, maxIter);
  const run = useMethodRun(LS_WITNESS, overrides,
    JSON.stringify([bandPct, lamExp, maxIter]), "choupoProps");

  const op = run.result?.operationResults?.find((o) => o.name === LS_OP);
  const diag = op?.diagnostics;
  const cur = op?.curation;

  const hist = useMemo(() => {
    const csv = run.result?.csvFiles?.[LS_FIT_LOG];
    return csv ? readFitHistory(csv) : null;
  }, [run.result]);
  const parity = useMemo(() => {
    const csv = run.result?.csvFiles?.[LS_PARITY];
    return csv ? readParity(csv) : null;
  }, [run.result]);
  const evidence = evidenceLines(run.log);

  //  The case's own files: the dataset (stated uncertainties, temperatures)
  //  and the options the dict declares.
  const caseFiles = useMemo(() => {
    const raw = tutorialByName(LS_WITNESS)?.files.rawFiles ?? {};
    const dsPath = Object.keys(raw).find((p) => p.startsWith("constant/experiments/"));
    return {
      dataset: dsPath ? readDataset(raw[dsPath]!) : null,
      fdStep: declaredOption(raw[LS_PROPS_FILE] ?? "", "fdStep"),
      held: heldOutRows(raw[LS_PROPS_FILE] ?? ""),
    };
  }, []);
  const dataset: readonly DataRow[] | null = caseFiles.dataset;

  const paramRows = useMemo(() => {
    if (!diag || !hist?.ok) return [];
    const out: { path: string; value: number; ci: number; atBound: boolean }[] = [];
    hist.read.paramPaths.forEach((path, j) => {
      const v = diag[`fit.${j}.value`];
      if (v === undefined) return;
      out.push({ path, value: v, ci: diag[`fit.${j}.ci95`] ?? NaN, atBound: (diag[`fit.${j}.at_bound`] ?? 0) > 0.5 });
    });
    return out;
  }, [diag, hist]);

  const corrPairs = useMemo(() => {
    if (!diag || !hist?.ok) return [];
    const n = hist.read.paramPaths.length;
    const out: { a: number; b: number; rho: number }[] = [];
    for (let i = 0; i < n; ++i)
      for (let j = i + 1; j < n; ++j) {
        const v = diag[`corr.${i}.${j}`];
        if (v !== undefined) out.push({ a: i, b: j, rho: v });
      }
    return out;
  }, [diag, hist]);

  const busyNote = run.busy
    ? (<Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">fitting…</Text></Group>)
    : null;
  const runFailed = run.err
    ? (<Alert color="red" title="The run did not finish"><Text size="sm">{run.err}</Text></Alert>)
    : null;

  const fitted: readonly ParityRow[] = parity?.ok ? parity.read : [];
  const uOf = (x1: number): number | null =>
    dataset?.find((d) => Math.abs(d.x1 - x1) < 1e-9)?.U ?? null;
  const dof = diag?.["dof"] ?? NaN;
  const t95 = diag?.["t_crit95"] ?? NaN;
  const nData = diag?.["n_data"] ?? NaN;
  const nParams = diag?.["n_params"] ?? NaN;

  // ---- the figure of the chapter: the search ---------------------------------
  const searchFigure = (
    <Box data-search="" style={{ display: "grid", gap: 16, gridTemplateColumns: rail }}>
      <Stack gap={8}>
        <OriginMark of="assumption" note="the search settings chosen with the controls" />
        <KnobSlider knob={LAMBDA} value={lamExp} showWhy onChange={setLamExp} />
        <KnobSlider knob={MAXITER} value={maxIter} showWhy onChange={setMaxIter} />
        {busyNote}
        <PanelNote>
          The damping control writes <Text span ff="monospace" size="xs">lambda0 {lambda0Of(lamExp).toExponential(0)}</Text>{" "}
          into the case's <Text span ff="monospace" size="xs">system/propsDict</Text>, and the ceiling writes{" "}
          <Text span ff="monospace" size="xs">maxIter</Text>; both are declared options of the operation.
        </PanelNote>
      </Stack>
      <Stack gap={10}>
        <OriginMark of="engine" note="the fit history the engine wrote when it ran the case in this browser" />
        {runFailed}
        {hist?.ok ? (
          <>
            <TracePlot hist={hist.read} />
            <Group gap="xs" wrap="wrap">
              <Badge variant="light" color={(diag?.["converged"] ?? 0) > 0.5 ? "teal" : "orange"}>
                {(diag?.["converged"] ?? 0) > 0.5 ? "converged" : "max iters reached"}
              </Badge>
              <Badge variant="outline">{diag?.["iter"] ?? "—"} iterations</Badge>
              <Badge variant="outline">chi2 {sci(diag?.["chi2"] ?? NaN)} K²</Badge>
              <Badge variant="outline">rms {fmt(diag?.["rms"] ?? NaN, 4)} K</Badge>
              <Badge variant="outline">reduced chi2 {sci(diag?.["chi2_reduced"] ?? NaN)}</Badge>
            </Group>
            <Text size="xs" c="dimmed">
              Case <Text span ff="monospace" size="xs">tutorials/{LS_WITNESS}</Text>: ten fitted bubble
              temperatures, two NRTL coefficients, four held-out points.  Solid: the sum of squares;
              dashed: the damping, which is multiplied by 0.7 after an accepted step and by 2.5 after a rejected one.
            </Text>
          </>
        ) : !run.busy && !run.err ? (
          <Text size="sm" c="dimmed">
            The run published no fit history, and no trace is drawn.{hist && !hist.ok ? ` ${hist.why}.` : ""}
          </Text>
        ) : null}
      </Stack>
    </Box>
  );

  // ---- Example 1: the sum of squares ------------------------------------------
  const sumOfSquares = fitted.reduce((a, r) => a + r.residual * r.residual, 0);
  const exampleSum = (
    <Example n={1} title="Sum of squares of the fitted points">
      {fitted.length === 0 ? <Text size="sm" c="dimmed">{PENDING}</Text> : (
        <>
          <OriginMark of={["engine", "reference"]}
            note="the model's temperatures and residuals are the engine's parity table; the measured temperatures are the dataset the case cites" />
          <ParityPlot rows={fitted} />
          <Tbl>
            <Table.Thead><Table.Tr>
              <Table.Th>x1</Table.Th><Table.Th>measured / K</Table.Th><Table.Th>model / K</Table.Th><Table.Th>residual / K</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {fitted.map((r) => (
                <Table.Tr key={r.x1}>
                  <Table.Td ff="monospace">{fmt(r.x1, 3)}</Table.Td>
                  <Table.Td ff="monospace">{fmt(r.T_exp, 2)}</Table.Td>
                  <Table.Td ff="monospace">{fmt(r.T_model, 3)}</Table.Td>
                  <Table.Td ff="monospace">{fmt(r.residual, 4)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Tbl>
          <Group gap={8} wrap="wrap" align="center">
            <Text size="sm">
              Sum of the squared residuals of the table: {sci(sumOfSquares, 4)} K²; the engine's chi2:{" "}
              {sci(diag?.["chi2"] ?? NaN, 4)} K².
            </Text>
            <OriginMark of="page" arithmetic="chi2 = sum of r_i squared over the ten rows of the parity table" />
          </Group>
          <Text size="sm">
            The four compositions of the dataset absent from the table are the withheld points; their
            deviation is the subject of the section on the held-out deviation.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 2: the residuals in units of the stated uncertainty -----------
  const withU = fitted.map((r) => ({ r, U: uOf(r.x1) })).filter((q) => q.U !== null);
  const wSum = withU.length === fitted.length && fitted.length > 0
    ? weightedSum(fitted.map((r) => r.residual), withU.map((q) => q.U as number)) : NaN;
  const exampleWeights = (
    <Example n={2} title="Residuals in units of the stated uncertainty">
      {!Number.isFinite(wSum) ? <Text size="sm" c="dimmed">{PENDING}</Text> : (
        <>
          <OriginMark of={["engine", "reference"]}
            note="the residuals are the engine's; the uncertainties are those stated in the dataset the case cites (expanded, 95 % level)" />
          <Tbl miw={420}>
            <Table.Thead><Table.Tr>
              <Table.Th>x1</Table.Th><Table.Th>residual / K</Table.Th><Table.Th>stated U / K</Table.Th><Table.Th>residual / U</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {withU.map(({ r, U }) => (
                <Table.Tr key={r.x1}>
                  <Table.Td ff="monospace">{fmt(r.x1, 3)}</Table.Td>
                  <Table.Td ff="monospace">{fmt(r.residual, 4)}</Table.Td>
                  <Table.Td ff="monospace">{fmt(U as number, 2)}</Table.Td>
                  <Table.Td ff="monospace">{fmt(r.residual / (U as number), 3)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Tbl>
          <Group gap={8} wrap="wrap" align="center">
            <Text size="sm">
              With sigma = U/{COVERAGE_95}, the weighted sum is {fmt(wSum, 3)} against ν = {fmt(dof, 0)} degrees of freedom,
              a ratio of {fmt(wSum / dof, 3)}.  A ratio near 1 indicates residuals of the size the stated
              uncertainties imply; a ratio below 1, residuals smaller than stated.  The case declares equal weights, so
              the fit has used none of these uncertainties.
            </Text>
            <OriginMark of="page" arithmetic="sum of (1.96 r_i / U_i) squared over the ten fitted rows; nu = N - m from the engine" />
          </Group>
        </>
      )}
    </Example>
  );

  // ---- Example 3: the damping history -------------------------------------------
  const exampleTrace = (
    <Example n={3} title="Damping history of the run">
      {!hist?.ok ? <Text size="sm" c="dimmed">{PENDING}</Text> : (
        <>
          <OriginMark of="engine" note="the fit history the engine wrote: one row per iteration" />
          <Tbl miw={560}>
            <Table.Thead><Table.Tr>
              <Table.Th>iteration</Table.Th><Table.Th>chi2 / K²</Table.Th><Table.Th>lambda</Table.Th><Table.Th>the damping moved</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {hist.read.rows.map((r, k) => {
                const prev = hist.read.rows[k - 1];
                return (
                  <Table.Tr key={r.iter}>
                    <Table.Td ff="monospace">{r.iter}</Table.Td>
                    <Table.Td ff="monospace">{sci(r.chi2, 5)}</Table.Td>
                    <Table.Td ff="monospace">{sci(r.lambda, 2)}</Table.Td>
                    <Table.Td>{prev ? dampingMove(prev.lambda, r.lambda) : "the declared starting guess"}</Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Tbl>
          <Text size="sm">
            The sum of squares of an accepted row is below that of the row above; after a rejected row it is
            unchanged, since the coefficients are those of the row above and only the damping moved.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 4: the finite-difference steps -----------------------------------
  const exampleFd = (
    <Example n={4} title="Finite-difference steps at the estimate">
      {paramRows.length === 0 || caseFiles.fdStep === null ? <Text size="sm" c="dimmed">{PENDING}</Text> : (
        <>
          <OriginMark of={["engine", "page"]}
            note="the values are the engine's; the step is h = fdStep max(|p|, 1) with the fdStep the case declares"
            arithmetic="h = fdStep × max(|p|, 1)" />
          <Tbl miw={420}>
            <Table.Thead><Table.Tr>
              <Table.Th>parameter</Table.Th><Table.Th>value / K</Table.Th><Table.Th>h / K</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {paramRows.map((p) => (
                <Table.Tr key={p.path}>
                  <Table.Td ff="monospace">{lastOf(p.path)}</Table.Td>
                  <Table.Td ff="monospace">{fmt(p.value, 3)}</Table.Td>
                  <Table.Td ff="monospace">{sci(fdStepOf(p.value, caseFiles.fdStep as number), 3)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Tbl>
          <Text size="sm">
            fdStep = {sci(caseFiles.fdStep, 0)}, declared by the case.  One iteration evaluates{" "}
            {fmt(nParams + 1, 0)} sweeps of the residuals: one per parameter for the Jacobian and one for the trial step.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 5: degrees of freedom ----------------------------------------------
  const chi2 = diag?.["chi2"] ?? NaN;
  const exampleDof = (
    <Example n={5} title="Degrees of freedom and the reduced sum">
      {!Number.isFinite(chi2) ? <Text size="sm" c="dimmed">{PENDING}</Text> : (
        <>
          <OriginMark of={["engine", "page"]} note="the counts and the sums are the engine's; the quotients are formed from them"
            arithmetic="nu = N − m; s² = chi2 / nu; rms = sqrt(chi2 / N)" />
          <Text size="sm">
            N = {fmt(nData, 0)} fitted points, m = {fmt(nParams, 0)} parameters, ν = {fmt(nData - nParams, 0)}
            {" "}(engine: {fmt(dof, 0)}).  chi2 = {sci(chi2, 4)} K², whence s² = {sci(chi2 / (nData - nParams), 4)} K²
            (engine: chi2_reduced {sci(diag?.["chi2_reduced"] ?? NaN, 4)} K²) and rms ={" "}
            {fmt(Math.sqrt(chi2 / nData), 4)} K (engine: {fmt(diag?.["rms"] ?? NaN, 4)} K).
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 6: the interval of each parameter -----------------------------------
  const exampleInterval = (
    <Example n={6} title="Interval of each parameter">
      {paramRows.length === 0 ? <Text size="sm" c="dimmed">{PENDING}</Text> : (
        <>
          <OriginMark of={["engine", "page"]}
            note="the values, the intervals and the correlations are the engine's; the standard error is the published half-width divided by t95"
            arithmetic="standard error = ci95 / t95; widening = t95 / 1.96 − 1" />
          <Tbl miw={560}>
            <Table.Thead><Table.Tr>
              <Table.Th>parameter</Table.Th><Table.Th>value / K</Table.Th><Table.Th>95 % half-width / K</Table.Th>
              <Table.Th>standard error / K</Table.Th><Table.Th>|value| / half-width</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {paramRows.map((p) => (
                <Table.Tr key={p.path}>
                  <Table.Td ff="monospace">{lastOf(p.path)}</Table.Td>
                  <Table.Td ff="monospace">{fmt(p.value, 4)}</Table.Td>
                  <Table.Td ff="monospace">± {fmt(p.ci, 4)}</Table.Td>
                  <Table.Td ff="monospace">{fmt(stdErrorOf(p.ci, t95), 4)}</Table.Td>
                  <Table.Td ff="monospace">
                    {Number.isFinite(p.ci) ? fmt(Math.abs(p.value) / p.ci, 2) : "—"}{p.atBound ? " (at a bound)" : ""}
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Tbl>
          <Text size="sm">
            t95({fmt(dof, 0)}) = {fmt(t95, 3)}, against {COVERAGE_95.toFixed(2)} for the normal distribution: the
            interval is {fmt(100 * widening(t95), 1)} % wider.  A ratio of the value to its half-width below 1 means that the
            interval contains zero.
          </Text>
          {corrPairs.length > 0 && (
            <Text size="sm" component="div">
              Correlation of the parameters (engine):{" "}
              {corrPairs.map((c) => (
                <Text key={`${c.a}.${c.b}`} span ff="monospace" size="xs">
                  {hist?.ok ? lastOf(hist.read.paramPaths[c.a] ?? "") : c.a} / {hist?.ok ? lastOf(hist.read.paramPaths[c.b] ?? "") : c.b}{" "}
                  {fmt(c.rho, 6)}{"  "}
                </Text>
              ))}
            </Text>
          )}
        </>
      )}
    </Example>
  );

  // ---- Example 7: identifiability ---------------------------------------------------
  const spread = dataset ? inverseTSpread(dataset.map((d) => d.T)) : NaN;
  const exampleIdent = (
    <Example n={7} title="Identifiability of the case">
      {!diag ? <Text size="sm" c="dimmed">{PENDING}</Text> : (
        <>
          <OriginMark of={["engine", "reference"]}
            note="the condition estimate, the correlation and the verdict on them are the engine's; the temperatures are the dataset's" />
          <Group gap="xs" wrap="wrap">
            <Badge variant="filled" color={(diag["identifiable"] ?? 0) > 0.5 ? "teal" : "orange"}>
              {(diag["identifiable"] ?? 0) > 0.5 ? "parameters separately determined" : "parameters not separately determined"}
            </Badge>
            <Badge variant="outline">{fmt(nData, 0)} points, {fmt(nParams, 0)} parameters, {fmt(dof, 0)} degrees of freedom</Badge>
            <Badge variant="outline">condition estimate {condText(diag["cond_JtJ"] ?? NaN)}</Badge>
            <Badge variant="outline">max |correlation| {fmt(diag["max_abs_corr"] ?? NaN, 6)}</Badge>
          </Group>
          <Text size="sm" component="div">
            The engine's limits are a condition estimate of 1e8 and a correlation of modulus 0.999.{" "}
            {Number.isFinite(spread) && (
              <>
                The temperatures of the dataset spread over {fmt(100 * spread, 1)} % of their mean, which is the relative
                variation of 1/T that separates the columns of the Jacobian for a and b if both were fitted.{" "}
                <OriginMark of="page" arithmetic="(Tmax − Tmin) / Tmean over the dataset's rows" />
              </>
            )}
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 8: the held-out deviation and the band -----------------------------
  const aadPct = diag?.["aad_heldout_pct"] ?? NaN;
  const aadK = diag?.["aad_heldout_K"] ?? NaN;
  const meanT = dataset && caseFiles.held ? meanHeldOutT(dataset, caseFiles.held) : NaN;
  const exampleBand = (
    <Example n={8} title="Held-out deviation against the band">
      <Box style={{ display: "grid", gap: 16, gridTemplateColumns: rail }}>
        <Stack gap={8}>
          <OriginMark of="assumption" note="the band chosen with the control" />
          <KnobSlider knob={BAND} value={bandPct} showWhy onChange={setBandPct} />
          {busyNote}
          <PanelNote>
            The control writes <Text span ff="monospace" size="xs">acceptance.maxAAD</Text> into the case's{" "}
            <Text span ff="monospace" size="xs">system/propsDict</Text>, in per cent, and nothing else.
          </PanelNote>
        </Stack>
        <Stack gap={8}>
          {!Number.isFinite(aadPct) ? <Text size="sm" c="dimmed">{PENDING}</Text> : (
            <>
              <OriginMark of={["engine", "reference", "page"]}
                note="the deviation, the band and the verdict are the engine's; the held-out temperatures are the dataset's"
                arithmetic="mean T over the held-out rows of the dataset; band in K = band / 100 × mean T" />
              <Group gap="xs" wrap="wrap">
                <Badge variant="outline">{diag?.["n_heldout"] ?? "—"} held-out points</Badge>
                <Badge variant="outline">AAD {fmt(aadPct, 4)} % ({fmt(aadK, 4)} K)</Badge>
                <Badge variant="outline">band {cur?.["acceptanceMaxAADPct"] ?? "—"} %</Badge>
              </Group>
              <Text size="sm">
                Mean measured temperature of the held-out set: {fmt(meanT, 2)} K.  The band corresponds to{" "}
                {fmt(bandInKelvin(bandPct, meanT), 3)} K there, and the ratio of the band to the deviation is{" "}
                {fmt(bandPct / aadPct, 2)}.
              </Text>
            </>
          )}
        </Stack>
      </Box>
    </Example>
  );

  // ---- the verdict ------------------------------------------------------------------
  const verdictNode = (
    <Stack gap={8} data-verdict="">
      {cur ? (
        <>
          <OriginMark of="engine" note="the curation object of the run in this browser" />
          <Group gap="xs" wrap="wrap">
            <Badge variant="filled"
              color={cur["verdict"] === "validated" ? "teal" : cur["verdict"] === "notValidated" ? "red" : "gray"}>
              verdict: {cur["verdict"] ?? "—"}
            </Badge>
            <Badge variant="outline">AAD {fmt(aadPct, 4)} %</Badge>
            <Badge variant="outline">band {cur["acceptanceMaxAADPct"] ?? "—"} %</Badge>
          </Group>
          {cur["acceptanceOrigin"] && (
            <Box px="sm" py={6} style={{ borderLeft: `3px solid ${GRID}` }}>
              <Text size="xs" c="dimmed" fw={700} mb={4}>Origin of the band, as the case declares it</Text>
              <Text size="sm">{cur["acceptanceOrigin"]}</Text>
            </Box>
          )}
          {cur["partitionFingerprint"] && (
            <Text size="xs" c="dimmed">
              Fingerprint of the partition declaration:{" "}
              <Text span ff="monospace" size="xs">{cur["partitionFingerprint"]}</Text>.
            </Text>
          )}
        </>
      ) : !run.busy && !run.err ? (
        <Text size="sm" c="dimmed">The run published no curation object, and no verdict is drawn.</Text>
      ) : null}
      {evidence.length > 0 && (
        <Box component="details" px="sm" py={6} style={{ borderLeft: `3px solid ${GRID}` }}>
          <Box component="summary" style={{ cursor: "pointer", fontSize: "var(--mantine-font-size-sm)" }}>
            Evidence lines of the run
          </Box>
          {evidence.map((l, i) => (
            <Text key={i} size="xs" ff="monospace" mt={4} style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{l}</Text>
          ))}
        </Box>
      )}
    </Stack>
  );

  // ---- the chapter: one section per quantity or method, titled by it -----------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: LS_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "sum-of-squares", title: LS_STEPS[0]!.title,
      pieces: [bench(searchFigure), { kind: "step", n: 1 }, bench(exampleSum)] },
    section("weighting", 2, bench(exampleWeights)),
    section("normal-equations", 3),
    section("damping", 4),
    section("damping-update", 5, bench(exampleTrace)),
    section("jacobian", 6, bench(exampleFd)),
    section("in-sample", 7, bench(exampleDof)),
    section("interval", 8, bench(exampleInterval)),
    section("identifiability", 9, bench(exampleIdent)),
    section("held-out", 10, bench(exampleBand)),
    section("verdict", 11, bench(verdictNode)),
    section("record", 12),
  ];

  const pNames = paramRows.map((p) => `${lastOf(p.path)} = ${fmt(p.value, 1)} K`).join(", ");
  const doc: LessonDoc = {
    form: "handbook",
    title: "Least squares: what a fitted parameter is worth",
    question: LS_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Case run: {pNames || "…"}; rms {fmt(diag?.["rms"] ?? NaN, 4)} K over {fmt(nData, 0)} points; held-out AAD{" "}
          {fmt(aadPct, 4)} % against a band of {cur?.["acceptanceMaxAADPct"] ?? "…"} %: {cur?.["verdict"] ?? "…"}.
        </Text>
        <OriginMark of="engine" note="the engine's run of the case in this browser" />
      </Group>
    ),
    steps: LS_STEPS, quiz: LS_QUIZ, limits: LS_LIMITS,
    blocks,
  };
  return <LessonDocument tool="least-squares" doc={doc} />;
}

export default LeastSquaresTool;
