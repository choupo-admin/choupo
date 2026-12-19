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
  PhasesInContactTool -- the chapter "Phases in contact", the entry chapter of
  the sub-branch "Phase equilibrium" of Thermodynamics (tool id
  `phases-in-contact`; BACKLOG C747, design docs/design/c747-entry-chapters.md
  P4 with the move M4), in the handbook form (lessonDocument.tsx).

  THE TASK, in one sentence: say what two phases in contact share, how many
  variables are then free, and read the partial pressure, the K-value, the
  bubble point, the dew point and the tie line of an ideal binary.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Two live runs (the chapter's
  facts module names them).  The partial pressures, the K-values formed from
  two mole fractions, the lever rule, the count C - Pi + 2 and the three
  problems are the page's declared arithmetic, marked so.  No vapour pressure is
  evaluated and none is multiplied by a composition.
\*---------------------------------------------------------------------------*/

import { Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { METHOD_TOOLS } from "./registry.js";
import { waterFacts, type WaterFacts } from "./gibbsChemicalPotentialFacts.js";
import {
  PHASES_LIMITS, PHASES_OPENING, PHASES_PROBLEMS, PHASES_PROBLEM_DATA, PHASES_STEPS, PHASES_VARIANTS,
} from "./phasesInContactLesson.js";
import {
  FEED_BENZENE, PHASES_CASE, PHASES_WATER_CASE, RULE_ROWS, STATE_LABEL, STATE_OPS, binaryStates, freeVariables, kValues,
  leverFraction, partials, solveDalton, solveK, solveRule, type BinaryState, type StateOp,
} from "./phasesInContactFacts.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";

export const PHASES_THEORY_LABEL = "sec:phases-in-contact";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
export const g4 = sig(4), g6 = sig(6);
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
type States = Record<StateOp, BinaryState> | null;

function liveRun(c: string, busy: boolean, key: string): EngineRun { return { mode: "live", case: c, busy, runKey: key }; }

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

function Frame({ id, title, run, busy, arithmetic, children }: {
  id: string; title: string; run: string; busy: boolean; arithmetic: string; children: React.ReactNode;
}): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Title order={5}>{title}</Title>
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">running the case</Text></Group>}
      <OriginMark of="engine" run={liveRun(run, busy, id)} note="the values marked engine are results of the run" />
      <OriginMark of="page" arithmetic={arithmetic} note="every product, sum and quotient marked page is the page's arithmetic on the engine's numbers" />
      <Box style={SCROLL}><Table withTableBorder withColumnBorders fz="xs" data-table={id}>{HEAD}<Table.Tbody>{children}</Table.Tbody></Table></Box>
    </Box>
  );
}

// ---- the figure: temperature against the benzene mole fraction -----------------------

const FIG = { w: 720, h: 320, l: 64, r: 16, t: 20, b: 44 } as const;

/** The three states of the run on the temperature-composition plane: the two curves through the engine's points and the tie line of the middle one. */
export function BinaryFigure({ s }: { s: States }): JSX.Element {
  const ink = "currentColor";
  const t = { fontSize: 11, fill: ink } as const;
  const T0 = 363, T1 = 374;
  const x = (c: number): number => FIG.l + c * (FIG.w - FIG.l - FIG.r);
  const y = (T: number): number => FIG.h - FIG.b - ((T - T0) / (T1 - T0)) * (FIG.h - FIG.b - FIG.t);
  const liquid = s ? STATE_OPS.map((n) => ({ c: s[n].xB, T: s[n].T })).sort((a, b) => a.T - b.T) : [];
  const vapour = s ? STATE_OPS.map((n) => ({ c: s[n].yB, T: s[n].T })).sort((a, b) => a.T - b.T) : [];
  const line = (p: { c: number; T: number }[]): string => p.map((q) => `${x(q.c).toFixed(1)},${y(q.T).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${FIG.w} ${FIG.h}`} width="100%" style={{ maxWidth: FIG.w, display: "block" }} role="img"
      aria-label="Temperature against the benzene mole fraction at 101325 pascal: the liquid curve through the bubble, half-vaporised and dew states, the vapour curve beside it, and the tie line of the half-vaporised state">
      <rect x={FIG.l} y={FIG.t} width={FIG.w - FIG.l - FIG.r} height={FIG.h - FIG.b - FIG.t} fill="none" stroke={ink} strokeWidth={0.6} />
      {[0, 0.25, 0.5, 0.75, 1].map((c) => (
        <g key={c}><line x1={x(c)} x2={x(c)} y1={FIG.h - FIG.b} y2={FIG.h - FIG.b + 3} stroke={ink} /><text x={x(c)} y={FIG.h - FIG.b + 15} textAnchor="middle" {...t}>{c}</text></g>
      ))}
      {[364, 366, 368, 370, 372].map((T) => (
        <g key={T}><line x1={FIG.l - 3} x2={FIG.l} y1={y(T)} y2={y(T)} stroke={ink} /><text x={FIG.l - 6} y={y(T) + 4} textAnchor="end" {...t}>{T}</text></g>
      ))}
      <text x={FIG.w / 2} y={FIG.h - 6} textAnchor="middle" {...t}>mole fraction of benzene (liquid x, vapour y)</text>
      <text x={12} y={FIG.h / 2} {...t} transform={`rotate(-90 12 ${FIG.h / 2})`} textAnchor="middle">temperature, K</text>
      {s && (
        <g>
          <polyline points={line(liquid)} fill="none" stroke={ink} strokeWidth={1.6} />
          <polyline points={line(vapour)} fill="none" stroke={ink} strokeWidth={1.2} strokeDasharray="5 3" />
          <line x1={x(s.between.xB)} x2={x(s.between.yB)} y1={y(s.between.T)} y2={y(s.between.T)} stroke={ink} strokeWidth={1} strokeDasharray="2 3" />
          {STATE_OPS.map((n) => (<g key={n}><circle cx={x(s[n].xB)} cy={y(s[n].T)} r={3.5} fill={ink} /><circle cx={x(s[n].yB)} cy={y(s[n].T)} r={3.5} fill="none" stroke={ink} strokeWidth={1.4} /></g>))}
          <text x={x(s.bubble.xB) - 8} y={y(s.bubble.T) - 8} textAnchor="end" {...t}>bubble point {g6(s.bubble.T)} K</text>
          <text x={x(s.dew.yB) + 8} y={y(s.dew.T) + 14} {...t}>dew point {g6(s.dew.T)} K</text>
          <text x={(x(s.between.xB) + x(s.between.yB)) / 2} y={y(s.between.T) - 6} textAnchor="middle" {...t}>tie line at {g6(s.between.T)} K</text>
        </g>
      )}
    </svg>
  );
}

// ---- the cards -----------------------------------------------------------------------

function WaterCard({ w, busy }: { w: WaterFacts | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="water" title="Example 1. One substance, two phases, one Gibbs energy (engine run)" run={PHASES_WATER_CASE} busy={busy}
      arithmetic="the fugacity of each phase as the fugacity coefficient times the pressure, and the differences of the two phases">
      <Row what="temperature of both states" value={g4(w?.liquid.T)} unit="K" by="engine" />
      <Row what="pressure of both states" value={g6(w?.liquid.p)} unit="Pa" by="engine" />
      <Row what="Gibbs energy of the liquid" value={g6(w?.liquid.g)} unit="J/kg" by="engine" />
      <Row what="Gibbs energy of the vapour" value={g6(w?.vapour.g)} unit="J/kg" by="engine" />
      <Row what="fugacity coefficient of the liquid" value={g6(w?.liquid.phi)} unit="-" by="engine" />
      <Row what="fugacity coefficient of the vapour" value={g6(w?.vapour.phi)} unit="-" by="engine" />
      <Row what="fugacity of the liquid, phi p" value={g6(w?.fLiquid)} unit="Pa" by="page" />
      <Row what="fugacity of the vapour, phi p" value={g6(w?.fVapour)} unit="Pa" by="page" />
    </Frame>
  );
}

function RuleCard(): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card="rule">
      <OriginMark of="page" arithmetic="C minus Pi plus 2 for the number of components and of phases of each row; the components and the phases are the page's declarations" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="rule" style={{ minWidth: 520 }}>
          <Table.Thead><Table.Tr><Table.Th>system</Table.Th><Table.Th>C</Table.Th><Table.Th>phases</Table.Th><Table.Th>free</Table.Th><Table.Th>which</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {RULE_ROWS.map((r) => (
              <Table.Tr key={r.id} data-rule-row={r.id}>
                <Table.Td>{r.what}</Table.Td><Table.Td>{r.C}</Table.Td><Table.Td>{r.Pi}</Table.Td>
                <Table.Td data-number-of="page">{freeVariables(r.C, r.Pi)}</Table.Td><Table.Td>{r.free}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

function StatesCard({ s, busy }: { s: States; busy: boolean }): JSX.Element {
  return (
    <Frame id="states" title="Example 3. Three states of one liquid at 101325 Pa (engine run)" run={PHASES_CASE} busy={busy}
      arithmetic="no arithmetic: the temperature, the vapour fraction and the two benzene mole fractions of each state are the flash's own">
      {STATE_OPS.flatMap((n) => [
        <Row key={`${n}T`} what={`${STATE_LABEL[n]}: temperature`} value={g6(s?.[n].T)} unit="K" by="engine" />,
        <Row key={`${n}x`} what={`${n}: benzene in the liquid`} value={g6(s?.[n].xB)} unit="mol/mol" by="engine" />,
        <Row key={`${n}y`} what={`${n}: benzene in the vapour`} value={g6(s?.[n].yB)} unit="mol/mol" by="engine" />,
      ])}
    </Frame>
  );
}

function PartialCard({ s, busy }: { s: States; busy: boolean }): JSX.Element {
  return (
    <Frame id="partial" title="Example 2. The partial pressures and the K-values of the three states (engine run)" run={PHASES_CASE} busy={busy}
      arithmetic="the vapour mole fraction times the pressure for each component, their sum, and the ratio of the vapour to the liquid mole fraction for each component">
      {STATE_OPS.flatMap((n) => {
        const p = s ? partials(s[n]) : null, k = s ? kValues(s[n]) : null;
        return [
          <Row key={`${n}pb`} what={`${n}: partial pressure of benzene`} value={g6(p?.benzene)} unit="Pa" by="page" />,
          <Row key={`${n}pt`} what={`${n}: partial pressure of toluene`} value={g6(p?.toluene)} unit="Pa" by="page" />,
          <Row key={`${n}ps`} what={`${n}: their sum`} value={g6(p?.sum)} unit="Pa" by="page" />,
          <Row key={`${n}kb`} what={`${n}: K-value of benzene`} value={g4(k?.benzene)} unit="-" by="page" />,
          <Row key={`${n}kt`} what={`${n}: K-value of toluene`} value={g4(k?.toluene)} unit="-" by="page" />,
        ];
      })}
    </Frame>
  );
}

function LeverCard({ s, busy }: { s: States; busy: boolean }): JSX.Element {
  return (
    <Frame id="lever" title="Example 4. The lever rule on the tie line of the half-vaporised state (engine run)" run={PHASES_CASE} busy={busy}
      arithmetic="the feed composition less the liquid composition, over the vapour composition less the liquid composition">
      <Row what="benzene in the feed (the case's declaration)" value={g6(FEED_BENZENE)} unit="mol/mol" by="page" />
      <Row what="benzene in the liquid" value={g6(s?.between.xB)} unit="mol/mol" by="engine" />
      <Row what="benzene in the vapour" value={g6(s?.between.yB)} unit="mol/mol" by="engine" />
      <Row what="vapour fraction asked of the flash" value={g6(s?.between.vf)} unit="-" by="engine" />
      <Row what="vapour fraction by the lever rule" value={g6(s ? leverFraction(s.between) : null)} unit="-" by="page" />
    </Frame>
  );
}

function VariantsTable(): JSX.Element {
  const label = (id: string): string => METHOD_TOOLS.find((m) => m.id === id)?.label ?? id;
  return (
    <Box p="xs" style={CARD} data-card="variants">
      <OriginMark of="page" note="the division and the remark on each case are the page's, written from the chapter" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="variants" style={{ minWidth: 560 }}>
          <Table.Thead><Table.Tr><Table.Th>question</Table.Th><Table.Th>what changes</Table.Th><Table.Th>chapter</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {PHASES_VARIANTS.map((v) => (
              <Table.Tr key={v.id} data-variant={v.id}>
                <Table.Td style={{ verticalAlign: "top" }}>{v.question}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}>{v.answer}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}>{v.chapters.length > 0 ? v.chapters.map((c) => label(c)).join(", ") : v.where}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

// ---- the problems ---------------------------------------------------------------------

const f1 = (v: number): string => v.toFixed(1);
const f2 = (v: number): string => v.toFixed(2);

/** The worked solution of each problem, as lines; exported so a test reads the numbers. */
export function problemSolutions(): Readonly<Record<number, { lines: string[]; error: string }>> {
  const R = PHASES_PROBLEM_DATA;
  const F = solveRule(), d = solveDalton(), k = solveK();
  return {
    1: {
      lines: [
        `F = C − Π + 2: (a) ${R.rule.cases[0]!.C} − ${R.rule.cases[0]!.Pi} + 2 = ${F[0]!.F}; (b) ${R.rule.cases[1]!.C} − ${R.rule.cases[1]!.Pi} + 2 = ${F[1]!.F}; (c) ${R.rule.cases[2]!.C} − ${R.rule.cases[2]!.Pi} + 2 = ${F[2]!.F}.`,
        "In (c) nothing is free: three phases of a pure substance coexist at one temperature and one pressure only, the triple point.",
      ],
      error: "Counting the phases of a pure substance as if each added a free variable gives the opposite trend: each added phase takes one away.",
    },
    2: {
      lines: [
        `p_i = y_i P: ${R.dalton.y.map((y, i) => `${y} × ${R.dalton.P} = ${d.p[i]!.toFixed(0)} Pa`).join("; ")}.`,
        `Their sum is ${d.sum.toFixed(0)} Pa, the total pressure: the mole fractions add up to one.`,
      ],
      error: "Using the mole fraction of the liquid instead of the vapour gives the partial pressure of the liquid's composition, not of the vapour in contact with it.",
    },
    3: {
      lines: [
        `Trial terms y_i = K_i x_i: ${R.k.K.map((K, i) => `${K} × ${R.k.x[i]!} = ${f2(k.y[i]!)}`).join("; ")}.`,
        `The corresponding pressures y_i P: ${k.p.map((p) => `${f1(p)} Pa`).join(" and ")}; they add to ${f2(k.sumY)} P, not to P.`,
        `The sum of the K_i x_i is ${f2(k.sumY)}, below one: these terms are trial compositions, not the mole fractions of an equilibrium vapour at P (no such vapour exists with these fractions). The liquid is not yet at its bubble point at this temperature; at the bubble point the sum is one.`,
      ],
      error: "Normalising the vapour mole fractions to one hides the information: the sum of K_i x_i is the test of whether the liquid is below, at or above its bubble point.",
    },
  };
}

function Problems(): JSX.Element {
  const sol = problemSolutions();
  return (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["page", "assumption"]}
        assumed={<>an ideal mixture at equilibrium; the K-values of each statement held constant</>}
        arithmetic="the phase rule, the partial pressure and the K-value of Steps 3 and 4, evaluated on the numbers of each statement"
        note="the problems are on states that appear nowhere else in the chapter; their solutions are the page's arithmetic" />
      {PHASES_PROBLEMS.map((p) => (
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

// ---- the chapter ------------------------------------------------------------------------

/** The sections of the chapter, as data; exported so a test reads the table of contents. */
export function phasesBlocks(parts: {
  water: React.ReactNode; rule: React.ReactNode; partial: React.ReactNode; states: React.ReactNode; figure: React.ReactNode;
  lever: React.ReactNode; variants: React.ReactNode; problems: React.ReactNode;
}): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: PHASES_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("vessel", 1),
    section("share", 2, bench(parts.water)),
    section("rule", 3, bench(parts.rule)),
    section("partial", 4, bench(parts.partial)),
    section("bubble", 5, bench(parts.states), bench(parts.figure), bench(parts.lever)),
    section("divides", 6, bench(parts.variants)),
    { id: "problems", title: "Problems", pieces: [bench(parts.problems)] },
  ];
}

export interface PhasesRuns { water?: RunResult | null; states?: RunResult | null }

export function PhasesInContactTool({ results }: { results?: PhasesRuns } = {}): JSX.Element {
  const live = results === undefined;
  const waterRun = useMethodRun(live ? PHASES_WATER_CASE : null, [], "", "choupoProps");
  const stateRun = useMethodRun(live ? PHASES_CASE : null, [], "", "choupoProps");
  const w = waterFacts(live ? waterRun.result : results?.water);
  const s = binaryStates(live ? stateRun.result : results?.states);
  const busyW = live && waterRun.busy, busyS = live && stateRun.busy;

  const figure = (
    <Stack gap="xs" data-card="binary-figure" data-figure-bench="">
      <BinaryFigure s={s} />
      <Group gap={8} wrap="wrap">
        <Text size="xs" c="dimmed" data-figure-caption="">
          Temperature against the benzene mole fraction at 101325 Pa, from the three states of the engine's run.  Full line: the
          liquid; dashed: the vapour; filled circle: a liquid composition; open circle: the vapour composition at the same
          temperature; dotted segment: the tie line of the half-vaporised state.  The lines join the engine's three points
          with straight segments.
        </Text>
        <OriginMark of="engine" run={liveRun(PHASES_CASE, busyS, `fig:${s?.bubble.T ?? "-"}`)} />
      </Group>
    </Stack>
  );

  const doc: LessonDoc = {
    form: "handbook",
    title: "Phases in contact",
    question: PHASES_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          A liquid of equal parts benzene and toluene at 101325 Pa forms its first bubble at {g6(s?.bubble.T)} K and loses its last drop at {g6(s?.dew.T)} K.
        </Text>
        <OriginMark of="engine" run={liveRun(PHASES_CASE, busyS, `open:${s?.bubble.T ?? "-"}`)} />
      </Group>
    ),
    steps: PHASES_STEPS,
    quiz: [],
    limits: PHASES_LIMITS,
    blocks: phasesBlocks({
      water: <WaterCard w={w} busy={busyW} />,
      rule: <RuleCard />,
      partial: <PartialCard s={s} busy={busyS} />,
      states: <StatesCard s={s} busy={busyS} />,
      figure,
      lever: <LeverCard s={s} busy={busyS} />,
      variants: <VariantsTable />,
      problems: <Problems />,
    }),
  };
  return <LessonDocument tool="phases-in-contact" doc={doc} />;
}

export default PhasesInContactTool;
