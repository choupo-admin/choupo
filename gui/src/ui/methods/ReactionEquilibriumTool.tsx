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
  ReactionEquilibriumTool -- the chapter "Reaction equilibrium", the entry chapter
  of the node "Chemical equilibrium" of Thermodynamics (tool id
  `reaction-equilibrium`; BACKLOG C747, design docs/design/c747-entry-chapters.md
  P5), in the handbook form (lessonDocument.tsx).

  THE TASK, in one sentence: say how far a reaction goes at fixed temperature and
  pressure (the extent, the slope of G along it, the equilibrium constant, the
  quotient and the direction, the element balances) and read it on the
  water-gas shift reaction, solved by two independent routes of the engine.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Two live runs (the facts module
  names them).  Every extent, chemical potential, K, quotient, slope and rank is
  the page's declared arithmetic on the engine's numbers, marked so.  No
  property, equilibrium or rate is evaluated.
\*---------------------------------------------------------------------------*/

import { Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { METHOD_TOOLS } from "./registry.js";
import {
  REACTION_LIMITS, REACTION_OPENING, REACTION_PROBLEMS, REACTION_PROBLEM_DATA, REACTION_STEPS, REACTION_VARIANTS,
} from "./reactionEquilibriumLesson.js";
import { GibbsAlongExtentFigure, QuotientFigure } from "./ReactionEquilibriumFigures.js";
import {
  ADDITION, ELEMENTS, K_CASE, NU, SHIFT_CASE, SHIFT_T, SPECIES, atomRank, directionRows, elementSums, kRows, rowAt, routesMeet,
  shiftFacts, solveDirection, solveExtent, solveTemperature, sumNu, vantHoffEstimate, type KRow, type ShiftFacts,
} from "./reactionEquilibriumFacts.js";

export const REACTION_THEORY_LABEL = "sec:reaction-equilibrium-k";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
export const g3 = sig(3), g4 = sig(4), g6 = sig(6);
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const SPECIES_LABEL: Readonly<Record<string, string>> = { CO: "CO", water: "H2O", CO2: "CO2", H2: "H2" };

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
    <Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>unit</Table.Th><Table.Th>origin</Table.Th>
  </Table.Tr></Table.Thead>
);

function Frame({ id, title, busy, run, arithmetic, children }: {
  id: string; title: string; busy: boolean; run: string; arithmetic: string; children: React.ReactNode;
}): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Title order={5}>{title}</Title>
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">running the case</Text></Group>}
      <OriginMark of="engine" run={liveRun(run, busy, id)} note="the values marked engine are results of the run" />
      <OriginMark of="page" arithmetic={arithmetic} note="every sum, ratio, exponential and logarithm marked page is the page's arithmetic on the engine's numbers" />
      <Box style={SCROLL}><Table withTableBorder withColumnBorders fz="xs" data-table={id}>{HEAD}<Table.Tbody>{children}</Table.Tbody></Table></Box>
    </Box>
  );
}

// ---- the cards -----------------------------------------------------------------------

function ExtentCard({ s, busy }: { s: ShiftFacts | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="extent" title="Example 1. One extent for four species (engine run, 800 K, 1 bar)" busy={busy} run={SHIFT_CASE}
      arithmetic="the amount is the mole fraction times the outlet flow; the extent is the change of the amount over the stoichiometric coefficient">
      {SPECIES.flatMap((sp) => [
        <Row key={`${sp}y`} what={`mole fraction of ${SPECIES_LABEL[sp]}`} value={g6(s?.y[sp])} unit="-" by="engine" />,
        <Row key={`${sp}x`} what={`extent from ${SPECIES_LABEL[sp]} (coefficient ${NU[sp]})`} value={g6(s?.xi[sp])} unit="kmol/h" by="page" />,
      ])}
    </Frame>
  );
}

function PotentialCard({ s, busy }: { s: ShiftFacts | null; busy: boolean }): JSX.Element {
  const sums = elementSums();
  return (
    <Frame id="potentials" title="Example 2. The slope of G along the extent (engine run)" busy={busy} run={SHIFT_CASE}
      arithmetic="the chemical potential is the sum over the atoms of the number of atoms times the element potential; the slope is the sum of the coefficient times the chemical potential">
      {ELEMENTS.map((e) => <Row key={e} what={`element potential of ${e}`} value={g6(s?.lambda[e])} unit="J/mol" by="engine" />)}
      {SPECIES.map((sp) => <Row key={sp} what={`coefficient times chemical potential of ${SPECIES_LABEL[sp]}`} value={g6(s?.numu[sp])} unit="J/mol" by="page" />)}
      <Row what="slope, the sum over the four species" value={s ? s.slope.toExponential(1) : "—"} unit="J/mol" by="page" />
      {ELEMENTS.map((e) => <Row key={`s${e}`} what={`sum of atoms of ${e} times coefficient`} value={String(sums[e])} unit="-" by="page" />)}
    </Frame>
  );
}

function ConstantCard({ rows, s, busy }: { rows: readonly KRow[] | null; s: ShiftFacts | null; busy: boolean }): JSX.Element {
  const meet = routesMeet(s, rows);
  const a = rowAt(rows, 700), b = rowAt(rows, 900), c = rowAt(rows, SHIFT_T);
  return (
    <Box p="xs" style={CARD} data-card="constant">
      <Title order={5}>Example 3. The equilibrium constant by two routes (engine runs)</Title>
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">running the cases</Text></Group>}
      <OriginMark of="engine" run={liveRun(K_CASE, busy, "constant")} note="the standard enthalpy, entropy, Gibbs energy and ln K of each row are results of the reaction-pricing run" />
      <OriginMark of="page" arithmetic="K is the exponential of ln K; the Gibbs energy is also enthalpy minus T times entropy; the quotient is formed from the Gibbs reactor's amounts" note="every K, difference and ratio marked page is the page's arithmetic" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="constant" style={{ minWidth: 640 }}>
          <Table.Thead><Table.Tr>
            <Table.Th>T (K)</Table.Th><Table.Th>dH° (kJ/mol)</Table.Th><Table.Th>dS° (J/mol/K)</Table.Th>
            <Table.Th>dG° (kJ/mol)</Table.Th><Table.Th>dH° − T dS° (kJ/mol)</Table.Th><Table.Th>ln K</Table.Th><Table.Th>K</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {(rows ?? []).map((x) => (
              <Table.Tr key={x.T} data-row-t={x.T}>
                <Table.Td>{x.T}</Table.Td><Table.Td>{g6(x.dH_kJ)}</Table.Td><Table.Td>{g6(x.dS_J)}</Table.Td>
                <Table.Td>{g6(x.dG_kJ)}</Table.Td><Table.Td>{g6(x.dGfromHS_kJ)}</Table.Td><Table.Td>{g6(x.lnK)}</Table.Td><Table.Td>{g6(x.K)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Box style={SCROLL} mt="xs">
        <Table withTableBorder withColumnBorders fz="xs" data-table="routes">{HEAD}<Table.Tbody>
          <Row what={`K at ${SHIFT_T} K from the reaction-pricing run`} value={g6(meet?.K)} unit="-" by="page" />
          <Row what={`quotient of the Gibbs reactor's equilibrium amounts at ${SHIFT_T} K`} value={g6(meet?.q)} unit="-" by="page" />
          <Row what="quotient over K" value={g6(meet?.ratio)} unit="-" by="page" />
          <Row what="standard enthalpy by the slope of ln K between 700 K and 900 K" value={g6(a && b ? vantHoffEstimate(a, b) : null)} unit="kJ/mol" by="page" />
          <Row what={`standard enthalpy of the run at ${SHIFT_T} K`} value={g6(c?.dH_kJ)} unit="kJ/mol" by="engine" />
        </Table.Tbody></Table>
      </Box>
    </Box>
  );
}

function DirectionCard({ s, rows, busy }: { s: ShiftFacts | null; rows: readonly KRow[] | null; busy: boolean }): JSX.Element {
  const dr = directionRows(s, rows);
  return (
    <Box p="xs" style={CARD} data-card="direction">
      <Title order={5}>Example 4. The quotient against K at {SHIFT_T} K</Title>
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">running the cases</Text></Group>}
      <OriginMark of="page" arithmetic="the quotient of the amounts and R T ln(Q/K) on four mixtures: the feed, the engine's equilibrium and the equilibrium with a declared addition"
        note="the mixtures with an addition are the page's declarations, not states of the engine" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="direction" style={{ minWidth: 520 }}>
          <Table.Thead><Table.Tr><Table.Th>mixture</Table.Th><Table.Th>Q</Table.Th><Table.Th>R T ln(Q/K) (kJ/mol)</Table.Th><Table.Th>moves</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {(dr ?? []).map((x) => (
              <Table.Tr key={x.id} data-direction={x.id}>
                <Table.Td>{x.what}{x.id.startsWith("add") ? ` (${x.id === "addCO2" ? ADDITION.CO2 : ADDITION.CO} kmol/h)` : ""}</Table.Td>
                <Table.Td>{x.q === null ? "0" : g6(x.q)}</Table.Td>
                <Table.Td>{x.slope_kJ === null ? "−∞" : g3(x.slope_kJ)}</Table.Td>
                <Table.Td>{x.direction}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" mt={4} data-sum-nu="">The sum of the coefficients is {sumNu()}: the total pressure does not enter the quotient.</Text>
    </Box>
  );
}

function AtomsCard(): JSX.Element {
  const sums = elementSums();
  return (
    <Frame id="atoms" title="Example 5. The element balances of the reaction and the number of independent reactions" busy={false} run={SHIFT_CASE}
      arithmetic="for each element, the sum of atoms times coefficient; the rank of the matrix of atoms by elimination; the number of species less the rank">
      {ELEMENTS.map((e) => <Row key={e} what={`sum of atoms of ${e} times coefficient`} value={String(sums[e])} unit="-" by="page" />)}
      <Row what="species" value={String(SPECIES.length)} unit="-" by="page" />
      <Row what="rank of the matrix of atoms" value={String(atomRank())} unit="-" by="page" />
      <Row what="independent reactions" value={String(SPECIES.length - atomRank())} unit="-" by="page" />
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
            {REACTION_VARIANTS.map((v) => (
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

const f3 = (v: number): string => v.toFixed(3);
const f4 = (v: number): string => v.toFixed(4);

/** The worked solution of each problem, as lines; exported so a test reads the numbers. */
export function problemSolutions(): Readonly<Record<number, { lines: string[]; error: string }>> {
  const e = solveExtent(), d = solveDirection(), t = solveTemperature();
  const R = REACTION_PROBLEM_DATA;
  return {
    1: {
      lines: [
        `K = exp(−ΔG°/(R T)) = ${f3(e.K)}.`,
        `With the extent ξ in mol, K = ξ/(n₀ − ξ), so ξ = n₀ K/(1 + K) = ${f4(e.xi)} mol; the mole fractions are ${f4(e.yA)} for A and ${f4(e.yB)} for B.`,
        "The reaction leaves the number of moles unchanged, so the pressure does not enter.",
      ],
      error: "Using ΔG° with the wrong sign gives the reciprocal of K and puts the product where the reactant belongs.",
    },
    2: {
      lines: [
        `At the standard pressure the activities are the mole fractions: Q = y_C/(y_A y_B) = ${f3(d.q)}, against K = ${R.direction.K}.`,
        `Q/K = ${f3(d.ratio)}: the quotient is ${d.direction === "forward" ? "below" : "above"} the constant and the reaction moves ${d.direction}.`,
        "The coefficients sum to −1, so Q varies as 1/P: a rise of the total pressure lowers Q and moves the reaction toward C.",
      ],
      error: "Forming Q from the amounts instead of the mole fractions is wrong here: the sum of the coefficients is not zero.",
    },
    3: {
      lines: [
        `ln(K₂/K₁) = −(ΔH°/R)(1/T₂ − 1/T₁), so K₂ = ${f4(t.K2)}, ${f3(t.ratio)} times K₁.`,
        "K falls with temperature for an exothermic reaction: the equilibrium composition moves toward the reactants.",
      ],
      error: "Using a positive ΔH° in the exponent gives a constant that rises with temperature.",
    },
  };
}

function Problems(): JSX.Element {
  const sol = problemSolutions();
  return (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["page", "assumption"]}
        assumed={<>ideal gases, a constant standard enthalpy in the third problem, the data of each statement</>}
        arithmetic="K, the extent, the quotient and the integrated van 't Hoff relation of Steps 3 and 4, evaluated on the numbers of each statement"
        note="the problems are on reactions that appear nowhere else in the chapter; their solutions are the page's arithmetic" />
      {REACTION_PROBLEMS.map((p) => (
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
export function reactionBlocks(parts: {
  extent: React.ReactNode; potentials: React.ReactNode; constant: React.ReactNode; direction: React.ReactNode;
  atoms: React.ReactNode; variants: React.ReactNode; problems: React.ReactNode;
}): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: REACTION_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("extent", 1, bench(parts.extent)),
    section("potentials", 2, bench(parts.potentials)),
    section("constant", 3, bench(parts.constant)),
    section("direction", 4, bench(parts.direction)),
    section("atoms", 5, bench(parts.atoms)),
    section("divides", 6, bench(parts.variants)),
    { id: "problems", title: "Problems", pieces: [bench(parts.problems)] },
  ];
}

export interface ReactionRuns { shift?: RunResult | null; k?: RunResult | null }

export function ReactionEquilibriumTool({ results }: { results?: ReactionRuns } = {}): JSX.Element {
  const live = results === undefined;
  const shiftRun = useMethodRun(live ? SHIFT_CASE : null, [], "", "choupoSolve");
  const kRun = useMethodRun(live ? K_CASE : null, [], "", "choupoProps");
  const s = shiftFacts(live ? shiftRun.result : results?.shift);
  const rows = kRows(live ? kRun.result : results?.k);
  const busy = live && (shiftRun.busy || kRun.busy);
  const meet = routesMeet(s, rows);

  const doc: LessonDoc = {
    form: "handbook",
    title: "Reaction equilibrium",
    question: REACTION_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          At {SHIFT_T} K the equilibrium constant of the shift reaction is {g6(meet?.K)}; the quotient of the amounts that the Gibbs reactor finds is {g6(meet?.q)}.
        </Text>
        <OriginMark of="engine" run={liveRun(K_CASE, busy, `open:${meet?.K ?? "-"}`)} />
      </Group>
    ),
    steps: REACTION_STEPS,
    quiz: [],
    limits: REACTION_LIMITS,
    blocks: reactionBlocks({
      extent: <ExtentCard s={s} busy={busy} />,
      potentials: <Stack gap="sm"><GibbsAlongExtentFigure s={s} rows={rows} /><PotentialCard s={s} busy={busy} /></Stack>,
      constant: <ConstantCard rows={rows} s={s} busy={busy} />,
      direction: <Stack gap="sm"><QuotientFigure s={s} rows={rows} /><DirectionCard s={s} rows={rows} busy={busy} /></Stack>,
      atoms: <AtomsCard />,
      variants: <VariantsTable />,
      problems: <Problems />,
    }),
  };
  return <LessonDocument tool="reaction-equilibrium" doc={doc} />;
}

export default ReactionEquilibriumTool;
