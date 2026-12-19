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
  UnitOperationPrincipleTool -- the chapter "The principle of a unit
  operation", the entry chapter of the branch "Unit operations" (tool id
  `unit-operation-principle`; BACKLOG C747, design
  docs/design/c747-entry-chapters.md P8), in the handbook form
  (lessonDocument.tsx).

  THE TASK, in one sentence: take one feed to three separators and read what
  each returns as a purity and a recovery, the separation factor each makes,
  the agent that brings it about, and the stages that repeat it.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Flows, compositions, K-values,
  the stage numbers, the two duties and the boundary heat are the engine's runs
  (three, below); every division, ratio, sum and logarithm is the page's
  arithmetic on them, marked so.  The flash and the shortcut are tutorial cases
  whose feed the page overrides to the declared one.
\*---------------------------------------------------------------------------*/

import { Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { applyDictOverride, useCaseFilesRun, useMethodRun, type DictOverride } from "../../case/methodRun.js";
import { filesToCaseFiles, tutorialByName } from "../../cases/tutorials.js";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { ChapterRefs } from "./ChapterRefs.js";
import {
  PRINCIPLE_LIMITS, PRINCIPLE_OPENING, PRINCIPLE_PROBLEMS, PRINCIPLE_STEPS, PRINCIPLE_VARIANTS,
  PRINCIPLE_PROBLEM_DATA,
} from "./unitOperationPrincipleLesson.js";
import {
  HEAVY, LIGHT, PRINCIPLE_UNIT, PRINCIPLE_WITNESS, dutyBalance, methodFacts, minimumStages,
  relativeVolatilityOfFlash, solveRecovery, solveStage, solveStages, type MethodFacts, type PrincipleMethod,
  type PrincipleRuns,
} from "./unitOperationPrincipleFacts.js";

export const PRINCIPLE_THEORY_LABEL = "sec:unit-operation-principle";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "\u2014";
export const g3 = sig(3), g4 = sig(4), g6 = sig(6);
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

/** The declared feed of the chapter: the shipped one of the rigorous column's case. */
export const DECLARED_FEED = { benzene_kmol_h: 50, toluene_kmol_h: 50, T_K: 370, P_Pa: 101325 } as const;

/** The overrides that bring the flash case to the declared feed (the flash pressure is on one line with its
 *  temperature in flowsheetDict, so that line is edited by the page, not overridden by key). */
export const FLASH_FEED_OVERRIDES: readonly DictOverride[] = [
  { file: "0/feed", key: "benzene", value: DECLARED_FEED.benzene_kmol_h, unit: "kmol/h" },
  { file: "0/feed", key: "toluene", value: DECLARED_FEED.toluene_kmol_h, unit: "kmol/h" },
  { file: "0/feed", key: "T", value: DECLARED_FEED.T_K, unit: "K" },
  { file: "0/feed", key: "P", value: DECLARED_FEED.P_Pa, unit: "Pa" },
];
export const FLASH_PRESSURE_EDIT = { file: "system/flowsheetDict", find: "P 1.0 bar;", replace: `P ${DECLARED_FEED.P_Pa} Pa;` } as const;
export const SHORTCUT_FEED_OVERRIDES: readonly DictOverride[] = [
  { file: "0/feed", key: "T", value: DECLARED_FEED.T_K, unit: "K" },
];

/** The flash case with the declared feed: the key overrides, then the one line of the flash pressure. */
export function flashFiles(): ReturnType<typeof filesToCaseFiles> | null {
  const raw = tutorialByName(PRINCIPLE_WITNESS.flash)?.files.rawFiles;
  if (!raw) return null;
  const out: { [rel: string]: string } = { ...raw };
  for (const o of FLASH_FEED_OVERRIDES) out[o.file] = applyDictOverride(out[o.file]!, o);
  const e = FLASH_PRESSURE_EDIT;
  if (!out[e.file]!.includes(e.find)) throw new Error(`override: '${e.find}' not found in ${e.file}`);
  out[e.file] = out[e.file]!.replace(e.find, e.replace);
  return filesToCaseFiles(PRINCIPLE_WITNESS.flash, out);
}

function liveRun(method: PrincipleMethod, busy: boolean, key: string): EngineRun {
  return { mode: "live", case: PRINCIPLE_WITNESS[method], busy, runKey: key };
}

// ---- the figure: one feed, a separator, two products -----------------------------------

/** The system of the chapter: the feed of the three runs and the two products of a generic separator. */
export function PrincipleFigure({ f }: { f: MethodFacts | null }): JSX.Element {
  const ink = "currentColor";
  const t = { fontSize: 11, fill: ink } as const;
  const tv = { fontSize: 10.5, fill: ink } as const;
  return (
    <svg viewBox="0 0 760 250" width="100%" style={{ maxWidth: 760, display: "block" }} role="img"
      aria-label="One feed enters a separator inside a dashed boundary; a top product and a bottom product leave, with a separating agent, energy or a material, acting on the separator">
      <defs>
        <marker id="up-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
          <path d="M0,0 L7,3.5 L0,7 z" fill={ink} />
        </marker>
      </defs>
      <rect x={200} y={14} width={340} height={222} fill="none" stroke={ink} strokeWidth={1} strokeDasharray="6 4" />
      <text x={208} y={30} {...tv}>boundary of the separation</text>
      <rect x={300} y={70} width={140} height={110} rx={10} fill="none" stroke={ink} strokeWidth={1.6} />
      <text x={370} y={122} textAnchor="middle" {...t}>separator</text>
      <text x={370} y={138} textAnchor="middle" {...tv}>flash, column, ...</text>
      <line x1={20} y1={125} x2={298} y2={125} stroke={ink} strokeWidth={1.4} markerEnd="url(#up-arrow)" />
      <text x={24} y={64} {...t} fontWeight={700}>Feed</text>
      <text x={24} y={80} {...tv}>F = {g4(f?.feed.F)} kmol/h</text>
      <text x={24} y={95} {...tv}>T = {g4(f?.feed.T)} K, P = {g6(f?.feed.P)} Pa</text>
      <text x={24} y={110} {...tv}>z = {g3(f?.feed.z_light)} {LIGHT}, {g3(f?.feed.z_heavy)} {HEAVY}</text>
      <line x1={400} y1={68} x2={738} y2={40} stroke={ink} strokeWidth={1.4} markerEnd="url(#up-arrow)" />
      <text x={560} y={28} {...t} fontWeight={700}>Top product</text>
      <text x={560} y={58} {...tv}>rich in {LIGHT}, the more volatile</text>
      <line x1={400} y1={182} x2={738} y2={214} stroke={ink} strokeWidth={1.4} markerEnd="url(#up-arrow)" />
      <text x={560} y={206} {...t} fontWeight={700}>Bottom product</text>
      <text x={560} y={236} {...tv}>rich in {HEAVY}</text>
      <text x={208} y={226} {...tv}>separating agent: energy, or a material added to the system</text>
    </svg>
  );
}

// ---- the tables ---------------------------------------------------------------------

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

function Frame({ id, title, busy, method, runKey, arithmetic, children }: {
  id: string; title: string; busy: boolean; method: PrincipleMethod; runKey: string; arithmetic: string; children: React.ReactNode;
}): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Title order={5}>{title}</Title>
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">solving the case</Text></Group>}
      <OriginMark of="engine" run={liveRun(method, busy, `${id}:${runKey}`)}
        note="flows, compositions, K-values, stage counts and duties are the stream rows and unit values of the run" />
      <OriginMark of="page" arithmetic={arithmetic}
        note="every division, ratio, sum and logarithm below is the page's arithmetic on the engine's numbers" />
      <Box style={SCROLL}><Table withTableBorder withColumnBorders fz="xs" data-table={id}>{HEAD}<Table.Tbody>{children}</Table.Tbody></Table></Box>
    </Box>
  );
}

const METHODS: readonly PrincipleMethod[] = ["flash", "shortcut", "column"];

/** Step 1: the feed once, then the purity and the recovery of the two products of each separator. */
function ProductsCard({ facts, busy }: { facts: { [K in PrincipleMethod]: MethodFacts | null }; busy: boolean }): JSX.Element {
  const feed = facts.column?.feed ?? facts.flash?.feed ?? facts.shortcut?.feed ?? null;
  return (
    <Box p="xs" style={CARD} data-card="products">
      <Title order={5}>Example 1. One feed, three separators (engine runs)</Title>
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">solving the three cases</Text></Group>}
      {METHODS.map((m) => (
        <OriginMark key={m} of="engine" run={liveRun(m, busy, `products:${facts[m]?.top.F ?? "-"}`)}
          note={`${PRINCIPLE_UNIT[m].label}: the stream rows of the run`} />
      ))}
      <OriginMark of="page" arithmetic="purity: the mole fraction of the product; recovery: the flow of the component in the product divided by its flow in the feed"
        note="the recovery is a division of two engine flows" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="products" style={{ minWidth: 560 }}>
          <Table.Thead><Table.Tr>
            <Table.Th>quantity</Table.Th>{METHODS.map((m) => <Table.Th key={m}>{PRINCIPLE_UNIT[m].label}</Table.Th>)}
            <Table.Th>unit</Table.Th><Table.Th>number of</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr data-number-of="engine"><Table.Td>feed flow</Table.Td>{METHODS.map((m) => <Table.Td key={m} style={{ textAlign: "right" }}>{g4(facts[m]?.feed.F)}</Table.Td>)}<Table.Td>kmol/h</Table.Td><Table.Td>engine</Table.Td></Table.Tr>
            <Table.Tr data-number-of="engine"><Table.Td>feed temperature</Table.Td>{METHODS.map((m) => <Table.Td key={m} style={{ textAlign: "right" }}>{g4(facts[m]?.feed.T)}</Table.Td>)}<Table.Td>K</Table.Td><Table.Td>engine</Table.Td></Table.Tr>
            <Table.Tr data-number-of="engine"><Table.Td>{LIGHT} in the feed</Table.Td>{METHODS.map((m) => <Table.Td key={m} style={{ textAlign: "right" }}>{g4(facts[m]?.feed.z_light)}</Table.Td>)}<Table.Td>mole fraction</Table.Td><Table.Td>engine</Table.Td></Table.Tr>
            <Table.Tr data-number-of="engine"><Table.Td>top product flow</Table.Td>{METHODS.map((m) => <Table.Td key={m} style={{ textAlign: "right" }}>{g4(facts[m]?.top.F)}</Table.Td>)}<Table.Td>kmol/h</Table.Td><Table.Td>engine</Table.Td></Table.Tr>
            <Table.Tr data-number-of="engine"><Table.Td>purity of {LIGHT} in the top product</Table.Td>{METHODS.map((m) => <Table.Td key={m} style={{ textAlign: "right" }}>{g4(facts[m]?.purityTop)}</Table.Td>)}<Table.Td>mole fraction</Table.Td><Table.Td>engine</Table.Td></Table.Tr>
            <Table.Tr data-number-of="page"><Table.Td>recovery of {LIGHT} in the top product</Table.Td>{METHODS.map((m) => <Table.Td key={m} style={{ textAlign: "right" }}>{g4(facts[m]?.recoveryTop)}</Table.Td>)}<Table.Td>-</Table.Td><Table.Td>page</Table.Td></Table.Tr>
            <Table.Tr data-number-of="engine"><Table.Td>purity of {HEAVY} in the bottom product</Table.Td>{METHODS.map((m) => <Table.Td key={m} style={{ textAlign: "right" }}>{g4(facts[m]?.purityBottom)}</Table.Td>)}<Table.Td>mole fraction</Table.Td><Table.Td>engine</Table.Td></Table.Tr>
            <Table.Tr data-number-of="page"><Table.Td>recovery of {HEAVY} in the bottom product</Table.Td>{METHODS.map((m) => <Table.Td key={m} style={{ textAlign: "right" }}>{g4(facts[m]?.recoveryBottom)}</Table.Td>)}<Table.Td>-</Table.Td><Table.Td>page</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      {feed === null && <Text size="xs" c="dimmed">the runs have not arrived</Text>}
    </Box>
  );
}

/** Step 2: the flash, its K-values, and the separation factor formed two ways. */
function FlashCard({ f, busy }: { f: MethodFacts | null; busy: boolean }): JSX.Element {
  const alpha = relativeVolatilityOfFlash(f);
  return (
    <Frame id="flash" title="Example 2. One stage: the flash (engine run)" busy={busy} method="flash" runKey={`${f?.top.F ?? "-"}`}
      arithmetic="S = (y_L / y_H) / (x_L / x_H) from the two products; alpha = K_L / K_H from the two K-values">
      <Row what="vapour fraction of the feed" value={g6(f?.kpis["V_over_F"])} unit="-" by="engine" />
      <Row what={`K-value of ${LIGHT}`} value={g6(f?.kpis["K_benzene"])} unit="-" by="engine" />
      <Row what={`K-value of ${HEAVY}`} value={g6(f?.kpis["K_toluene"])} unit="-" by="engine" />
      <Row what={`${LIGHT} in the vapour, y`} value={g6(f?.top.x_light)} unit="mole fraction" by="engine" />
      <Row what={`${LIGHT} in the liquid, x`} value={g6(f?.bottom.x_light)} unit="mole fraction" by="engine" />
      <Row what="separation factor from the two products" value={g6(f?.separationFactor)} unit="-" by="page" />
      <Row what="ratio of the two K-values, the relative volatility" value={g6(alpha)} unit="-" by="page" />
    </Frame>
  );
}

/** Step 3: the two duties of the rigorous column and the heat that crosses its boundary. */
function DutyCard({ f, busy }: { f: MethodFacts | null; busy: boolean }): JSX.Element {
  const d = dutyBalance(f);
  return (
    <Frame id="duty" title="Example 3. Energy as the agent: the duties of the column (engine run)" busy={busy} method="column"
      runKey={`${d?.sum ?? "-"}`} arithmetic="Q_reboiler + Q_condenser">
      <Row what="reboiler duty" value={g6(d?.reboiler)} unit="kW" by="engine" />
      <Row what="condenser duty" value={g6(d?.condenser)} unit="kW" by="engine" />
      <Row what="sum of the two duties" value={g6(d?.sum)} unit="kW" by="page" />
      <Row what="heat across the boundary, as the engine reports it" value={g6(d?.boundary)} unit="kW" by="engine" />
    </Frame>
  );
}

/** The relative volatility the shortcut used, at the temperature it printed, and the stage counts of the two columns. */
function StageCard({ s, c, fl, busy }: { s: MethodFacts | null; c: MethodFacts | null; fl: MethodFacts | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="stage" title="Example 4. The equilibrium stage and its count (engine runs)" busy={busy} method="shortcut"
      runKey={`${s?.kpis["alpha_LK_HK"] ?? "-"}`} arithmetic="alpha of the flash is the ratio of its two K-values">
      <Row what="relative volatility of the shortcut design" value={g6(s?.kpis["alpha_LK_HK"])} unit="-" by="engine" />
      <Row what="temperature at which the shortcut takes it" value={g6(s?.kpis["T_alpha_K"])} unit="K" by="engine" />
      <Row what="relative volatility of the flash stage" value={g6(relativeVolatilityOfFlash(fl))} unit="-" by="page" />
      <Row what="temperature of the flash stage" value={g6(fl?.top.T)} unit="K" by="engine" />
      <Row what="equilibrium stages of the shortcut design" value={g4(s?.kpis["N_theoretical"])} unit="-" by="engine" />
      <Row what="equilibrium stages of the rigorous column" value={g4(c?.kpis["nStages"])} unit="-" by="engine" />
    </Frame>
  );
}

/** Step 5: the separation factor of each cascade and the minimum stages from it. */
function CascadeCard({ s, c, busy }: { s: MethodFacts | null; c: MethodFacts | null; busy: boolean }): JSX.Element {
  const alpha = s?.kpis["alpha_LK_HK"];
  const nmin = s && typeof alpha === "number" ? minimumStages(s.separationFactor, alpha) : null;
  return (
    <Frame id="cascade" title="Example 5. Stages against a flow (engine runs)" busy={busy} method="shortcut"
      runKey={`${s?.kpis["N_min"] ?? "-"}`} arithmetic="S from the two products; N_min = ln S / ln alpha">
      <Row what="separation factor of the shortcut's products" value={g6(s?.separationFactor)} unit="-" by="page" />
      <Row what="minimum stages from ln S / ln alpha" value={g6(nmin)} unit="-" by="page" />
      <Row what="minimum stages (Fenske), as the engine reports them" value={g6(s?.kpis["N_min"])} unit="-" by="engine" />
      <Row what="minimum reflux ratio (Underwood)" value={g4(s?.kpis["R_min"])} unit="-" by="engine" />
      <Row what="operating reflux ratio of the shortcut" value={g4(s?.kpis["R"])} unit="-" by="engine" />
      <Row what="stages of the shortcut design" value={g4(s?.kpis["N_theoretical"])} unit="-" by="engine" />
      <Row what="separation factor of the rigorous column's products" value={g6(c?.separationFactor)} unit="-" by="page" />
      <Row what="stages of the rigorous column" value={g4(c?.kpis["nStages"])} unit="-" by="engine" />
      <Row what="reflux ratio of the rigorous column" value={g4(c?.kpis["R"])} unit="-" by="engine" />
    </Frame>
  );
}

function VariantsTable(): JSX.Element {
  return (
    <Stack gap="xs" data-card="variants">
      <Box p="xs" style={CARD} data-card="questions">
        <OriginMark of="page" note="the division of the three runs into rating and design is the page's reading of their dictionaries" />
        <Box style={SCROLL}>
          <Table withTableBorder withColumnBorders fz="xs" data-table="questions" style={{ minWidth: 560 }}>
            <Table.Thead><Table.Tr><Table.Th>run</Table.Th><Table.Th>given</Table.Th><Table.Th>asked</Table.Th><Table.Th>question</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              <Table.Tr><Table.Td>flash</Table.Td><Table.Td>temperature and pressure of the stage</Table.Td><Table.Td>the two products</Table.Td><Table.Td>rating</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>shortcut design</Table.Td><Table.Td>the two recoveries and the reflux factor</Table.Td><Table.Td>stages, minimum reflux, feed stage</Table.Td><Table.Td>design</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>rigorous column</Table.Td><Table.Td>stages, reflux, feed stage, pressure</Table.Td><Table.Td>the two products and the duties</Table.Td><Table.Td>rating</Table.Td></Table.Tr>
            </Table.Tbody>
          </Table>
        </Box>
      </Box>
      <Box p="xs" style={CARD} data-card="variants-map">
        <OriginMark of="page" note="the division of the subject and the remark on each variant are the page's, written from the balances" />
        <Box style={SCROLL}>
          <Table withTableBorder withColumnBorders fz="xs" data-table="variants" style={{ minWidth: 560 }}>
            <Table.Thead><Table.Tr><Table.Th>variant</Table.Th><Table.Th>what it takes further</Table.Th><Table.Th>chapter</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              {PRINCIPLE_VARIANTS.map((v) => (
                <Table.Tr key={v.id} data-variant={v.id}>
                  <Table.Td style={{ verticalAlign: "top" }}>{v.question}</Table.Td>
                  <Table.Td style={{ verticalAlign: "top" }}>{v.answer}</Table.Td>
                  <Table.Td style={{ verticalAlign: "top" }}><ChapterRefs refs={v.chapters.map((id) => ({ id }))} otherwise={v.where} /></Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Box>
      </Box>
    </Stack>
  );
}

// ---- the problems: statement, then the worked solution, apart and folded -----------

const f1 = (v: number): string => v.toFixed(1);
const f2 = (v: number): string => v.toFixed(2);
const f3 = (v: number): string => v.toFixed(3);
const f4 = (v: number): string => v.toFixed(4);

/** The worked solution of each problem, as lines; exported so a test reads the numbers. */
export function problemSolutions(): Readonly<Record<number, { lines: string[]; error: string }>> {
  const Q = PRINCIPLE_PROBLEM_DATA;
  const r = solveRecovery(), s = solveStages(), t = solveStage();
  return {
    1: {
      lines: [
        `Component A in the feed: ${Q.recovery.F} \u00d7 ${Q.recovery.z} = ${f1(r.nA_feed)} kmol/h; in the product: ${Q.recovery.P1} \u00d7 ${Q.recovery.y1} = ${f2(r.nA_p1)} kmol/h.`,
        `Purity ${Q.recovery.y1}; recovery ${f2(r.nA_p1)} / ${f1(r.nA_feed)} = ${f4(r.recovery)}.`,
        `Other product: ${Q.recovery.F} \u2212 ${Q.recovery.P1} = ${r.P2} kmol/h, holding ${f2(r.nA_p2)} kmol/h of A, a composition of ${f4(r.x2)}.`,
        "A larger cut takes more of A and with it more of B: the recovery rises and the purity falls.  A smaller cut does the opposite.",
      ],
      error: "Quoting the purity alone, or the recovery alone, says nothing about the separation: either can be made as good as wished by the choice of the cut.",
    },
    2: {
      lines: [
        `Separation factor: (${Q.stages.xD} / ${f2(1 - Q.stages.xD)}) / (${Q.stages.xB} / ${f2(1 - Q.stages.xB)}) = ${f1(s.S)}.`,
        `Minimum stages: ln ${f1(s.S)} / ln ${Q.stages.alpha} = ${f2(s.N)}.`,
        "A real column works at a finite reflux, which needs more stages than the minimum, and each real stage falls short of equilibrium.",
      ],
      error: "Dividing the two purities, 0.98 / 0.02, takes the separation factor as a ratio of mole fractions of one product: the factor is the ratio of the mole ratios of the two products.",
    },
    3: {
      lines: [
        `Vapour of the first stage: y = \u03b1x / (1 + (\u03b1 \u2212 1)x) = ${f3(t.y1)}; separation factor ${f3(t.S1)}, which is \u03b1 = ${Q.stage.alpha}.`,
        `Second stage, fed with that vapour condensed: y = ${f3(t.y2)}; the separation factor between that vapour and the original liquid is ${f3(t.S12)}, the square of \u03b1 (${f3(Q.stage.alpha * Q.stage.alpha)}).`,
        "Repeating the stage multiplies the separation factors: this is what countercurrent contact does with the vapour and the liquid of every stage.",
      ],
      error: "Taking the product of the two vapour compositions or adding the two separation factors is not the rule: the factors multiply, and the compositions follow from the product.",
    },
  };
}

function Problems(): JSX.Element {
  const sol = problemSolutions();
  return (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["page", "assumption"]}
        assumed={<>a constant relative volatility, equilibrium at every stage and ideal mixtures; the states of each statement</>}
        arithmetic="the definitions of the steps above, evaluated on the numbers of each statement"
        note="the problems are on states that appear nowhere else in the chapter; their solutions are the page's arithmetic" />
      {PRINCIPLE_PROBLEMS.map((p) => (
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
export function principleBlocks(parts: {
  figure: React.ReactNode; products: React.ReactNode; flash: React.ReactNode; duty: React.ReactNode;
  stage: React.ReactNode; cascade: React.ReactNode; variants: React.ReactNode; problems: React.ReactNode;
}): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: PRINCIPLE_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("products", 1, bench(parts.figure), bench(parts.products)),
    section("flash", 2, bench(parts.flash)),
    section("agent", 3, bench(parts.duty)),
    section("stage", 4, bench(parts.stage)),
    section("cascade", 5, bench(parts.cascade)),
    section("questions", 6, bench(parts.variants)),
    { id: "problems", title: "Problems", pieces: [bench(parts.problems)] },
  ];
}

export function UnitOperationPrincipleTool({ results }: { results?: PrincipleRuns } = {}): JSX.Element {
  const live = results === undefined;
  const flashRun = useCaseFilesRun(live ? () => flashFiles()! : null, "principle:flash", "choupoSolve");
  const shortRun = useMethodRun(live ? PRINCIPLE_WITNESS.shortcut : null, SHORTCUT_FEED_OVERRIDES, "principle:short", "choupoSolve");
  const colRun = useMethodRun(live ? PRINCIPLE_WITNESS.column : null, [], "principle:col", "choupoSolve");
  const res: PrincipleRuns = live
    ? { flash: flashRun.result, shortcut: shortRun.result, column: colRun.result } : (results ?? {});
  const busy = live && (flashRun.busy || shortRun.busy || colRun.busy);
  const facts = {
    flash: methodFacts("flash", res.flash), shortcut: methodFacts("shortcut", res.shortcut), column: methodFacts("column", res.column),
  };
  const errs = live ? [flashRun.err, shortRun.err, colRun.err].filter((e): e is string => !!e) : [];
  const anyFacts = facts.column ?? facts.flash ?? facts.shortcut;

  const figure = (
    <Stack gap="xs" data-card="principle-figure" data-figure-bench="">
      <PrincipleFigure f={anyFacts} />
      <Group gap={8} wrap="wrap">
        <Text size="xs" c="dimmed" data-figure-caption="">
          One separation as a system: a feed enters, two products leave, and a separating agent acts.  Flows in
          kmol/h, temperature in K, pressure in Pa, compositions as mole fractions.  The numbers are those of the
          engine's runs of the three cases, an ideal mixture of benzene and toluene.
        </Text>
        <OriginMark of="engine" run={liveRun("column", busy, `figure:${anyFacts?.feed.F ?? "-"}`)} />
      </Group>
      {errs.map((e) => <Text key={e} size="xs" c="red" ff="monospace">{e}</Text>)}
    </Stack>
  );

  const doc: LessonDoc = {
    form: "handbook",
    title: "The principle of a unit operation",
    question: PRINCIPLE_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          A feed of {g4(anyFacts?.feed.F)} kmol/h at {g4(anyFacts?.feed.T)} K, {g3(anyFacts?.feed.z_light)} {LIGHT}, goes to a flash that returns a vapour of
          purity {g4(facts.flash?.purityTop)} with a recovery of {g4(facts.flash?.recoveryTop)}, and to a column that returns a distillate of purity {g4(facts.column?.purityTop)} with a recovery of {g4(facts.column?.recoveryTop)}.
        </Text>
        <OriginMark of="engine" run={liveRun("column", busy, `open:${facts.column?.top.F ?? "-"}`)} />
      </Group>
    ),
    steps: PRINCIPLE_STEPS,
    quiz: [],
    limits: PRINCIPLE_LIMITS,
    blocks: principleBlocks({
      figure,
      products: <ProductsCard facts={facts} busy={busy} />,
      flash: <FlashCard f={facts.flash} busy={busy} />,
      duty: <DutyCard f={facts.column} busy={busy} />,
      stage: <StageCard s={facts.shortcut} c={facts.column} fl={facts.flash} busy={busy} />,
      cascade: <CascadeCard s={facts.shortcut} c={facts.column} busy={busy} />,
      variants: <VariantsTable />,
      problems: <Problems />,
    }),
  };
  return <LessonDocument tool="unit-operation-principle" doc={doc} />;
}

export default UnitOperationPrincipleTool;
