/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  QuasiNewtonTool -- the handbook chapter "Quasi-Newton methods: DFP and BFGS"
  (C641, form "handbook").

  The order is the owner's (DEV.md 4c C652, addenda 3 and 4): the plain-words
  version with a picture before each equation (the walker in the fog, the
  secant of one variable, the secant condition, the two rules, the learnt bowl
  after 0, 1 and 2 steps), the worked example by hand, when it works and when
  it fails, the questions with the answers hidden, and only then the
  interactive part: the page's own DFP and BFGS on two variables, and the
  engine's own optim04 (BFGS) beside optim16 (DFP).  Beyond the textbook and,
  last, "The tricks nobody mentions": every device the engine adds to the
  formula, with the log line that announces it.

  Every fact is in quasiNewtonLesson.ts; the page's arithmetic is
  quasiNewtonMath.ts (origin: page); the figures are QuasiNewtonFigures.tsx;
  this file only draws.  The two engine runs are read live through
  useMethodRun (origin: engine); the engine's counts on Rosenbrock are quoted
  from test/sqp_dfp_bfgs_check.cpp (origin: reference).
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";

import { Anchor, Box, Group, SegmentedControl, Stack, Table, Text, Title } from "@mantine/core";

import { Tex, TexText } from "./lessonStep.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark, type EngineRun } from "./origin.js";
import { setActiveMethodTool } from "./registry.js";
import { useMethodRun } from "../../case/methodRun.js";
import {
  CITATIONS, ENGINE_ROSENBROCK, FOG_PARAS, FOUR_SENTENCES, QN_BFGS_CASE, QN_DFP_CASE, QN_LIMITS, QN_OPENING,
  QN_QUIZ, QN_STEPS, TRICKS, WORKED_BFGS, WORKED_DFP, secantIterates, texMat, type Citation,
} from "./quasiNewtonLesson.js";
import {
  A_EXAMPLE, parseSqpLog, quadratic, relativeError, rosenbrock, rosenbrockHessian, runQn,
  type Fn, type Mat, type QnRun, type Search,
} from "./quasiNewtonMath.js";
import {
  ConstraintsDecide, IterationLoop, LearntBowls, PathsOnContours, SecantChord, SecantCondition, UpdateAnatomy,
  WalkerFeelsValley,
} from "./QuasiNewtonFigures.js";

const BORDER = "1px solid var(--mantine-color-default-border)";
const CARD = { border: BORDER, borderRadius: 6 } as const;
const f = (v: number, d = 4): string => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d);
const e = (v: number, d = 2): string => v.toExponential(d);
const matText = (M: Mat, d = 4): string => `[[${M[0]!.map((v) => f(v, d)).join(", ")}], [${M[1]!.map((v) => f(v, d)).join(", ")}]]`;

const citeOf = (id: string): Citation => CITATIONS.find((c) => c.id === id)!;

/** The engine lines a statement is read from, one line each: file:line and what that line says. */
function Cites({ ids }: { ids: readonly string[] }): JSX.Element {
  return (
    <Box data-qn-cites="" px="sm" py={6} style={CARD}>
      <Text size="xs" fw={700} c="dimmed">In the engine</Text>
      {ids.map((id) => {
        const c = citeOf(id);
        return <Text size="xs" key={id}><Text span ff="monospace" size="xs">{c.file}:{c.line}</Text>: {c.says}.</Text>;
      })}
    </Box>
  );
}

function Para({ text }: { text: string }): JSX.Element {
  return <Text size="sm"><TexText text={text} /></Text>;
}

/** The box of four sentences, at the top of the chapter and again at its end. */
function FourSentences({ where }: { where: "top" | "end" }): JSX.Element {
  return (
    <Box data-qn-four={where} px="sm" py={8} style={{ ...CARD, borderLeft: "4px solid var(--mantine-color-blue-6)" }}>
      <Text size="xs" fw={700} c="dimmed" tt="uppercase">{where === "top" ? "In four sentences" : "In four sentences, again"}</Text>
      <Stack gap={4} mt={4}>
        {FOUR_SENTENCES.map((s, i) => (
          <Text size="sm" key={i}><Text span fw={700}>{i + 1}.</Text> <TexText text={s} /></Text>
        ))}
      </Stack>
    </Box>
  );
}

function Fig({ children, caption }: { children: React.ReactNode; caption?: string }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ overflowX: "auto" }}>
      {children}
      {caption && <Text size="xs" c="dimmed" mt={2}>{caption}</Text>}
    </Box>
  );
}

// ---- section 2: the iteration of the secant ----------------------------------------------------------------------

function SecantTable(): JSX.Element {
  const rows = useMemo(() => secantIterates(1, 2, 5), []);
  return (
    <Box data-qn-secant-table="" p="xs" style={CARD}>
      <Title order={5}>Example 1. The secant iteration on f(x) = x⁴/4</Title>
      <OriginMark of="page" note="the one-variable iteration of the text, from the slope x³; the true curvature 3x² is shown for comparison" />
      <Box data-pan-x="" style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3}>
          <Table.Thead><Table.Tr>
            <Table.Th>step</Table.Th><Table.Th>position x</Table.Th><Table.Th>slope there</Table.Th>
            <Table.Th>secant curvature B</Table.Th><Table.Th>true curvature 3x²</Table.Th><Table.Th>next position</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {rows.map((r) => (
              <Table.Tr key={r.k}><Table.Td>{r.k}</Table.Td><Table.Td>{f(r.x, 4)}</Table.Td><Table.Td>{f(r.slope, 4)}</Table.Td>
                <Table.Td>{f(r.B, 4)}</Table.Td><Table.Td>{f(3 * r.x * r.x, 4)}</Table.Td><Table.Td>{f(r.next, 4)}</Table.Td></Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed">The first row is the example of the text: slopes 1 and 8, B = 7, next position 0.857.  The estimate follows the true curvature with a lag, because it is an average over the last step.</Text>
    </Box>
  );
}

// ---- section 3: how many numbers ------------------------------------------------------------------------------------

function CountTable(): JSX.Element {
  return (
    <Box data-qn-count="" p="xs" style={CARD}>
      <Title order={5}>Example 2. One step measures one direction</Title>
      <OriginMark of="page" note="the count n(n+1)/2 of the entries of a symmetric matrix against the n equations of one secant condition" />
      <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3}>
        <Table.Thead><Table.Tr><Table.Th>variables n</Table.Th><Table.Th>numbers in a symmetric B, n(n+1)/2</Table.Th><Table.Th>equations of B s = y, n</Table.Th><Table.Th>left free</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody>
          {[2, 5, 10].map((n) => (
            <Table.Tr key={n}><Table.Td>{n}</Table.Td><Table.Td>{(n * (n + 1)) / 2}</Table.Td><Table.Td>{n}</Table.Td><Table.Td>{(n * (n + 1)) / 2 - n}</Table.Td></Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Box>
  );
}

// ---- section 5: the worked example in numbers ---------------------------------------------------------------------

function WorkedTables(): JSX.Element {
  const rule = (name: string, rows: typeof WORKED_DFP): JSX.Element => (
    <Box key={name} data-qn-worked={name} px="sm" py={6} style={CARD}>
      <Text size="sm" fw={700}>{name}</Text>
      <Box data-pan-x="" style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3}>
          <Table.Thead><Table.Tr><Table.Th>step</Table.Th><Table.Th>x</Table.Th><Table.Th>direction p</Table.Th><Table.Th>length α</Table.Th><Table.Th>s'y</Table.Th><Table.Th>x after</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {rows.map((r) => (
              <Table.Tr key={r.k}><Table.Td>{r.k}</Table.Td><Table.Td>({f(r.x[0]! - r.s[0]!, 5)}, {f(r.x[1]! - r.s[1]!, 5)})</Table.Td>
                <Table.Td>({f(r.p[0]!, 5)}, {f(r.p[1]!, 5)})</Table.Td><Table.Td>{f(r.alpha, 5)}</Table.Td><Table.Td>{f(r.sy, 5)}</Table.Td>
                <Table.Td>({f(r.x[0]!, 5)}, {f(r.x[1]!, 5)})</Table.Td></Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Group gap="md" wrap="wrap" mt={4}>
        <Box><Text size="xs" c="dimmed">H after step 0</Text><Tex mode="display" src={texMat(rows[0]!.Hnext)} /></Box>
        <Box><Text size="xs" c="dimmed">B after step 0</Text><Tex mode="display" src={texMat(rows[0]!.Bnext)} /></Box>
        <Box><Text size="xs" c="dimmed">B after step 1</Text><Tex mode="display" src={texMat(rows[1]!.Bnext, 4)} /></Box>
      </Group>
    </Box>
  );
  return (
    <Box data-qn-worked-example="" p="xs" style={CARD}>
      <Title order={5}>Example 3. The two rules on A = [[4, 1], [1, 3]] from x₀ = (1, 1)</Title>
      <OriginMark of={["page", "reference"]} note="the page's arithmetic; the numbers are those printed in Theory Guide, 'Learning quasi-Newton', paragraph (e), reproduced there to 1e-12 by test/sqp_dfp_bfgs_check.cpp" />
      <Stack gap="xs">
        {rule("DFP", WORKED_DFP)}
        {rule("BFGS", WORKED_BFGS)}
        <Text size="xs" c="dimmed">
          The true inverse is A⁻¹ = (1/11)[[3, −1], [−1, 4]]; both rules hold it after step 1.  The matrices after step 0 agree
          along the measured direction and differ by about a thousandth elsewhere.
        </Text>
      </Stack>
    </Box>
  );
}

// ---- section 6: exact against inexact line search ---------------------------------------------------------------------

function runsOf(fn: Fn, search: Search, b0: number, start: number[]): QnRun[] {
  return (["dfp", "bfgs"] as const).map((update) => runQn(fn, start, { update, search, b0Scale: b0 }));
}

function RunTable({ runs, fn }: { runs: QnRun[]; fn: Fn }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ overflowX: "auto" }}>
      <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-qn-run-table="">
        <Table.Thead><Table.Tr>
          <Table.Th>rule</Table.Th><Table.Th>iterations</Table.Th><Table.Th>function values</Table.Th><Table.Th>gradients</Table.Th>
          <Table.Th>updates skipped</Table.Th><Table.Th>ends at</Table.Th><Table.Th>largest slope there</Table.Th><Table.Th>verdict</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {runs.map((r) => {
            const p = r.path[r.path.length - 1]!;
            return (
              <Table.Tr key={r.update} data-qn-run-row={r.update}>
                <Table.Td>{r.update.toUpperCase()}</Table.Td><Table.Td>{r.iterations}</Table.Td><Table.Td>{r.fEvals}</Table.Td>
                <Table.Td>{r.gEvals}</Table.Td><Table.Td>{r.skipped}</Table.Td>
                <Table.Td>({f(p[0]!, 5)}, {f(p[1]!, 5)})</Table.Td><Table.Td>{e(r.gnorm[r.gnorm.length - 1]!)}</Table.Td>
                <Table.Td>{r.converged ? "converged" : r.reason}</Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </Table>
      <Text size="xs" c="dimmed">
        Function values and gradients are counted as the page computes them, one per probe of a line search; the engine counts simulator
        runs instead.  {runs[0]?.search === "exact" ? "An exact search spends about a hundred slope evaluations per iteration on finding the minimum along each line: a standard for comparison, not a practical method.  " : ""}
        {fn.label}.
      </Text>
    </Box>
  );
}

function ExactAgainstInexact(): JSX.Element {
  const exact = useMemo(() => runsOf(rosenbrock, "exact", 1, rosenbrock.start), []);
  const inexact = useMemo(() => runsOf(rosenbrock, "backtracking", 1, rosenbrock.start), []);
  return (
    <Box data-qn-exact-inexact="" p="xs" style={CARD}>
      <Title order={5}>Example 4. Rosenbrock's valley from (−1.2, 1): exact against inexact line search</Title>
      <OriginMark of="page" note="the page's own DFP and BFGS from B = I with analytic slopes; the exact search finds a minimum along each line, the inexact one is the engine's backtracking with Powell's damping" />
      <Box style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
        <Stack gap={4}>
          <Text size="sm" fw={700}>exact line search, no damping</Text>
          <Fig><PathsOnContours fn={rosenbrock} runs={exact} w={420} h={300} caption="the paths coincide for the first ten steps" /></Fig>
          <RunTable runs={exact} fn={rosenbrock} />
        </Stack>
        <Stack gap={4}>
          <Text size="sm" fw={700}>backtracking search, Powell damping (the engine's)</Text>
          <Fig><PathsOnContours fn={rosenbrock} runs={inexact} w={420} h={300} caption="the paths are not the same" /></Fig>
          <RunTable runs={inexact} fn={rosenbrock} />
        </Stack>
      </Box>
      <Text size="sm">
        With an exact search each step is a minimum along its line, and the two rules take the same points; they part at the
        eleventh step because the line there has more than one minimum and the page's search takes whichever its doubling meets
        first, which differs in the last digits.  With the engine's cheaper rule the damping and the unequal pictures make the
        paths differ after the first step, which is the same for both.
      </Text>
      <Box data-qn-engine-counts="" px="sm" py={6} style={CARD}>
        <Text size="sm" fw={700}>What the engine measured on the same function</Text>
        <OriginMark of="reference" note={`recorded in ${ENGINE_ROSENBROCK.file}, as Theory Guide, 'Learning quasi-Newton', paragraph (f) prints them; the engine's SQP with its backtracking search, no constraints`} />
        <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3}>
          <Table.Thead><Table.Tr><Table.Th>update</Table.Th><Table.Th>forward differences: iterations</Table.Th><Table.Th>evaluations</Table.Th><Table.Th>central differences: iterations</Table.Th><Table.Th>evaluations</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {(["bfgs", "dfp"] as const).map((u) => (
              <Table.Tr key={u}><Table.Td>{u.toUpperCase()}</Table.Td>
                <Table.Td>{ENGINE_ROSENBROCK.forward[u].iterations}</Table.Td><Table.Td>{ENGINE_ROSENBROCK.forward[u].evaluations}</Table.Td>
                <Table.Td>{ENGINE_ROSENBROCK.central[u].iterations}</Table.Td><Table.Td>{ENGINE_ROSENBROCK.central[u].evaluations}</Table.Td></Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
        <Text size="xs" c="dimmed">DFP needs 68 % more iterations with central differences.  With forward differences both stop near (0.997, 0.994), where the error of the difference makes the differenced slope vanish.</Text>
      </Box>
    </Box>
  );
}

// ---- the interactive section: the page's own DFP and BFGS --------------------------------------------------------------

function TryCard(): JSX.Element {
  const [fnId, setFnId] = useState<"rosenbrock" | "quadratic">("rosenbrock");
  const [search, setSearch] = useState<Search>("exact");
  const [b0, setB0] = useState("1");
  const [startIx, setStartIx] = useState("0");
  const fn = fnId === "rosenbrock" ? rosenbrock : quadratic;
  const starts = fnId === "rosenbrock" ? [[-1.2, 1], [0, 0], [-0.5, 1.5]] : [[1, 1], [-1, 1.2], [1.3, -1]];
  const start = starts[Math.min(+startIx, starts.length - 1)]!;
  const runs = useMemo(() => runsOf(fn, search, +b0, start), [fn, search, b0, start]);
  const trueH = (x: number[]): Mat => (fnId === "rosenbrock" ? rosenbrockHessian(x) : A_EXAMPLE);
  return (
    <Box data-qn-try="" p="xs" style={CARD}>
      <OriginMark of="assumption" note="the function, the search, the starting scale of B and the start are the reader's choice; the tolerance (largest gradient component 1e-6) and the limit of 300 iterations are the page's" />
      <Group gap="md" align="flex-end" wrap="wrap" data-qn-controls="">
        <Box><Text size="xs" fw={600}>function</Text>
          <SegmentedControl size="xs" value={fnId} onChange={(v) => { setFnId(v as "rosenbrock" | "quadratic"); setStartIx("0"); }}
            data={[{ value: "rosenbrock", label: "Rosenbrock" }, { value: "quadratic", label: "quadratic bowl" }]} /></Box>
        <Box><Text size="xs" fw={600}>line search</Text>
          <SegmentedControl size="xs" value={search} onChange={(v) => setSearch(v as Search)}
            data={[{ value: "exact", label: "exact" }, { value: "backtracking", label: "backtracking + damping" }]} /></Box>
        <Box><Text size="xs" fw={600}>starting picture B₀</Text>
          <SegmentedControl size="xs" value={b0} onChange={setB0}
            data={[{ value: "0.1", label: "0.1 I" }, { value: "1", label: "I" }, { value: "10", label: "10 I" }]} /></Box>
        <Box><Text size="xs" fw={600}>start</Text>
          <SegmentedControl size="xs" value={startIx} onChange={setStartIx}
            data={starts.map((s, i) => ({ value: String(i), label: `(${s[0]}, ${s[1]})` }))} /></Box>
      </Group>
      <OriginMark of="page" note="both rules run from the same start in the page's own arithmetic, with analytic slopes" />
      <Fig><PathsOnContours fn={fn} runs={runs} w={640} h={400} /></Fig>
      <RunTable runs={runs} fn={fn} />
      <Box data-pan-x="" style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-qn-learnt="">
          <Table.Thead><Table.Tr><Table.Th>rule</Table.Th><Table.Th>learned picture B at the end</Table.Th><Table.Th>true curvature at that point</Table.Th><Table.Th>‖B − true‖ / ‖true‖</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {runs.map((r) => {
              const T = trueH(r.path[r.path.length - 1]!);
              return (
                <Table.Tr key={r.update}><Table.Td>{r.update.toUpperCase()}</Table.Td><Table.Td>{matText(r.B)}</Table.Td>
                  <Table.Td>{matText(T)}</Table.Td><Table.Td>{f(relativeError(r.B, T), 3)}</Table.Td></Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed">
        A picture that has learned the true curvature is not needed to stop: the run ends when the slope is small.  On the
        quadratic bowl with an exact search both pictures equal A after two steps; on Rosenbrock they stay near, not at, the
        true curvature.  A starting picture of 0.1 I or 10 I shows how a wrong first picture is repaired.
      </Text>
    </Box>
  );
}

// ---- the engine: optim04 (BFGS) beside optim16 (DFP) --------------------------------------------------------------------

function EngineCard(): JSX.Element {
  const bfgs = useMethodRun(QN_BFGS_CASE, [], "", "choupoSolve");
  const dfp = useMethodRun(QN_DFP_CASE, [], "", "choupoSolve");
  const lb = useMemo(() => parseSqpLog(bfgs.log), [bfgs.log]);
  const ld = useMemo(() => parseSqpLog(dfp.log), [dfp.log]);
  const run = (c: string, busy: boolean): EngineRun => ({ mode: "live", case: c, busy, responds: [] });
  const col = (name: string, caseName: string, L: ReturnType<typeof parseSqpLog>, st: { busy: boolean; err: string | null }): JSX.Element => (
    <Stack key={name} gap={4} data-qn-engine-run={name}>
      <Text size="sm" fw={700}>{name}: {caseName.split("/").pop()}</Text>
      <OriginMark of="engine" run={run(caseName, st.busy)} note="the shipped case, run in the page by the engine's own WASM build" />
      {st.err && <Text size="xs" c="red">{st.err}</Text>}
      {st.busy && !L.rows.length && <Text size="xs" c="dimmed">the engine is running</Text>}
      <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3}>
        <Table.Tbody>
          <Table.Tr><Table.Td>method line</Table.Td><Table.Td>{L.update ? `damped-${L.update}` : "-"}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>[hessian update] paragraph</Table.Td><Table.Td>{!L.rows.length ? "-" : L.announce ? "printed" : "not printed (the default prints none)"}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>table header tag [B update: DFP]</Table.Td><Table.Td>{!L.rows.length ? "-" : L.headerTag ? "present" : "absent"}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>iterations / simulator runs</Table.Td><Table.Td>{L.iterations ?? "-"} / {L.simulatorRuns ?? "-"}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>status</Table.Td><Table.Td>{L.status ?? "-"}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>stationarity ‖∇L‖∞ at the end</Table.Td><Table.Td>{L.stationarity === null ? "-" : e(L.stationarity, 3)}</Table.Td></Table.Tr>
          {L.multipliers.map((m) => <Table.Tr key={m.name}><Table.Td>multiplier of {m.name}</Table.Td><Table.Td>{f(m.lambda, 4)}{m.active ? " (active)" : ""}</Table.Td></Table.Tr>)}
        </Table.Tbody>
      </Table>
      {L.announce && <Text size="xs" c="dimmed" ff="monospace" data-qn-announce="">{L.announce}</Text>}
      <Box data-pan-x="" style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3}>
          <Table.Thead><Table.Tr><Table.Th>iter</Table.Th><Table.Th>‖∇L‖∞</Table.Th><Table.Th>max g⁺</Table.Th><Table.Th>α</Table.Th><Table.Th>θ</Table.Th><Table.Th>note</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {L.rows.map((r) => (
              <Table.Tr key={r.iter} data-qn-engine-row={r.iter}>
                <Table.Td>{r.iter}</Table.Td><Table.Td>{e(r.gradL, 2)}</Table.Td><Table.Td>{e(r.maxG, 2)}</Table.Td>
                <Table.Td>{r.alpha.toFixed(4)}</Table.Td><Table.Td>{r.theta.toFixed(4)}</Table.Td><Table.Td>{r.note}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
    </Stack>
  );
  const same = lb.iterations !== null && lb.iterations === ld.iterations && lb.simulatorRuns === ld.simulatorRuns;
  return (
    <Box data-qn-engine="" p="xs" style={CARD}>
      <Title order={5}>Example 5. optim04 (BFGS) beside optim16 (DFP)</Title>
      <Box style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))" }}>
        {col("BFGS (default)", QN_BFGS_CASE, lb, bfgs)}
        {col("DFP (hessianUpdate dfp)", QN_DFP_CASE, ld, dfp)}
      </Box>
      {lb.rows.length > 0 && ld.rows.length > 0 && (
        <Text size="sm" data-qn-engine-verdict="">
          {same
            ? `Both runs take ${lb.iterations} iterations and ${lb.simulatorRuns} simulator runs.`
            : "The two runs differ in iterations or simulator runs."}{" "}
          The damping factor at iteration 1, the first update, is {lb.rows[1]?.theta.toFixed(4) ?? "-"} under BFGS and {ld.rows[1]?.theta.toFixed(4) ?? "-"} under DFP:
          the option is read and the pictures differ, and the answer does not.
        </Text>
      )}
      <Cites ids={["option", "announce", "methodLine", "tableHeader", "dfpOption"]} />
    </Box>
  );
}

// ---- the tricks -------------------------------------------------------------------------------------------------------------

function TrickCards(): JSX.Element {
  return (
    <Stack gap="sm" data-qn-tricks="">
      {TRICKS.map((t) => (
        <Box key={t.n} p="xs" data-qn-trick={t.n} style={CARD}>
          <Title order={5}>{t.n}. {t.name}</Title>
          <Stack gap={3} mt={4}>
            <Text size="sm"><Text span fw={700}>The device. </Text>{t.plain}</Text>
            <Text size="sm"><Text span fw={700}>Why it is needed. </Text>{t.why}</Text>
            <Text size="sm"><Text span fw={700}>What it can hide. </Text>{t.hides}</Text>
            <Text size="sm"><Text span fw={700}>What the run says. </Text>{t.log}</Text>
          </Stack>
          <Cites ids={t.cites} />
        </Box>
      ))}
    </Stack>
  );
}

function RelatedChapters(): JSX.Element {
  return (
    <Text size="sm">
      Related chapters:{" "}
      <Anchor component="button" type="button" onClick={() => setActiveMethodTool("active-set-qp")}>Quadratic programming with constraints</Anchor>{" "}
      (the inner problem of every SQP step) and{" "}
      <Anchor component="button" type="button" onClick={() => setActiveMethodTool("optimizers")}>Optimization of a flowsheet</Anchor>{" "}
      (the outer loop, with the shadow prices).
    </Text>
  );
}

// ---- the tool -----------------------------------------------------------------------------------------------------------------

export function QuasiNewtonTool(): JSX.Element {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const para = (t: string): Piece => bench(<Para text={t} />);
  const titleOf = (n: number): string => QN_STEPS.find((s) => s.n === n)!.title;
  const step = (n: number): Piece => ({ kind: "step", n });

  const blocks: LessonBlock[] = [
    { id: "fog", title: titleOf(1),
      pieces: [bench(<Fig><WalkerFeelsValley /></Fig>), ...FOG_PARAS.map(para), step(1)] },
    { id: "secant", title: titleOf(2), pieces: [bench(<Fig><SecantChord /></Fig>), step(2), bench(<SecantTable />)] },
    { id: "secant-condition", title: titleOf(3), pieces: [bench(<Fig><SecantCondition /></Fig>), step(3), bench(<CountTable />)] },
    { id: "two-rules", title: titleOf(4), pieces: [bench(<Fig><UpdateAnatomy /></Fig>), step(4)] },
    { id: "worked", title: titleOf(5), pieces: [bench(<Fig><LearntBowls /></Fig>), step(5), bench(<WorkedTables />)] },
    { id: "works-fails", title: titleOf(6), pieces: [step(6), bench(<ExactAgainstInexact />)] },
    { id: "questions", title: "Questions", pieces: [{ kind: "check", ids: QN_QUIZ.map((q) => q.id) }] },
    { id: "try", title: titleOf(7), pieces: [step(7), bench(<TryCard />)] },
    { id: "engine", title: titleOf(8), pieces: [bench(<Fig><ConstraintsDecide /></Fig>), step(8), bench(<EngineCard />)] },
    { id: "beyond", title: titleOf(9), pieces: [step(9), bench(<RelatedChapters />)] },
    { id: "tricks", title: titleOf(10),
      pieces: [step(10), bench(<Fig><IterationLoop /></Fig>), bench(<TrickCards />), bench(<FourSentences where="end" />)] },
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Quasi-Newton methods: DFP and BFGS",
    question: QN_OPENING,
    openingNumber: <FourSentences where="top" />,
    steps: QN_STEPS,
    quiz: QN_QUIZ,
    limits: QN_LIMITS,
    blocks,
  };
  return <LessonDocument tool="quasi-newton" doc={doc} />;
}

export default QuasiNewtonTool;
