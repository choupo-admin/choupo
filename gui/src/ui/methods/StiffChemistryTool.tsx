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
  StiffChemistryTool -- "Why is chemistry stiff, and how do solvers go fast?",
  a handbook chapter (C535) on the stiff ODE integrators of src/solver/ODE/.

  LIVE: Example 1 runs the bundled ignition01_h2o2 case in the browser under
  the integrator the control names (a word override of `integrator` in
  system/flowsheetDict) and reads the counters from the engine's verbosity-3
  log.  The explicit and semi-implicit integrators stop with the engine's own
  message, which the example shows.  The Jacobian audit of Example 3 reads the
  same run.  RECORDED: the tables of the 52-species mechanism, because the
  work counters of CHOUPO_ODE_STATS need an environment variable a browser run
  cannot set; each carries its case and record.  PAGE: the amplification
  factors, the dense factorisation cost and the ratios, marked where drawn.
  Every text is in stiffChemistryLesson.ts; this file draws.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";

import { Alert, Anchor, Box, Code, SegmentedControl, Slider, Stack, Table, Text, Title } from "@mantine/core";

import { tauOfLog } from "../../case/methaneAssembly.js";
import { useMethodRun, type MethodRunState } from "../../case/methodRun.js";
import { ink } from "../../theme/inks.js";
import { XYPlot, fmt } from "./AdsorptionIsothermsTool.js";
import {
  CALC_WINDOW, COST_ROWS, COUNT_ROWS, DENSE_OUTPUT_LANDED, DENSE_ROWS, IGNITION_DELTA_T, IGNITION_ROWS, IGNITION_VESSEL,
  IGNITION_WITNESS, INTEGRATORS, JACOBIAN_ROWS, JOURNEY_ROWS, NOX03_ROWS, NOX03_SPARSE_MULTIPLY_ADDS, RECORDED, SC_LIMITS,
  SC_OPENING, SC_QUIZ, SC_STEPS, SC_STEP_IDS, SPARSE_ROWS, SPLIT_ROWS, TIMING_ROWS, VESSEL_ACCURACY_NOTE, VESSEL_ROWS,
  calc, denseLuMultiplyAdds, hermiteDefect, integratorOverrides, readIntegration, rk4StabilityLimit, rk4StableStep,
  rk4StepsPerInterval, stepCountRatio, type IntegratorName,
} from "./stiffChemistryLesson.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark, type EngineRun } from "./origin.js";
import { setActiveMethodTool } from "./registry.js";

const BORDER = "1px solid var(--mantine-color-default-border)";

function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={{ border: BORDER, borderRadius: 4 }}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap="xs" mt={4}>{children}</Stack>
    </Box>
  );
}

function Grid({ head, rows, id }: { head: readonly string[]; rows: readonly (readonly string[])[]; id: string }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ overflowX: "auto" }} data-sc-table={id}>
      <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={4}>
        <Table.Thead>
          <Table.Tr>{head.map((h) => <Table.Th key={h}>{h}</Table.Th>)}</Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map((r, i) => (
            <Table.Tr key={i}>{r.map((c, j) => <Table.Td key={j}>{c}</Table.Td>)}</Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Box>
  );
}

const sci = (x: number): string => (x === 0 ? "0" : x.toExponential(2));
const int = (x: number): string => Math.round(x).toLocaleString("en-US").replace(/,/g, " ");
const recorded = (r: { case: string; commit: string }): EngineRun => ({ mode: "recorded", case: r.case, commit: r.commit });

// ---- Example 1: the live ignition run ----------------------------------------

function useIgnition(name: IntegratorName): MethodRunState {
  return useMethodRun(IGNITION_WITNESS, integratorOverrides(name), name, "choupoBatch");
}

function IgnitionCard({ name, setName, run }: { name: IntegratorName; setName: (n: IntegratorName) => void; run: MethodRunState }): JSX.Element {
  const { result, err, busy, log } = run;
  const counters = useMemo(() => (log ? readIntegration(log) : null), [log]);
  const traj = result?.trajectory;
  const T = traj?.vars[`${IGNITION_VESSEL}.T`];
  const line = useMemo(
    () => (traj && T && T.length === traj.t.length ? traj.t.map((t, i): [number, number] => [t * 1e6, T[i] as number]) : []),
    [traj, T]);
  const tau = result ? tauOfLog(result.log) : null;
  const live: EngineRun = { mode: "live", case: IGNITION_WITNESS, responds: ["integrator"], busy, runKey: name };
  const lam = counters?.lambdaMax ?? null;
  const rows: string[][] = [];
  if (result && T && T.length > 0) {
    rows.push(["outcome", "finishes"]);
    rows.push(["final temperature", `${fmt(T[T.length - 1] as number, 4)} K`]);
    rows.push(["ignition delay (maximum dT/dt on the write grid)", tau !== null ? `${fmt(tau * 1e6, 3)} µs` : "no ignition in the window"]);
  }
  if (counters && counters.intervals > 0) {
    rows.push([`accepted and rejected steps, summed over ${counters.intervals} intervals`, `${int(counters.accepted)} and ${int(counters.rejected)}`]);
    if (counters.jacobians !== null)
      rows.push(["Jacobians, factorizations, right-hand sides (seulex)",
        `${int(counters.jacobians)}, ${int(counters.factorisations ?? 0)}, ${int(counters.rhs ?? 0)}`]);
    if (lam !== null) {
      rows.push(["largest |λ| of the run (Gershgorin bound)", `${sci(lam)} 1/s`]);
      rows.push(["step at which RK4 is certain to be stable, 2.785 over that bound", `${sci(rk4StableStep(lam))} s`]);
      rows.push([`RK4 steps for one interval of ${sci(IGNITION_DELTA_T)} s at that step`, int(rk4StepsPerInterval(lam, IGNITION_DELTA_T))]);
    }
  }
  const tail = (log ?? "").split("\n").map((l) => l.trim()).filter(Boolean).slice(-5).join("\n");
  return (
    <Stack gap={8} data-sc-live="">
      <OriginMark of={["engine", "assumption"]} run={live} set={["integrator"]}
        note={`ignition01_h2o2: a stoichiometric H2/O2 charge in N2 at 1100 K in a closed rigid vessel, O Conaire 2004 mechanism, interval ${sci(IGNITION_DELTA_T)} s; the integrator is the control, the counters are summed from the engine's log, the two RK4 lines are the chapter's arithmetic on the printed |λ|`} />
      <SegmentedControl size="xs" value={name} onChange={(v) => setName(v as IntegratorName)} data={[...INTEGRATORS]}
        aria-label="integrator of the reacting vessel" />
      {busy && <Text size="xs" c="dimmed">the engine is integrating</Text>}
      {err && (
        <Alert color="orange" variant="light" p="xs" data-sc-live-error="">
          <Text size="xs" fw={600}>The engine stopped this run: {err}</Text>
          {tail && <Code block fz="xs" mt={4}>{tail}</Code>}
        </Alert>
      )}
      {line.length > 0 && (
        <XYPlot tight ariaLabel={`temperature of the ignition vessel against time, integrator ${name}`}
          xLabel="t [µs]" yLabel="T [K]" series={[{ name: `T, ${name}`, color: ink("heat"), line }]} />
      )}
      {rows.length > 0 && <Grid id="live" head={["quantity", "this run"]} rows={rows} />}
      <Text size="xs" c="dimmed">
        The shipped case uses Rosenbrock23. A semi-implicit or explicit integrator on the same interval stops, as the recorded
        runs of 2026-11-22 show.
      </Text>
      <OriginMark of="engine" run={recorded(RECORDED.ignition)}
        note="recorded runs of the shipped ignition01 cases, 2026-11-22: the same vessel with each integrator" />
      <Grid id="ignition" head={["integrator", "case", "outcome", "T_final", "ignition delay", "engine time"]}
        rows={IGNITION_ROWS.map((r) => [r.integrator, r.case, r.outcome, r.tFinal, r.tauIgn, r.engineTime])} />
    </Stack>
  );
}

// ---- Example 2: amplification factors ----------------------------------------

function Calculator(): JSX.Element {
  const [logLam, setLogLam] = useState(9);
  const [logH, setLogH] = useState(-8);
  const r = calc(10 ** logLam, 10 ** logH, CALC_WINDOW);
  return (
    <Box data-sc-calculator="">
      <OriginMark of={["assumption", "page"]} set={["fastest rate", "step"]}
        note={`the two sliders are inputs; the amplification factors, the step count over a window of ${sci(CALC_WINDOW)} s and the Hermite defect scale are the chapter's arithmetic on the stability functions of this section`} />
      <Text size="xs" mt={6}>log10 of the fastest rate |λ|, 1/s: <b>{logLam}</b></Text>
      <Slider min={3} max={10} step={1} value={logLam} onChange={setLogLam} aria-label="log10 of the fastest rate" />
      <Text size="xs" mt={8}>log10 of the step h, s: <b>{logH}</b></Text>
      <Slider min={-10} max={-2} step={1} value={logH} onChange={setLogH} aria-label="log10 of the step" />
      <Stack gap={2} mt={8}>
        <Text size="xs">h|λ| = <b>{fmt(r.z, 3)}</b>; classical RK4 is stable only below {rk4StabilityLimit().toFixed(3)}.</Text>
        <Text size="xs" data-sc-rk4={r.rk4Stable ? "stable" : "unstable"}>
          One RK4 step multiplies the mode by <b>{fmt(r.rk4, 3)}</b>: {r.rk4Stable ? "the mode decays" : "the mode grows and the run diverges"}.
        </Text>
        <Text size="xs">One implicit Euler step multiplies it by <b>{fmt(r.implicit, 3)}</b> at any step.</Text>
        <Text size="xs">
          At its stability limit RK4 needs <b>{sci(r.rk4Steps)}</b> steps to cross a window of {sci(CALC_WINDOW)} s, set by this mode alone.
        </Text>
        <Text size="xs">Cubic-Hermite defect scale (λh)⁴/384: <b>{fmt(r.hermite, 3)}</b>.</Text>
      </Stack>
    </Box>
  );
}

// ---- Example 3: the Jacobian --------------------------------------------------

function JacobianCard({ name, run }: { name: IntegratorName; run: MethodRunState }): JSX.Element {
  const c = useMemo(() => (run.log ? readIntegration(run.log) : null), [run.log]);
  return (
    <Stack gap={8} data-sc-jacobians="">
      <OriginMark of="engine" note="the descriptions are read from the engine and from a review of OpenFOAM's source; the audit line below is the live run of Example 1" />
      <Grid id="jacobians" head={["Jacobian", "how it is built", "cost", "failure mode"]}
        rows={JACOBIAN_ROWS.map((j) => [j.name, j.how, j.cost, j.risk])} />
      <Text size="sm" data-sc-audit="">
        {c && c.audits > 0
          ? `Live run, ${name}: the engine audited ${c.audits} analytic Jacobians against a central difference; the worst column differs by ${sci(c.auditWorst ?? 0)} of the column's scale.`
          : c
            ? `Live run, ${name}: the integrator printed no audit line; the audit belongs to the analytic Jacobian of an implicit method.`
            : "The audit line arrives with the live run of Example 1."}
      </Text>
      <Text size="sm">
        Finite-difference step at machine precision: the optimum of the model above is δ/|y<sub>j</sub>| = {sci(Math.sqrt(2.220446049250313e-16))},
        so an unknown of 1e-10 kmol is perturbed by {sci(1e-10 * Math.sqrt(2.220446049250313e-16))} kmol.
      </Text>
    </Stack>
  );
}

// ---- Example 4: dense and sparse ----------------------------------------------

function SparseCard(): JSX.Element {
  const dense = denseLuMultiplyAdds(NOX03_ROWS);
  return (
    <Stack gap={8} data-sc-sparse="">
      <OriginMark of="engine" run={recorded(RECORDED.nox03Sparse)} note="recorded callgrind and run tallies of nox03 (52 species, 235 reactions) and nox02 (17 vessels), 2026-11-22" />
      <Grid id="sparse" head={["quantity", "value"]} rows={SPARSE_ROWS.map((r) => [r.what, r.value])} />
      <OriginMark of="page" note="n³/3 and its ratio to the recorded sparse count" />
      <Text size="sm" data-sc-dense-lu="">
        Dense LU of the {NOX03_ROWS}-row matrix: n³/3 = {int(dense)} multiply-adds; recorded sparse count {int(NOX03_SPARSE_MULTIPLY_ADDS)};
        ratio {(dense / NOX03_SPARSE_MULTIPLY_ADDS).toFixed(2)}. The whole run gains 1.07 times, because the factorization is one part of the time
        of one step.
      </Text>
    </Stack>
  );
}

// ---- Example 5: step counts ---------------------------------------------------

function CountsCard({ run }: { run: MethodRunState }): JSX.Element {
  const get = (id: string) => COUNT_ROWS.find((r) => r.id === id)!;
  const c = useMemo(() => (run.log ? readIntegration(run.log) : null), [run.log]);
  const asked = stepCountRatio(100, 4);
  const got = Number(get("r4-10").accepted) / Number(get("r4-8").accepted);
  const sx = Number(get("sx-10").accepted) / Number(get("sx-8").accepted);
  return (
    <Stack gap={8} data-sc-counts="">
      <OriginMark of="engine" run={recorded(RECORDED.nox03Seulex)}
        note="recorded; atol 1e-15; step-end deviation from a tight Cantera reference; CVODES from Cantera 3.2" />
      <Grid id="counts"
        head={["integrator", "rtol", "CPU", "accepted steps", "Jacobians", "factorisations", "rhs calls", "step-end deviation"]}
        rows={COUNT_ROWS.map((r) => [r.integrator, r.rtol, r.cpu, r.accepted, r.jacobians, r.factors, r.rhs, r.stepEnd])} />
      <OriginMark of="page" note="ratios of the recorded counts, and the step law of this section" />
      <Text size="sm" data-sc-count-ratio="">
        Rodas4, rtol 1e-8 to 1e-10: the law N ∝ tol^(−1/4) predicts a factor {asked.toFixed(2)}; the recorded steps grow by {got.toFixed(2)}{" "}
        (728 to 3568). seulex, over the same two decades, grows by {sx.toFixed(2)} (95 to 113): the extrapolation raises its order.
        At rtol 1e-6 Rodas4 takes 201 steps and seulex 88, but seulex is 1.9e-2 against 6.5e-5 at the step ends; at 1e-10 both reach
        4e-7 and seulex takes 0.268 s against 1.196 s.
      </Text>
      <Text size="sm" data-sc-live-count="">
        {c && c.intervals > 0
          ? `Live run of Example 1: ${int(c.accepted)} accepted steps over ${c.intervals} intervals (${(c.accepted / c.intervals).toFixed(2)} per interval).`
          : "The live counts of the ignition vessel arrive with the run of Example 1."}
      </Text>
    </Stack>
  );
}

// ---- Example 6: cost ----------------------------------------------------------

function CostCard(): JSX.Element {
  const rhsIr = 3065 * 167.6e3;
  return (
    <Stack gap={8} data-sc-cost="">
      <OriginMark of="engine" run={recorded(RECORDED.nox03Rhs)} note="recorded; the right-hand side before and after the code changes" />
      <Grid id="cost" head={["quantity", "before", "after"]} rows={COST_ROWS.map((r) => [r.what, r.before, r.after])} />
      <OriginMark of="engine" run={recorded(RECORDED.nox03Fair)} note="recorded callgrind of the seulex run on nox03, rtol 1e-8" />
      <Grid id="split" head={["part", "share"]} rows={SPLIT_ROWS.map((r) => [r.part, r.share])} />
      <Grid id="timing" head={["measurement", "Choupo", "Cantera", "ratio"]}
        rows={TIMING_ROWS.map((r) => [r.what, r.choupo, r.cantera, r.ratio])} />
      <OriginMark of="page" note="3065 calls times the recorded instructions per call, against the recorded total of the right-hand side" />
      <Text size="sm" data-sc-cost-check="">
        3065 right-hand sides at 167.6 k instructions are {(rhsIr / 1e6).toFixed(1)} M instructions, against the recorded 519.5 M
        ({((rhsIr / 519.5e6 - 1) * 100).toFixed(1)} %). The right-hand side is 37 % of the 1396 M instructions of the run. Integration
        alone is 2.25 times Cantera's and the whole process 0.84 times, because Python's <Code>import cantera</Code> alone costs 0.15 s.
      </Text>
    </Stack>
  );
}

// ---- Example 7: vessels -------------------------------------------------------

function VesselCard(): JSX.Element {
  const one = Number(VESSEL_ROWS.find((r) => r.id === "sx-8")!.one.replace("x", ""));
  const four = Number(VESSEL_ROWS.find((r) => r.id === "sx-8")!.four.replace("x", ""));
  return (
    <Stack gap={8} data-sc-vessels="">
      <OriginMark of="engine" run={recorded(RECORDED.nox02Fair)}
        note="recorded; integration only, wall of the vessels' integration, times Cantera's; best of 3 on 4 cores" />
      <Grid id="vessels" head={["integrator", "rtol", "coupled", "1 thread", "2 threads", "4 threads"]}
        rows={VESSEL_ROWS.map((r) => [r.integrator, r.rtol, r.coupled, r.one, r.two, r.four])} />
      <Text size="xs" data-sc-vessel-accuracy="">{VESSEL_ACCURACY_NOTE}</Text>
      <OriginMark of="page" note="ratios of the recorded rows" />
      <Text size="sm">
        seulex, rtol 1e-8: from one shared step to a step per vessel, 20.1 to 3.3 times Cantera; from one thread to four, {one} to {four},
        a speed-up of {(one / four).toFixed(1)} on four threads ({((one / four / 4) * 100).toFixed(0)} % efficiency).
      </Text>
    </Stack>
  );
}

// ---- Example 8: dense output --------------------------------------------------

function DenseCard(): JSX.Element {
  return (
    <Stack gap={8} data-sc-dense="">
      <OriginMark of="engine" run={recorded(RECORDED.nox03Dense)} note="recorded: grid error against a tight reference, nox03, 1 ms write grid" />
      <Text size="sm">
        The written grid differed by 7.67e-3 between a dense and a sparse linear solve while every step end agreed (a 1e-8 relative
        difference). A change of 1e-12 in the initial temperature moved the grid by 1e-7: the cubic amplified it by about 1e5.
      </Text>
      <Grid id="dense" head={["integrator", "construction", "grid error before", "grid error after"]}
        rows={DENSE_ROWS.map((r) => [r.method, r.construction, r.before, r.after])} />
      <Text size="sm" data-sc-dense-status={DENSE_OUTPUT_LANDED ? "landed" : "pending"}>
        {DENSE_OUTPUT_LANDED
          ? "These interpolants are in the engine: solver { denseOutput integrator; } is the default and hermite selects the old cubic. They are not error-controlled: the step size does not see them (controlling it took 695 steps instead of 95), so interior rows carry the accuracy of the construction, not the tolerance."
          : "The integrators' own dense output is prepared on branch dense-output and arrives later."}
      </Text>
      <OriginMark of="page" note="the defect scale of this section for a stated rate and step" />
      <Text size="sm" data-sc-hermite="">
        A mode of 1e4 1/s crossed by a step of 5e-5 s has z = 0.5 and a defect scale of {fmt(hermiteDefect(0.5), 3)} of the solution; a step ten times
        longer has z = 5 and {fmt(hermiteDefect(5), 3)}, a factor 10⁴ larger.
      </Text>
    </Stack>
  );
}

// ---- Section 8: the sequence --------------------------------------------------

function Sequence(): JSX.Element {
  return (
    <Box data-sc-journey="">
      <OriginMark of="engine" note="the record of the work of 2026-11-22" />
      <Grid id="sequence" head={["stage", "finding"]} rows={JOURNEY_ROWS.map((j) => [j.when, j.lesson])} />
    </Box>
  );
}

// ---- the chapter --------------------------------------------------------------

export function StiffChemistryTool(): JSX.Element {
  const [name, setName] = useState<IntegratorName>("Rosenbrock23");
  const run = useIgnition(name);
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const step = (n: number): Piece => ({ kind: "step", n });
  const section = (n: number, ...extra: Piece[]): LessonBlock => ({
    id: SC_STEP_IDS[n] as string,
    title: SC_STEPS.find((s) => s.n === n)!.title,
    pieces: [step(n), ...extra],
  });
  const blocks: LessonBlock[] = [
    //  The figure of Example 1 stands before the text of its section: its top is on the first screen.
    { id: SC_STEP_IDS[1] as string, title: SC_STEPS[0]!.title, pieces: [
      bench(<Example n={1} title="Ignition of an H2/O2 charge under a chosen integrator"><IgnitionCard name={name} setName={setName} run={run} /></Example>),
      step(1),
      bench(<Example n={2} title="Amplification factors and step counts of RK4 and implicit Euler"><Calculator /></Example>)] },
    section(2, bench(<Example n={3} title="Three Jacobians and the audit of the analytic one"><JacobianCard name={name} run={run} /></Example>)),
    section(3, bench(<Example n={4} title="Dense and sparse factorization of the nox03 matrix"><SparseCard /></Example>)),
    section(4, bench(<Example n={5} title="Step counts of nox03 by integrator and tolerance"><CountsCard run={run} /></Example>)),
    section(5, bench(<Example n={6} title="Where the time of one nox03 run goes"><CostCard /></Example>)),
    section(6, bench(<Example n={7} title="The 17 vessels of nox02 against Cantera"><VesselCard /></Example>)),
    section(7, bench(<Example n={8} title="Grid error of the written output before and after dense output"><DenseCard /></Example>)),
    section(8, bench(<Sequence />),
      bench(
        <Text size="sm">
          Related chapters:{" "}
          <Anchor component="button" type="button" onClick={() => setActiveMethodTool("linear-algebra-without-pain")}>
            Linear algebra without pain
          </Anchor>{" "}(the LU factorization),{" "}
          <Anchor component="button" type="button" onClick={() => setActiveMethodTool("fast-and-slow")}>
            Fast and slow
          </Anchor>{" "}(time scales in a model) and{" "}
          <Anchor component="button" type="button" onClick={() => setActiveMethodTool("how-do-we-know-k")}>
            Where does the rate constant come from?
          </Anchor>.
        </Text>)),
  ];
  const doc: LessonDoc = {
    form: "handbook",
    title: "Why is chemistry stiff, and how do solvers go fast?",
    question: SC_OPENING,
    steps: SC_STEPS,
    quiz: SC_QUIZ,
    limits: SC_LIMITS,
    blocks,
  };
  return <LessonDocument tool="stiff-chemistry" doc={doc} />;
}

export default StiffChemistryTool;
