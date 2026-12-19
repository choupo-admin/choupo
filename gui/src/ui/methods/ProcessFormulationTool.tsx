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
  ProcessFormulationTool -- the chapter "Process formulation", the entry
  chapter of the branch "Process formulation and balances" (tool id
  `process-formulation`; BACKLOG C747, design docs/design/c747-entry-chapters.md
  P1), in the handbook form (lessonDocument.tsx).

  THE TASK, in one sentence: given a tank with two feeds, state the boundary,
  the streams, the basis, the balances and the count of specifications, and
  check the solved problem by its closure.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The worked example is a live
  run of steady/flowsheets/tank01_two_feeds as shipped: flows, temperatures,
  enthalpy flows and the three balance reports are the engine's; every sum,
  difference and count is the page's arithmetic on them, marked so.  The two
  stops of Step 5 are live runs of damaged COPIES of the case.  The three
  problems are balances of the page on the numbers of their own statements.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { useCaseFilesRun, useMethodRun, type DictOverride } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";
import { filesToCaseFiles, tutorialByName } from "../../cases/tutorials.js";
import { applyBreak, refusalOf, type CaseBreak } from "./caseAssembly.js";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { METHOD_TOOLS } from "./registry.js";
import {
  FORMULATION_LIMITS, FORMULATION_OPENING, FORMULATION_PROBLEM, FORMULATION_PROBLEMS, FORMULATION_STEPS,
  FORMULATION_VARIANTS,
} from "./processFormulationLesson.js";
import {
  FORMULATION_WITNESS, formulationFacts, solveClosure, solveCount, solveMix, type FormulationFacts,
} from "./processFormulationFacts.js";

export const FORMULATION_THEORY_LABEL = "sec:process-formulation";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const g3 = sig(3), g4 = sig(4), g6 = sig(6);
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const NO_OVERRIDES: readonly DictOverride[] = [];

/** The two damaged copies of Step 5: one file removed, one line removed. */
interface FormulationBreak {
  id: string; label: string;
  edit: { kind: "remove" | "replace"; file: string; find: string; replace: string };
}
export const FORMULATION_BREAKS: readonly FormulationBreak[] = [
  { id: "no-outlet-file", label: "Delete the state file of the outlet",
    edit: { kind: "remove", file: "0/outlet", find: "", replace: "" } },
  { id: "no-temperature", label: "Delete the temperature of feed A",
    edit: { kind: "replace", file: "0/feedA", find: "T               300 K;", replace: "" } },
]; 

function liveRun(busy: boolean, key: string, responds?: string[]): EngineRun {
  return { mode: "live", case: FORMULATION_WITNESS, busy, runKey: key, ...(responds ? { responds } : {}) };
}

// ---- the figure: one tank, three streams ---------------------------------------------

/** The tank as a system: the boundary, the two feeds and the outlet, with the engine's numbers once the run has ended. */
export function FormulationFigure({ f }: { f: FormulationFacts | null }): JSX.Element {
  const ink = "currentColor";
  const t = { fontSize: 11, fill: ink } as const;
  const tv = { fontSize: 10.5, fill: ink } as const;
  const x = (c: number | undefined): string => g3(c);
  return (
    <svg viewBox="0 0 760 300" width="100%" style={{ maxWidth: 760, display: "block" }} role="img"
      aria-label="One tank with two feeds and one outlet inside a dashed boundary; each stream carries its flow, temperature and composition">
      <defs>
        <marker id="pf-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
          <path d="M0,0 L7,3.5 L0,7 z" fill={ink} />
        </marker>
      </defs>
      <rect x={200} y={20} width={340} height={260} fill="none" stroke={ink} strokeWidth={1} strokeDasharray="6 4" />
      <text x={208} y={36} {...tv}>boundary of the system</text>
      <rect x={300} y={90} width={140} height={110} rx={10} fill="none" stroke={ink} strokeWidth={1.6} />
      <text x={370} y={150} textAnchor="middle" {...t}>tank</text>
      <text x={370} y={166} textAnchor="middle" {...tv}>mixer</text>
      <line x1={20} y1={110} x2={298} y2={110} stroke={ink} strokeWidth={1.4} markerEnd="url(#pf-arrow)" />
      <text x={24} y={52} {...t} fontWeight={700}>Feed A</text>
      <text x={24} y={67} {...tv}>F = {g4(f?.a.F)} kmol/h</text>
      <text x={24} y={82} {...tv}>T = {g4(f?.a.T)} K</text>
      <text x={24} y={97} {...tv}>x = {f ? f.components.map((c) => `${x(f.a.composition[c])} ${c}`).join(", ") : "—"}</text>
      <line x1={20} y1={190} x2={298} y2={190} stroke={ink} strokeWidth={1.4} markerEnd="url(#pf-arrow)" />
      <text x={24} y={132} {...t} fontWeight={700}>Feed B</text>
      <text x={24} y={147} {...tv}>F = {g4(f?.b.F)} kmol/h</text>
      <text x={24} y={162} {...tv}>T = {g4(f?.b.T)} K</text>
      <text x={24} y={177} {...tv}>x = {f ? f.components.map((c) => `${x(f.b.composition[c])} ${c}`).join(", ") : "—"}</text>
      <line x1={442} y1={150} x2={738} y2={150} stroke={ink} strokeWidth={1.4} markerEnd="url(#pf-arrow)" />
      <text x={560} y={104} {...t} fontWeight={700}>Outlet</text>
      <text x={560} y={119} {...tv}>F = {g4(f?.out.F)} kmol/h</text>
      <text x={560} y={134} {...tv}>T = {g4(f?.out.T)} K</text>
      <text x={560} y={168} {...tv}>x = {f ? f.components.map((c) => `${x(f.out.composition[c])} ${c}`).join(", ") : "—"}</text>
      <text x={208} y={250} {...tv}>pressure of every stream {g6(f ? f.a.P : null)} Pa</text>
      <text x={208} y={266} {...tv}>no heat and no shaft work cross the boundary</text>
    </svg>
  );
}

// ---- the example: tables of the engine's numbers and the page's sums ----------------

function Row({ what, value, unit, by }: { what: string; value: string; unit: string; by: string }): JSX.Element {
  return (
    <Table.Tr data-number-of={by}>
      <Table.Td>{what}</Table.Td><Table.Td style={{ textAlign: "right" }}>{value}</Table.Td>
      <Table.Td>{unit}</Table.Td><Table.Td>{by}</Table.Td>
    </Table.Tr>
  );
}

const HEAD = (
  <Table.Thead><Table.Tr>
    <Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>unit</Table.Th><Table.Th>number of</Table.Th>
  </Table.Tr></Table.Thead>
);

function Frame({ id, title, busy, runKey, arithmetic, children }: {
  id: string; title: string; busy: boolean; runKey: string; arithmetic: string; children: React.ReactNode;
}): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Title order={5}>{title}</Title>
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">solving the tank</Text></Group>}
      <OriginMark of="engine" run={liveRun(busy, `${id}:${runKey}`)}
        note="flows, temperatures, enthalpy flows and the balance reports are the stream rows and reports of the run" />
      <OriginMark of="page" arithmetic={arithmetic}
        note="every sum, product and difference below is the page's arithmetic on the engine's numbers" />
      <Box style={SCROLL}><Table withTableBorder withColumnBorders fz="xs" data-table={id}>{HEAD}<Table.Tbody>{children}</Table.Tbody></Table></Box>
    </Box>
  );
}

function StreamsCard({ f, busy }: { f: FormulationFacts | null; busy: boolean }): JSX.Element {
  const rows = f ? [f.a, f.b, f.out] : [];
  return (
    <Frame id="streams" title="Example 1. The three streams of the tank (engine run)" busy={busy}
      runKey={`${f?.out.F ?? "-"}`} arithmetic="the molar flow of a component is the stream's flow times its mole fraction">
      {rows.flatMap((s) => [
        <Row key={`${s.name}F`} what={`${s.name}, molar flow`} value={g4(s.F)} unit="kmol/h" by="engine" />,
        <Row key={`${s.name}T`} what={`${s.name}, temperature`} value={g4(s.T)} unit="K" by="engine" />,
        <Row key={`${s.name}P`} what={`${s.name}, pressure`} value={g6(s.P)} unit="Pa" by="engine" />,
        ...(f?.components ?? []).map((c) => (
          <Row key={`${s.name}${c}`} what={`${s.name}, ${c} flow`} value={g4(s.F * (s.composition[c] ?? 0))} unit="kmol/h" by="page" />
        )),
      ])}
    </Frame>
  );
}

function BalanceCard({ f, busy }: { f: FormulationFacts | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="balances" title="Example 2. The component balances of the tank (engine run)" busy={busy}
      runKey={`${f?.out.F ?? "-"}`} arithmetic="a component's flow in each stream; the sum of the two feeds less the outlet; the flow times the molar mass; the sums over components">
      {(f?.rows ?? []).flatMap((r) => [
        <Row key={`${r.component}a`} what={`${r.component} in feed A`} value={g4(r.inA)} unit="kmol/h" by="page" />,
        <Row key={`${r.component}b`} what={`${r.component} in feed B`} value={g4(r.inB)} unit="kmol/h" by="page" />,
        <Row key={`${r.component}o`} what={`${r.component} in the outlet`} value={g4(r.out)} unit="kmol/h" by="page" />,
        <Row key={`${r.component}r`} what={`${r.component}: feeds less outlet`} value={g3(r.moleResidual)} unit="kmol/h" by="page" />,
        <Row key={`${r.component}m`} what={`${r.component} in the outlet, as mass`} value={g4(r.massOut)} unit="kg/h" by="page" />,
      ])}
      <Row what="total moles, feeds less outlet" value={g3(f ? f.molesIn - f.molesOut : null)} unit="kmol/h" by="page" />
      <Row what="total mass in the feeds" value={g6(f?.massIn)} unit="kg/h" by="page" />
      <Row what="total mass in the outlet" value={g6(f?.massOut)} unit="kg/h" by="page" />
      <Row what="mass flow of the outlet, as the engine reports it" value={g6(f?.out.mass)} unit="kg/h" by="engine" />
    </Frame>
  );
}

function EnergyCard({ f, busy }: { f: FormulationFacts | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="energy" title="Example 3. The energy balance of the tank (engine run)" busy={busy}
      runKey={`${f?.H_in ?? "-"}`} arithmetic="H_A + H_B − H_outlet; the mean of the feed temperatures weighted by the molar flows">
      <Row what="enthalpy flow of feed A" value={g6(f?.a.H_kW)} unit="kW" by="engine" />
      <Row what="enthalpy flow of feed B" value={g6(f?.b.H_kW)} unit="kW" by="engine" />
      <Row what="enthalpy flow of the outlet" value={g6(f?.out.H_kW)} unit="kW" by="engine" />
      <Row what="enthalpy flow into the boundary, as the engine reports it" value={g6(f?.H_in)} unit="kW" by="engine" />
      <Row what="enthalpy flow out of the boundary, as the engine reports it" value={g6(f?.H_out)} unit="kW" by="engine" />
      <Row what="H_A + H_B − H_outlet" value={g3(f?.energyResidualPage)} unit="kW" by="page" />
      <Row what="outlet temperature, the result of the balance" value={g6(f?.out.T)} unit="K" by="engine" />
      <Row what="mean of the feed temperatures, weighted by the molar flows" value={g6(f?.meanFeedT)} unit="K" by="page" />
    </Frame>
  );
}

/** The count of Step 5 and the two stops, on live damaged copies. */
function CountCard({ f, busy }: { f: FormulationFacts | null; busy: boolean }): JSX.Element {
  const c = f?.count ?? null;
  const entry = tutorialByName(FORMULATION_WITNESS);
  const raw = entry?.files.rawFiles ?? null;
  const [id, setId] = useStateId();
  const brk = FORMULATION_BREAKS.find((b) => b.id === id) ?? FORMULATION_BREAKS[0]!;
  const broken = useCaseFilesRun(
    raw ? () => filesToCaseFiles(FORMULATION_WITNESS, applyBreak(raw, brk as unknown as CaseBreak)) : null,
    brk.id, "choupoSolve", { failure: "the damaged copy stops the engine with its message" });
  const stopText = refusalOf(broken.log);
  return (
    <Box p="xs" style={CARD} data-card="count">
      <Title order={5}>Example 4. The count of the tank, and what the engine rejects</Title>
      <OriginMark of="page" arithmetic="N_var = (S + 1)(N_c + 2); N_eq = N_c + 2; N_spec = N_var − N_eq; S is the number of inlets the unit reports, N_c the components of the outlet"
        note="the count is the page's, written for a tank without reaction, split or duty" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="count">
          <Table.Thead><Table.Tr><Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>number of</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr><Table.Td>feeds, S</Table.Td><Table.Td>{c ? c.S : "—"}</Table.Td><Table.Td>engine</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>components, N_c</Table.Td><Table.Td>{c ? c.Nc : "—"}</Table.Td><Table.Td>engine</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>variables of one stream, N_c + 2</Table.Td><Table.Td>{c ? c.perStream : "—"}</Table.Td><Table.Td>page</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>variables of the boundary, N_var</Table.Td><Table.Td>{c ? c.variables : "—"}</Table.Td><Table.Td>page</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>independent equations, N_eq</Table.Td><Table.Td>{c ? c.equations : "—"}</Table.Td><Table.Td>page</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>numbers to be given, N_spec</Table.Td><Table.Td>{c ? c.specs : "—"}</Table.Td><Table.Td>page</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>numbers the two feed files give, S (N_c + 2)</Table.Td><Table.Td>{c ? c.feedNumbers : "—"}</Table.Td><Table.Td>page</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      <Group gap={6} mt="xs" wrap="wrap" data-breaks="">
        {FORMULATION_BREAKS.map((b) => (
          <button key={b.id} type="button" data-break={b.id} aria-pressed={b.id === brk.id}
            onClick={() => setId(b.id)}
            style={{ cursor: "pointer", fontWeight: b.id === brk.id ? 700 : 400 }}>{b.label}</button>
        ))}
      </Group>
      <OriginMark of="engine" run={liveRun(broken.busy, `break:${brk.id}`, ["damaged copy"])}
        note="the text below is what the engine printed on a damaged copy of the case" />
      {busy && <Text size="xs" c="dimmed">solving the tank</Text>}
      <Text size="xs" ff="monospace" data-stop-text="" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
        {stopText ?? (broken.busy ? "running the damaged copy" : "the run printed no error")}
      </Text>
    </Box>
  );
}

const useStateId = (): [string, (s: string) => void] => useState<string>(FORMULATION_BREAKS[0]!.id);

function ClosureCard({ f, busy }: { f: FormulationFacts | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="closure" title="Example 5. The closure of the tank (engine run)" busy={busy}
      runKey={`${f?.massReportClosurePct ?? "-"}`} arithmetic="the outlet over the feeds, per cent, for the mass; H_A + H_B − H_outlet for the energy">
      <Row what="mass closure, the engine's report" value={g6(f?.massReportClosurePct)} unit="%" by="engine" />
      <Row what="mass closure, outlet over feeds" value={g6(f?.massClosurePct)} unit="%" by="page" />
      {(f?.massReport ?? []).map((r) => (
        <Row key={r.component} what={`${r.component}: in, as the report prints it`} value={g6(r.inKgH)} unit="kg/h" by="engine" />
      ))}
      {(f?.elements ?? []).map((e) => (
        <Row key={e.element} what={`element ${e.element}: closure, as the report prints it`} value={g6(e.closurePct)} unit="%" by="engine" />
      ))}
      <Row what="energy: enthalpy in less out, the engine's boundary" value={g3(f && f.H_in !== null && f.H_out !== null ? f.H_in - f.H_out : null)} unit="kW" by="page" />
      <Row what="residual the engine prints for the boundary" value={g3(f?.energyResidualEngine)} unit="kW" by="engine" />
    </Frame>
  );
}

function VariantsTable(): JSX.Element {
  const label = (id: string): string => METHOD_TOOLS.find((m) => m.id === id)?.label ?? id;
  return (
    <Box p="xs" style={CARD} data-card="variants">
      <OriginMark of="page" note="the division and the remark on each variant are the page's, written from the balances" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="variants" style={{ minWidth: 560 }}>
          <Table.Thead><Table.Tr>
            <Table.Th>variant</Table.Th><Table.Th>what it changes in the balances</Table.Th><Table.Th>chapter</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {FORMULATION_VARIANTS.map((v) => (
              <Table.Tr key={v.id} data-variant={v.id}>
                <Table.Td style={{ verticalAlign: "top" }}>{v.variant}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}>{v.changes}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}>
                  {v.chapters.length > 0 ? v.chapters.map((c) => label(c)).join(", ") : v.where}
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

// ---- the problems: statement, then the worked solution, apart and folded -----------

const f1 = (v: number): string => v.toFixed(1);
const f2 = (v: number): string => v.toFixed(2);
const f4 = (v: number): string => v.toFixed(4);

/** The worked solution of each problem, as lines; exported so a test reads the numbers. */
export function problemSolutions(): Readonly<Record<number, { lines: string[]; error: string }>> {
  const Q = FORMULATION_PROBLEM;
  const m = solveMix(), k = solveCount(), c = solveClosure();
  return {
    1: {
      lines: [
        `Total: ${Q.a.F} + ${Q.b.F} = ${m.F} kmol/h.`,
        `Light component: ${Q.a.F} × ${Q.a.x} + ${Q.b.F} × ${Q.b.x} = ${f1(m.lightA)} + ${f1(m.lightB)} = ${f1(m.light)} kmol/h.`,
        `Outlet composition: ${f1(m.light)} / ${m.F} = ${f4(m.x)}.`,
        `On a basis of 100 kmol of outlet every flow is multiplied by 100 / ${m.F} = ${f4(m.scale)}: feed A ${f1(m.fA)} kmol, feed B ${f1(m.fB)} kmol, light component ${f1(m.x * 100)} kmol; the composition is unchanged.`,
      ],
      error: "Averaging the two compositions, (0.2 + 0.6) / 2, ignores the flows: the feed with three times the flow "
        + `weighs three times as much, and the outlet is ${f4(m.x)}, not 0.4.`,
    },
    2: {
      lines: [
        `Each stream has N_c + 2 = ${k.count.perStream} variables; four streams (${Q.tank.S} feeds and the outlet) give N_var = ${k.count.variables}.`,
        `Equations: ${Q.tank.Nc} component balances, the energy balance and the pressure rule, N_eq = ${k.count.equations}.`,
        `N_spec = ${k.count.variables} − ${k.count.equations} = ${k.count.specs}: exactly the ${Q.tank.S} feeds, ${Q.tank.S} × ${k.count.perStream}.`,
        `The proposal gives ${k.proposal} numbers, one more than ${k.count.specs}.  ${k.verdict}.`,
      ],
      error: "Counting the outlet flow as a specification that is not tied to the feeds forgets that the total balance "
        + "already fixes it; the problem is then over-posed, not better posed.",
    },
    3: {
      lines: [
        `Total: in ${Q.report.f1} + ${Q.report.f2} = ${c.inTotal} kmol/h, out ${c.outTotal} kmol/h: closure ${f2(c.closureTotal)} %.`,
        `Component A: in ${f1(c.inA)} kmol/h, out ${Q.report.out} × ${Q.report.xOut} = ${f1(c.outA)} kmol/h: closure ${f1(c.closureA)} %.`,
        `Component B: in ${f1(c.inB)} kmol/h, out ${f1(c.outB)} kmol/h: closure ${f1(c.closureB)} %.`,
        "The total closes and the components do not. Once the total closes, the residual of B is the opposite of the residual of A, so the report gives ONE independent equation on the compositions.",
        `With the flows exact and ONE composition wrong there are three single corrections: the outlet, x_A = ${f1(c.inA)} / ${Q.report.out} = ${f4(c.xOutCorrect)}; feed 1, x_A = (${f1(c.outA)} - ${Q.report.f2} × ${Q.report.x2}) / ${Q.report.f1} = ${f4(c.x1Correct)}; or feed 2, x_A = (${f1(c.outA)} - ${Q.report.f1} × ${Q.report.x1}) / ${Q.report.f2} = ${f4(c.x2Correct)}. All three are physically admissible.`,
        "The closure does not choose among them (and a closing total does not prove the flows exact). What identifies the faulty analysis is information that is independent of this balance: repeat one analysis with an independent method (if it confirms the original value, two candidates remain, so plan the second repetition), or compare with another balance or meter on the same streams. Fault diagnosis, Balance residuals, treats this redundancy, and data reconciliation uses it.",
      ],
      error: "A closure of the total flow alone would have passed this report: the error is in a composition and moves "
        + "matter from one component to the other without changing the total. Naming the outlet as the wrong figure from "
        + "the closure alone is a choice, not a result.",
    },
  };
}

function Problems(): JSX.Element {
  const sol = problemSolutions();
  return (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["page", "assumption"]}
        assumed={<>a tank without reaction, split or duty; the states of each statement; no heat of mixing is asked for</>}
        arithmetic="the balances of the steps above, evaluated on the numbers of each statement"
        note="the problems are on states that appear nowhere else in the chapter; their solutions are the page's arithmetic" />
      {FORMULATION_PROBLEMS.map((p) => (
        <Box key={p.n} p="xs" style={CARD} data-problem={p.n}>
          <Title order={5}>Problem {p.n}. {p.title}</Title>
          <Text size="sm" mt={4} data-problem-statement="">{p.statement}</Text>
          <details data-problem-solution="" style={{ marginTop: 6 }}>
            <summary style={{ cursor: "pointer", fontSize: "var(--mantine-font-size-sm)" }}>Worked solution</summary>
            <Stack gap={2} mt={4}>
              {sol[p.n]!.lines.map((l) => <Text key={l} size="sm">{l}</Text>)}
              <Text size="sm" c="dimmed">Where it goes wrong. {sol[p.n]!.error}</Text>
            </Stack>
          </details>
        </Box>
      ))}
    </Stack>
  );
}

// ---- the chapter ---------------------------------------------------------------

/** The sections of the chapter, as data; exported so a test reads the table of contents. */
export function formulationBlocks(parts: {
  figure: React.ReactNode; streams: React.ReactNode; balances: React.ReactNode; energy: React.ReactNode;
  count: React.ReactNode; closure: React.ReactNode; variants: React.ReactNode; problems: React.ReactNode;
}): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: FORMULATION_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("boundary", 1, bench(parts.figure)),
    section("streams", 2, bench(parts.streams)),
    section("balances", 3, bench(parts.balances)),
    section("energy", 4, bench(parts.energy)),
    section("count", 5, bench(parts.count)),
    section("closure", 6, bench(parts.closure)),
    section("variants", 7, bench(parts.variants)),
    { id: "problems", title: "Problems", pieces: [bench(parts.problems)] },
  ];
}

export function ProcessFormulationTool({ result }: { result?: RunResult | null } = {}): JSX.Element {
  const run = useMethodRun(result === undefined ? FORMULATION_WITNESS : null, NO_OVERRIDES, "", "choupoSolve");
  const res = result === undefined ? run.result : result;
  const f = formulationFacts(res);
  const busy = result === undefined && run.busy;

  const figure = (
    <Stack gap="xs" data-card="formulation-figure" data-figure-bench="">
      <FormulationFigure f={f} />
      <Group gap={8} wrap="wrap">
        <Text size="xs" c="dimmed" data-figure-caption="">
          One tank as a system: two feeds and one outlet cross the boundary.  Flows in kmol/h, temperatures in K,
          compositions as mole fractions.  The numbers are those of the engine's run of the case, an ideal liquid
          mixture of water and ethanol.
        </Text>
        <OriginMark of="engine" run={liveRun(busy, `figure:${f?.out.F ?? "-"}`)} />
      </Group>
      {result === undefined && run.err && <Text size="xs" c="red" ff="monospace">{run.err}</Text>}
    </Stack>
  );

  const doc: LessonDoc = {
    form: "handbook",
    title: "Process formulation",
    question: FORMULATION_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Tank with two feeds: {g4(f?.a.F)} kmol/h at {g4(f?.a.T)} K and {g4(f?.b.F)} kmol/h at {g4(f?.b.T)} K
          return {g4(f?.out.F)} kmol/h at {g4(f?.out.T)} K, with the mass closing at {g6(f?.massReportClosurePct)} %.
        </Text>
        <OriginMark of="engine" run={liveRun(busy, `open:${f?.out.F ?? "-"}`)} />
      </Group>
    ),
    steps: FORMULATION_STEPS,
    quiz: [],
    limits: FORMULATION_LIMITS,
    blocks: formulationBlocks({
      figure,
      streams: <StreamsCard f={f} busy={busy} />,
      balances: <BalanceCard f={f} busy={busy} />,
      energy: <EnergyCard f={f} busy={busy} />,
      count: <CountCard f={f} busy={busy} />,
      closure: <ClosureCard f={f} busy={busy} />,
      variants: <VariantsTable />,
      problems: <Problems />,
    }),
  };
  return <LessonDocument tool="process-formulation" doc={doc} />;
}

export default ProcessFormulationTool;
