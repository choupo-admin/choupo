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
  GibbsChemicalPotentialTool -- the chapter "Gibbs energy and chemical
  potential", the last chapter of the trunk of the branch "Thermodynamics"
  (tool id `gibbs-chemical-potential`; BACKLOG C747, design
  docs/design/c747-entry-chapters.md P2), in the handbook form
  (lessonDocument.tsx).

  THE TASK, in one sentence: say why the Gibbs energy is the potential of a
  system at fixed T and P, what the chemical potential of a component is, and
  read "equal chemical potentials" on three engine runs.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Three live runs: water on the
  saturation line (g and phi of two states), the element potentials of the
  water-gas shift, and the liquid pair of binary04 (the case of the chapter
  on the number of phases).  The chemical potential of a species of the
  reacting gas, the stoichiometric sum, a product f = phi p and the
  Gibbs-Duhem difference are the page's declared arithmetic on those numbers,
  marked so.  The three problems are arithmetic on their own statements.
\*---------------------------------------------------------------------------*/

import { Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { METHOD_TOOLS } from "./registry.js";
import {
  GIBBS_LIMITS, GIBBS_OPENING, GIBBS_PROBLEM, GIBBS_PROBLEMS, GIBBS_STEPS, GIBBS_VARIANTS,
} from "./gibbsChemicalPotentialLesson.js";
import {
  ELEMENTS, GIBBS_PAIR_CASE, GIBBS_SHIFT_CASE, GIBBS_WATER_CASE, pairFromRun, shiftFacts, solveMargules, solveSum,
  solveTransfer, waterFacts, type PairFacts, type ShiftFacts, type WaterFacts,
} from "./gibbsChemicalPotentialFacts.js";

export const GIBBS_THEORY_LABEL = "sec:chemical-potential";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const g4 = sig(4), g6 = sig(6);
/** The element potentials as the chapter on the approach to equilibrium prints them: J/mol to one decimal. */
export const lambdaText = (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? v.toFixed(1) : "—";
const e2 = (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? (v === 0 ? "0" : v.toExponential(1)) : "—";
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

function liveRun(c: string, busy: boolean, key: string): EngineRun {
  return { mode: "live", case: c, busy, runKey: key };
}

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
      <OriginMark of="page" arithmetic={arithmetic} note="every sum, product and difference marked page is the page's arithmetic on the engine's numbers" />
      <Box style={SCROLL}><Table withTableBorder withColumnBorders fz="xs" data-table={id}>{HEAD}<Table.Tbody>{children}</Table.Tbody></Table></Box>
    </Box>
  );
}

// ---- the figure: the two phases of water, one Gibbs energy ----------------------------

/** The two states of water on the saturation line as two bars of one length. */
export function GibbsFigure({ w }: { w: WaterFacts | null }): JSX.Element {
  const ink = "currentColor";
  const t = { fontSize: 11, fill: ink } as const;
  return (
    <svg viewBox="0 0 720 190" width="100%" style={{ maxWidth: 720, display: "block" }} role="img"
      aria-label="The Gibbs energy per unit mass of water in the liquid and in the vapour at the same temperature and pressure, drawn as two bars of equal length">
      <text x={10} y={22} {...t} fontWeight={700}>Water at {g4(w?.liquid.T)} K and {g6(w?.liquid.p)} Pa</text>
      <text x={10} y={64} {...t}>liquid</text>
      <rect x={90} y={48} width={w ? 420 : 0} height={22} fill="none" stroke={ink} strokeWidth={1.4} />
      <text x={520} y={64} {...t}>g = {g6(w?.liquid.g)} J/kg</text>
      <text x={10} y={104} {...t}>vapour</text>
      <rect x={90} y={88} width={w ? 420 : 0} height={22} fill="none" stroke={ink} strokeWidth={1.4} />
      <text x={520} y={104} {...t}>g = {g6(w?.vapour.g)} J/kg</text>
      <text x={10} y={146} {...t}>The two states differ in density, enthalpy and entropy; their Gibbs energies are the same.</text>
      <text x={10} y={164} {...t}>Bars are of equal length by construction of the drawing; the numbers are the engine's.</text>
    </svg>
  );
}

// ---- the cards ------------------------------------------------------------------------

function WaterCard({ w, busy }: { w: WaterFacts | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="water" title="Example 2. Water on the saturation line, two states (engine run)" run={GIBBS_WATER_CASE} busy={busy}
      arithmetic="the difference of two engine values; the product of the fugacity coefficient and the pressure, f = phi p, for a pure fluid (mole fraction one)">
      <Row what="temperature of both states" value={g4(w?.liquid.T)} unit="K" by="engine" />
      <Row what="pressure of both states" value={g6(w?.liquid.p)} unit="Pa" by="engine" />
      <Row what="Gibbs energy of the liquid, g" value={g6(w?.liquid.g)} unit="J/kg" by="engine" />
      <Row what="Gibbs energy of the vapour, g" value={g6(w?.vapour.g)} unit="J/kg" by="engine" />
      <Row what="g liquid less g vapour" value={e2(w?.dg)} unit="J/kg" by="page" />
      <Row what="density of the liquid" value={g4(w?.liquid.rho)} unit="kg/m3" by="engine" />
      <Row what="density of the vapour" value={g4(w?.vapour.rho)} unit="kg/m3" by="engine" />
      <Row what="enthalpy of vaporisation, h vapour less h liquid" value={g6(w?.dh)} unit="J/kg" by="page" />
      <Row what="T times (s vapour less s liquid)" value={g6(w?.TdS)} unit="J/kg" by="page" />
    </Frame>
  );
}

function FugacityCard({ w, busy }: { w: WaterFacts | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="fugacity" title="Example 5. The fugacity coefficient of water in the two phases (engine run)" run={GIBBS_WATER_CASE} busy={busy}
      arithmetic="f = phi p of each phase (a pure fluid); the difference of the two coefficients">
      <Row what="fugacity coefficient of the liquid, phi" value={g6(w?.liquid.phi)} unit="-" by="engine" />
      <Row what="fugacity coefficient of the vapour, phi" value={g6(w?.vapour.phi)} unit="-" by="engine" />
      <Row what="phi liquid less phi vapour" value={e2(w?.dphi)} unit="-" by="page" />
      <Row what="fugacity of the liquid, phi p" value={g6(w?.fLiquid)} unit="Pa" by="page" />
      <Row what="fugacity of the vapour, phi p" value={g6(w?.fVapour)} unit="Pa" by="page" />
    </Frame>
  );
}

function ShiftCard({ s, busy }: { s: ShiftFacts | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="shift" title="Example 3. A reacting gas at equilibrium: element potentials and species potentials (engine run)" run={GIBBS_SHIFT_CASE} busy={busy}
      arithmetic="mu_i = sum over the atoms a_ie lambda_e of species i; the stoichiometric sum of nu_i mu_i for CO + H2O = CO2 + H2; the products' and the reactants' totals">
      <Row what="temperature of the reactor" value={g4(s?.T)} unit="K" by="engine" />
      {ELEMENTS.map((e) => (
        <Row key={e} what={`element potential λ_${e}`} value={lambdaText(s?.lambda[e])} unit="J/mol" by="engine" />
      ))}
      {(s?.species ?? []).map((x) => (
        <Row key={x.species} what={`${x.species}: mole fraction of the outlet gas`} value={g6(x.y)} unit="-" by="engine" />
      ))}
      {(s?.species ?? []).map((x) => (
        <Row key={`mu${x.species}`} what={`${x.species}: chemical potential μ, sum of atoms times λ`} value={lambdaText(x.mu)} unit="J/mol" by="page" />
      ))}
      <Row what="products: CO2 and H2, μ summed" value={lambdaText(s?.products)} unit="J/mol" by="page" />
      <Row what="reactants: CO and water, μ summed" value={lambdaText(s?.reactants)} unit="J/mol" by="page" />
      <Row what="stoichiometric sum, Σ ν μ" value={e2(s?.stoichSum)} unit="J/mol" by="page" />
    </Frame>
  );
}

function PairCard({ p, busy }: { p: PairFacts | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="pair" title="Example 4. Two liquids of water and 1-butanol in equilibrium (engine run)" run={GIBBS_PAIR_CASE} busy={busy}
      arithmetic="the difference of the activities of one component in the two liquids; R T ln a, the chemical potential less its pure-liquid value; the central difference of the engine's activity table for the Gibbs-Duhem terms">
      <Row what="temperature" value={g4(p?.T)} unit="K" by="engine" />
      <Row what="composition of the butanol-rich liquid, x′ (water)" value={g4(p?.lo.x)} unit="-" by="engine" />
      <Row what="composition of the water-rich liquid, x″ (water)" value={g4(p?.hi.x)} unit="-" by="engine" />
      <Row what="activity of water in x′" value={g4(p?.lo.a1)} unit="-" by="engine" />
      <Row what="activity of water in x″" value={g4(p?.hi.a1)} unit="-" by="engine" />
      <Row what="activity of 1-butanol in x′" value={g4(p?.lo.a2)} unit="-" by="engine" />
      <Row what="activity of 1-butanol in x″" value={g4(p?.hi.a2)} unit="-" by="engine" />
      <Row what="difference of the activities of water, x″ less x′" value={e2(p?.da1)} unit="-" by="page" />
      <Row what="difference of the activities of 1-butanol, x″ less x′" value={e2(p?.da2)} unit="-" by="page" />
      <Row what="chemical potential of water less its pure-liquid value, R T ln a" value={g4(p?.dmu1)} unit="J/mol" by="page" />
      <Row what="chemical potential of 1-butanol less its pure-liquid value, R T ln a" value={g4(p?.dmu2)} unit="J/mol" by="page" />
    </Frame>
  );
}

function DuhemCard({ p, busy }: { p: PairFacts | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="duhem" title="Example 1. The Gibbs-Duhem relation on the engine's activities (engine run)" run={GIBBS_PAIR_CASE} busy={busy}
      arithmetic="x1 d ln a1/dx1 and x2 d ln a2/dx1 by the central difference of the two neighbouring nodes of the engine's activity table; their sum">
      <Row what="composition of the node, x (water)" value={g4(p?.gd?.x)} unit="-" by="engine" />
      <Row what="x1 d ln a1/dx1" value={g4(p?.gd?.t1)} unit="-" by="page" />
      <Row what="x2 d ln a2/dx1" value={g4(p?.gd?.t2)} unit="-" by="page" />
      <Row what="their sum (zero by the relation, to the finite difference)" value={e2(p?.gd?.sum)} unit="-" by="page" />
    </Frame>
  );
}

function VariantsTable(): JSX.Element {
  const label = (id: string): string => METHOD_TOOLS.find((m) => m.id === id)?.label ?? id;
  return (
    <Box p="xs" style={CARD} data-card="variants">
      <OriginMark of="page" note="the division and the remark on each case are the page's, written from the criterion" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="variants" style={{ minWidth: 560 }}>
          <Table.Thead><Table.Tr>
            <Table.Th>case</Table.Th><Table.Th>what the criterion becomes</Table.Th><Table.Th>chapter</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {GIBBS_VARIANTS.map((v) => (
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

// ---- the problems -----------------------------------------------------------------------

const f1 = (v: number): string => v.toFixed(1);
const f3 = (v: number): string => v.toFixed(3);

/** The worked solution of each problem, as lines; exported so a test reads the numbers. */
export function problemSolutions(): Readonly<Record<number, { lines: string[]; error: string }>> {
  const Q = GIBBS_PROBLEM;
  const s = solveSum(), m = solveMargules(), t = solveTransfer();
  return {
    1: {
      lines: [
        `Sum rule: G = n1 μ1 + n2 μ2 = ${Q.mix.n1} × (${Q.mix.mu1}) + ${Q.mix.n2} × (${Q.mix.mu2}) = ${f1(s.g1)} + (${f1(s.g2)}) = ${f1(s.G)} J.`,
        `Adding ${Q.mix.dn} mol of component 2 changes G by μ2 dn = (${Q.mix.mu2}) × ${Q.mix.dn} = ${f3(s.dG)} J.`,
        `The sign alone does not give the direction of a transfer: it is the change of the mixture only, to first order. If the ${Q.mix.dn} mol comes from a source at the same T and P with chemical potential μ_s, the joint change is (μ2 − μ_s) dn = (${Q.mix.mu2} − μ_s) × ${Q.mix.dn}: negative, so spontaneous, only if μ_s is higher (less negative) than ${Q.mix.mu2} J/mol.  A source at −1000 J/mol gives +2 J (the transfer does not happen) and one at −600 J/mol gives −2 J (it does).`,
      ],
      error: "Taking G as the amount times the chemical potential of one component, or the change as μ2 times the "
        + "total amount, mixes the two roles: the sum runs over every component, and the change of G on an addition "
        + "is the potential of the component added.  Concluding that the mixture takes up the component from the sign of its own change forgets the "
        + "source: add the same constant to every potential and the prediction of the direction must not change.",
    },
    2: {
      lines: [
        `ln γ1 = A x2², so d ln γ1/dx1 = −2 A x2 with x2 = 1 − x1.`,
        "Gibbs-Duhem at constant T and P: x1 d ln γ1 + x2 d ln γ2 = 0, so d ln γ2/dx1 = −(x1/x2) d ln γ1/dx1 = 2 A x1.",
        `Integrating from x1 = 0, where γ2 = 1: ln γ2 = A x1² = ${Q.margules.A} × ${Q.margules.x1}² = ${f3(m.lnG2)}, γ2 = ${f3(m.gamma2)}.`,
        `Check at the point: x1(−2 A x2) + x2(2 A x1) = ${f3(m.gd)}.`,
      ],
      error: "Integrating from the wrong end, from x1 = 1 where γ2 is not one, leaves a constant that the boundary "
        + "condition of the pure component 2 removes.",
    },
    3: {
      lines: [
        `The chemical potential is higher in phase ${t.from} (${Q.transfer[t.from === "alpha" ? "muAlpha" : "muBeta"]} J/mol) than in phase ${t.to} (${Q.transfer[t.to === "alpha" ? "muAlpha" : "muBeta"]} J/mol).`,
        `The component moves from phase ${t.from} to phase ${t.to}, the direction in which G falls.`,
        `dG = (μ_${t.to} − μ_${t.from}) dn = (${Q.transfer[t.to === "alpha" ? "muAlpha" : "muBeta"]} − (${Q.transfer[t.from === "alpha" ? "muAlpha" : "muBeta"]})) × ${Q.transfer.dn} = ${f3(t.dG)} J.`,
        "The movement stops when the two chemical potentials are equal; the potentials held constant here are an approximation for a small amount.",
      ],
      error: "Reading the more negative potential as the one that is richer or fuller reverses the direction: a "
        + "component moves toward the lower chemical potential, which is the more negative number.",
    },
  };
}

function Problems(): JSX.Element {
  const sol = problemSolutions();
  return (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["page", "assumption"]}
        assumed={<>fixed temperature and pressure; the chemical potentials of the statements held constant for the small amounts</>}
        arithmetic="the sum rule, the Gibbs-Duhem relation and the criterion of Steps 3 to 5, evaluated on the numbers of each statement"
        note="the problems are on states that appear nowhere else in the chapter; their solutions are the page's arithmetic" />
      {GIBBS_PROBLEMS.map((p) => (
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

// ---- the chapter ---------------------------------------------------------------------------

/** The sections of the chapter, as data; exported so a test reads the table of contents. */
export function gibbsBlocks(parts: {
  figure: React.ReactNode; shift: React.ReactNode; pair: React.ReactNode; duhem: React.ReactNode;
  water: React.ReactNode; fugacity: React.ReactNode; variants: React.ReactNode; problems: React.ReactNode;
}): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: GIBBS_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("potential", 1, bench(parts.figure)),
    section("open-system", 2),
    section("partial-molar", 3),
    section("duhem", 4, bench(parts.duhem)),
    section("minimum", 5, bench(parts.water), bench(parts.shift), bench(parts.pair)),
    section("scales", 6, bench(parts.fugacity)),
    section("divides", 7, bench(parts.variants)),
    { id: "problems", title: "Problems", pieces: [bench(parts.problems)] },
  ];
}

export interface GibbsRuns { water?: RunResult | null; shift?: RunResult | null; pair?: RunResult | null }

export function GibbsChemicalPotentialTool({ results }: { results?: GibbsRuns } = {}): JSX.Element {
  const live = results === undefined;
  const water = useMethodRun(live ? GIBBS_WATER_CASE : null, [], "", "choupoProps");
  const shift = useMethodRun(live ? GIBBS_SHIFT_CASE : null, [], "", "choupoSolve");
  const pair = useMethodRun(live ? GIBBS_PAIR_CASE : null, [], "", "choupoProps");
  const w = waterFacts(live ? water.result : results?.water);
  const s = shiftFacts(live ? shift.result : results?.shift);
  const p = pairFromRun(live ? pair.result : results?.pair);

  const figure = (
    <Stack gap="xs" data-card="gibbs-figure" data-figure-bench="">
      <GibbsFigure w={w} />
      <Group gap={8} wrap="wrap">
        <Text size="xs" c="dimmed" data-figure-caption="">
          Water at one temperature and one pressure on its saturation line: a liquid state and a vapour state of the
          IAPWS-95 formulation.  Each bar is the Gibbs energy per unit mass of one state.
        </Text>
        <OriginMark of="engine" run={liveRun(GIBBS_WATER_CASE, live && water.busy, `fig:${w?.liquid.g ?? "-"}`)} />
      </Group>
      {live && water.err && <Text size="xs" c="red" ff="monospace">{water.err}</Text>}
    </Stack>
  );

  const doc: LessonDoc = {
    form: "handbook",
    title: "Gibbs energy and chemical potential",
    question: GIBBS_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Water at {g4(w?.liquid.T)} K and {g6(w?.liquid.p)} Pa, liquid and vapour: g = {g6(w?.liquid.g)} J/kg and
          g = {g6(w?.vapour.g)} J/kg, the same Gibbs energy in two states of very different density.
        </Text>
        <OriginMark of="engine" run={liveRun(GIBBS_WATER_CASE, live && water.busy, `open:${w?.liquid.g ?? "-"}`)} />
      </Group>
    ),
    steps: GIBBS_STEPS,
    quiz: [],
    limits: GIBBS_LIMITS,
    blocks: gibbsBlocks({
      figure,
      shift: <ShiftCard s={s} busy={live && shift.busy} />,
      pair: <PairCard p={p} busy={live && pair.busy} />,
      duhem: <DuhemCard p={p} busy={live && pair.busy} />,
      water: <WaterCard w={w} busy={live && water.busy} />,
      fugacity: <FugacityCard w={w} busy={live && water.busy} />,
      variants: <VariantsTable />,
      problems: <Problems />,
    }),
  };
  return <LessonDocument tool="gibbs-chemical-potential" doc={doc} />;
}

export default GibbsChemicalPotentialTool;
