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
  MixtureEquilibriumTool -- the chapter "A liquid mixture and its vapour:
  fugacity, activity and the models", the FIRST chapter of the Liquid-mixture
  models family (tool id `mixture-equilibrium`; BACKLOG C674, review finding
  S2 of 2026-12-12), in the handbook form (lessonDocument.tsx).

  THE TASK, in one sentence: from a liquid mixture in contact with its vapour,
  write the equality of fugacities, the two ways to write the liquid side,
  modified Raoult as the low-pressure case, and what gamma is, before any
  model of gamma.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The worked example is a live
  run of two composition scans (ideal and NRTL) of ethanol + water at 343.15 K
  on the shipped case props/compare/compare_vle_etoh_water
  (mixtureEquilibriumFacts.mixtureCase).  The activity coefficients, the
  bubble pressures and the vapour compositions are the engine's.  G^E/RT, the
  modified Raoult reconstruction, the Gibbs-Duhem residual, the azeotrope
  bracket, the stability curvature and the four problems are arithmetic of
  the page, each under an origin mark that says so.

  THE PROBLEMS are open: a statement on a new state and, apart from it and
  folded, the worked solution with the error most often made.  There is no
  multiple-choice quiz on this chapter.
\*---------------------------------------------------------------------------*/

import { useMemo } from "react";
import { Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { useCaseFilesRun } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";
import { XYPlot } from "./AdsorptionIsothermsTool.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { TexText } from "./lessonStep.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import {
  MIXTURE_LIMITS, MIXTURE_MAP, MIXTURE_OPENING, MIXTURE_OUTSIDE, MIXTURE_PROBLEM, MIXTURE_PROBLEMS,
  MIXTURE_STEPS,
} from "./mixtureEquilibriumLesson.js";
import {
  MIXTURE_HOST, MIXTURE_T_K, mixtureCase, mixtureFacts, solveExcess, solveMargules, solveReference,
  solveStability, type MixtureFacts,
} from "./mixtureEquilibriumFacts.js";

export const MIXTURE_THEORY_LABEL = "sec:mixture-equilibrium";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const g3 = sig(3), g4 = sig(4);
const sci = (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? v.toExponential(1) : "—";
const kPa = (v: number | null | undefined): string => (typeof v === "number" && Number.isFinite(v) ? g4(v / 1000) : "—");
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

function liveRun(busy: boolean, key: string): EngineRun {
  return { mode: "live", case: MIXTURE_HOST, busy, runKey: key };
}

// ---- the first figure: the system ---------------------------------------------------

/** The system as a schematic: a closed vessel at fixed T and P, the liquid mixture below, its vapour above,
 *  and the equality of fugacities across the interface. */
export function MixtureSystemFigure(): JSX.Element {
  const ink = "currentColor";
  const t = { fontSize: 10, fill: ink } as const;
  return (
    <Box px="sm" py={8} style={CARD} data-card="mixture-system" data-figure-bench="">
      <svg viewBox="0 0 360 250" width="100%" style={{ maxWidth: 440, display: "block", margin: "0 auto" }}
        role="img" aria-label="A closed vessel at fixed temperature and pressure: the liquid mixture of mole fractions x below, its vapour of mole fractions y above, and at the interface the fugacity of each component equal in the two phases">
        <defs>
          <marker id="mix-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
            <path d="M0,0 L7,3.5 L0,7 z" fill={ink} />
          </marker>
        </defs>
        <rect x={90} y={20} width={180} height={190} fill="none" stroke={ink} strokeWidth={1.5} />
        <line x1={90} y1={125} x2={270} y2={125} stroke={ink} strokeWidth={1} strokeDasharray="5 3" />
        <rect x={91} y={126} width={178} height={83} fill={ink} opacity={0.08} />
        <text x={180} y={60} textAnchor="middle" {...t}>vapour</text>
        <text x={180} y={76} textAnchor="middle" {...t}>y_i, φ_i^V, f_i^V = y_i φ_i^V P</text>
        <text x={180} y={165} textAnchor="middle" {...t}>liquid mixture</text>
        <text x={180} y={181} textAnchor="middle" {...t}>x_i, γ_i, f_i^L = x_i γ_i f_i⁰</text>
        <line x1={180} y1={150} x2={180} y2={132} stroke={ink} strokeWidth={1.2} markerEnd="url(#mix-arrow)" />
        <line x1={196} y1={108} x2={196} y2={122} stroke={ink} strokeWidth={1.2} markerEnd="url(#mix-arrow)" />
        <text x={286} y={118} {...t}>f_i^L = f_i^V</text>
        <text x={286} y={132} {...t}>for each i</text>
        <text x={20} y={118} {...t}>T and P</text>
        <text x={20} y={132} {...t}>fixed</text>
        <text x={180} y={236} textAnchor="middle" {...t}>one equation for each component</text>
      </svg>
      <Text size="xs" c="dimmed" mt={4} data-figure-caption="">
        The system of the chapter: a liquid mixture in contact with its vapour, both at the same temperature
        and pressure, in a closed vessel.  The dashed line is the interface.  At equilibrium each component has
        the same fugacity on the two sides, and the fugacities are written below it with the vapour's
        coefficient and the liquid's activity coefficient (gamma-phi route; the phi-phi route replaces the
        liquid expression by the liquid's own coefficient).  The drawing carries no number of the engine.
      </Text>
      <OriginMark of="page" note="a schematic of the criterion; it carries no number of the engine" />
    </Box>
  );
}

// ---- the routes and the reductions ------------------------------------------------------

/** The two routes and the reductions, as data: a test reads the cells. */
export const MIXTURE_ROUTES = [
  { id: "phi-phi", route: "phi-phi", liquid: "f_i^L = x_i φ_i^L P (liquid root of the equation of state)",
    k: "K_i = φ_i^L / φ_i^V", asks: "one equation of state for both phases", engine: "formulation phiPhi" },
  { id: "gamma-phi", route: "gamma-phi", liquid: "f_i^L = x_i γ_i P_i^sat φ_i^sat exp[v_i^L (P − P_i^sat) / RT]",
    k: "K_i = γ_i P_i^sat φ_i^sat Poynting_i / (φ_i^V P)", asks: "an activity model, the pure-component vapour pressures and an equation of state for the vapour",
    engine: "formulation gammaPhi" },
  { id: "modified-raoult", route: "modified Raoult", liquid: "φ_i^V = φ_i^sat = 1 and Poynting = 1",
    k: "K_i = γ_i P_i^sat / P", asks: "an activity model and the vapour pressures", engine: "gammaPhi with an ideal-gas vapour (the example)" },
  { id: "raoult", route: "Raoult", liquid: "modified Raoult with γ_i = 1",
    k: "K_i = P_i^sat / P", asks: "the vapour pressures only", engine: "activityModel ideal" },
] as const;

function RoutesFigure(): JSX.Element {
  return (
    <Box px="sm" py={8} style={CARD} data-card="mixture-routes" data-figure-bench="">
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-mixture-routes="" style={{ minWidth: 640 }}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Route</Table.Th><Table.Th>Liquid side</Table.Th><Table.Th>Equilibrium ratio</Table.Th>
              <Table.Th>Information it asks</Table.Th><Table.Th>In the engine</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {MIXTURE_ROUTES.map((r) => (
              <Table.Tr key={r.id} data-route={r.id}>
                <Table.Th style={{ verticalAlign: "top" }}>{r.route}</Table.Th>
                <Table.Td style={{ verticalAlign: "top" }}>{r.liquid}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}>{r.k}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}>{r.asks}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}>{r.engine}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed" mt={4} data-figure-caption="">
        The routes from the equality of fugacities to the equilibrium ratio, from the most general to the
        simplest; each row is the one above with an assumption added.  The vapour side of every row is
        f_i^V = y_i φ_i^V P.  The last column names the setting of the engine that selects the row.
      </Text>
      <OriginMark of="page"
        note="the rows follow the standard derivation in the reference list; the setting names are the engine's thermoPhysPropDict keywords" />
    </Box>
  );
}

// ---- the map of the family ---------------------------------------------------------------

function MapFigure(): JSX.Element {
  return (
    <Box px="sm" py={8} style={CARD} data-card="mixture-map" data-figure-bench="">
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-mixture-map="" style={{ minWidth: 640 }}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Model</Table.Th><Table.Th>What it asks</Table.Th><Table.Th>Frame</Table.Th>
              <Table.Th>Chapter of the family</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {MIXTURE_MAP.map((m) => (
              <Table.Tr key={m.id} data-model={m.id}>
                <Table.Th style={{ verticalAlign: "top" }}>{m.model}</Table.Th>
                <Table.Td style={{ verticalAlign: "top" }}>{m.asks}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}>{m.frame}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}>{m.chapter}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
        <Table withTableBorder withColumnBorders fz="xs" mt="xs" data-mixture-outside="" style={{ minWidth: 640 }}>
          <Table.Thead>
            <Table.Tr><Table.Th>Outside this family</Table.Th><Table.Th>Treated in</Table.Th></Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {MIXTURE_OUTSIDE.map((o) => (
              <Table.Tr key={o.id} data-outside={o.id}><Table.Th>{o.what}</Table.Th><Table.Td>{o.where}</Table.Td></Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed" mt={4} data-figure-caption="">
        The models of the family by the information each asks, from the most to the least data of the pair.
        All give the same thing to the equations of this chapter, the activity coefficient of each component
        (or, for PC-SAFT, the two fugacity coefficients); the choice among them is a choice of what is known.
      </Text>
      <OriginMark of="page"
        note="the division follows the texts in the list below; the placing of each model in the family's chapters is the page's" />
    </Box>
  );
}

// ---- the worked example: the pair on the engine's run -------------------------------------

const HEAD = (cols: readonly string[]): JSX.Element => (
  <Table.Thead><Table.Tr>{cols.map((c) => <Table.Th key={c}>{c}</Table.Th>)}</Table.Tr></Table.Thead>
);

const PICK = 4;                       // every fourth row of the 41: x1 = 0, 0.1, ..., 1

function CurvesCard({ f }: { f: MixtureFacts }): JSX.Element {
  const R = f.real, I = f.ideal;
  const pts = (xs: readonly number[], ys: readonly number[]) => xs.map((x, i) => [x, ys[i]!] as const);
  return (
    <Box p="xs" style={CARD} data-card="mixture-curves">
      <Title order={5}>Figure 2. Bubble and dew pressure, and activity coefficients (engine run)</Title>
      <Text size="sm" mt={4}>
        Ethanol (1) and water (2) at {MIXTURE_T_K} K.  The engine evaluates the bubble pressure and the
        vapour composition of every liquid composition with the ideal solution (Raoult's law) and with NRTL.
      </Text>
      <OriginMark of="engine" run={liveRun(false, `curves:${R?.P[20] ?? "-"}`)}
        note="the bubble pressure, the vapour composition and the two activity coefficients of every row are the run's" />
      {R && I ? (
        <Stack gap="xs" data-curves="">
          <XYPlot ariaLabel={`Pressure against the mole fraction of ethanol at ${MIXTURE_T_K} K: bubble line with the ideal solution and with NRTL, and the dew lines`}
            xLabel="x (liquid, solid line) or y (vapour, dashed line), mole fraction of ethanol" yLabel="pressure, Pa"
            series={[
              { name: "ideal solution, bubble", color: "var(--mantine-color-gray-6)", line: pts(I.x, I.P) },
              { name: "ideal solution, dew", color: "var(--mantine-color-gray-6)", dash: "5 4", line: pts(I.y, I.P) },
              { name: "NRTL, bubble", color: "var(--mantine-color-blue-6)", line: pts(R.x, R.P) },
              { name: "NRTL, dew", color: "var(--mantine-color-blue-6)", dash: "5 4", line: pts(R.y, R.P) },
            ]} />
          <XYPlot ariaLabel={`Activity coefficients of ethanol and water against the mole fraction of ethanol in the liquid at ${MIXTURE_T_K} K`}
            xLabel="x, liquid mole fraction of ethanol" yLabel="activity coefficient"
            series={[
              { name: "γ ideal solution", color: "var(--mantine-color-gray-6)", line: pts(I.x, I.g1) },
              { name: "γ ethanol, NRTL", color: "var(--mantine-color-blue-6)", line: pts(R.x, R.g1) },
              { name: "γ water, NRTL", color: "var(--mantine-color-orange-6)", dash: "5 4", line: pts(R.x, R.g2) },
            ]} />
        </Stack>
      ) : (
        <Text size="sm" c="dimmed" data-curves-pending="">The curves are drawn when the engine run has ended.</Text>
      )}
      <Text size="xs" c="dimmed" data-figure-caption="">
        Figure 2, top: the pressure of the liquid at its bubble point against its ethanol fraction x (solid)
        and of the vapour at its dew point against its fraction y (dashed), for the ideal solution (grey) and
        for NRTL (blue); both lines of a model meet where the two phases have one composition.  Bottom: the
        activity coefficient of ethanol (blue, solid) and of water (orange, dashed) from NRTL against x, and the
        ideal solution's value of one (grey).  The NRTL bubble line lies above the ideal one at every
        composition: a positive deviation.
      </Text>
    </Box>
  );
}

function ExampleTables({ f, busy, err }: { f: MixtureFacts; busy: boolean; err: string | null }): JSX.Element {
  const R = f.real, I = f.ideal;
  const rows = R ? R.x.map((_, i) => i).filter((i) => i % PICK === 0) : [];
  const gdAt = (i: number) => f.gd.find((g) => g.i === i);
  const a = f.azeo, mc = f.minCurv;
  return (
    <Box p="xs" style={CARD} data-card="mixture-tables">
      <Title order={5}>Table 1. Activity coefficients, excess Gibbs energy and bubble pressure (engine run)</Title>
      <Text size="sm" mt={4}>
        Every fourth row of the engine's forty-one: the composition, the two activity coefficients of NRTL,
        the excess Gibbs energy computed from them, the bubble pressure of NRTL and of the ideal solution,
        and the vapour composition of NRTL.
      </Text>
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">solving the scans</Text></Group>}
      {err && <Text size="xs" c="red" ff="monospace">{err}</Text>}
      <OriginMark of="engine" run={liveRun(busy, `t1:${R?.P[20] ?? "-"}`)}
        note="x, the activity coefficients, both bubble pressures and the vapour composition are the run's" />
      <OriginMark of="page" arithmetic="G^E/RT = x1 ln γ1 + x2 ln γ2"
        note="the excess Gibbs energy column is the page's arithmetic on the engine's coefficients" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-mixture-table="" style={{ minWidth: 640 }}>
          {HEAD(["x ethanol", "γ ethanol", "γ water", "G^E/RT", "P bubble NRTL, kPa", "P bubble ideal, kPa", "y ethanol NRTL"])}
          <Table.Tbody>
            {rows.map((i) => (
              <Table.Tr key={i} data-row={i}>
                <Table.Td>{g3(R!.x[i])}</Table.Td><Table.Td>{g4(R!.g1[i])}</Table.Td><Table.Td>{g4(R!.g2[i])}</Table.Td>
                <Table.Td>{g3(f.GE[i])}</Table.Td><Table.Td>{kPa(R!.P[i])}</Table.Td><Table.Td>{kPa(I!.P[i])}</Table.Td>
                <Table.Td>{g4(R!.y[i])}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      {R && I ? (
        <Text size="sm" data-deviation-read="">
          Both coefficients are above one at every composition and G^E/RT is positive, up to {g3(f.maxGE)}: a
          positive deviation.  At the dilute ends the coefficients are the largest, {g4(R.g1[0])} for ethanol
          in water and {g4(R.g2[R.g2.length - 1])} for water in ethanol, and they fall to one as each
          component becomes the solvent.  The ideal solution's bubble pressure is the straight line between the
          two vapour pressures, {kPa(f.Psat2)} kPa for water and {kPa(f.Psat1)} kPa for ethanol.
        </Text>
      ) : (
        <Text size="sm" c="dimmed" data-deviation-pending="">The coefficients are read when the engine run has ended.</Text>
      )}

      <Title order={5} mt="xs">Table 2. Two checks of the chapter's equations on the engine's numbers</Title>
      <OriginMark of="page"
        arithmetic="P = Σ x γ Psat with Psat taken as the engine's P_bubble at x = 1 and x = 0; y1 = x1 γ1 Psat1 / P; Σ x dlnγ/dx1 by central differences over two rows"
        note="both checks are the page's arithmetic on engine rows; the engine's own P_bubble and y are the other side of each comparison" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-check-table="" style={{ minWidth: 520 }}>
          {HEAD(["check", "largest gap over the rows", "unit", "by"])}
          <Table.Tbody>
            <Table.Tr data-check="raoult"><Table.Td>Raoult: x1 Psat1 + x2 Psat2 against the engine's ideal bubble pressure</Table.Td>
              <Table.Td style={{ textAlign: "right" }}>{sci(f.maxRelGapIdeal)}</Table.Td><Table.Td>relative</Table.Td><Table.Td>page against engine</Table.Td></Table.Tr>
            <Table.Tr data-check="modified-raoult-P"><Table.Td>Modified Raoult: Σ x γ Psat against the engine's NRTL bubble pressure</Table.Td>
              <Table.Td style={{ textAlign: "right" }}>{sci(f.maxRelGapP)}</Table.Td><Table.Td>relative</Table.Td><Table.Td>page against engine</Table.Td></Table.Tr>
            <Table.Tr data-check="modified-raoult-y"><Table.Td>Modified Raoult: x1 γ1 Psat1 / P against the engine's vapour composition</Table.Td>
              <Table.Td style={{ textAlign: "right" }}>{sci(f.maxGapY)}</Table.Td><Table.Td>mole fraction</Table.Td><Table.Td>page against engine</Table.Td></Table.Tr>
            <Table.Tr data-check="gibbs-duhem"><Table.Td>Gibbs-Duhem: x1 dlnγ1/dx1 + x2 dlnγ2/dx1 over the interior rows</Table.Td>
              <Table.Td style={{ textAlign: "right" }}>{sci(f.maxGd)}</Table.Td><Table.Td>against a term of size {g3(f.maxGdTerm)}</Table.Td><Table.Td>page on engine</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
        <Table withTableBorder withColumnBorders fz="xs" mt="xs" data-gd-table="" style={{ minWidth: 520 }}>
          {HEAD(["x ethanol", "Gibbs-Duhem sum", "largest term"])}
          <Table.Tbody>
            {rows.filter((i) => gdAt(i)).map((i) => (
              <Table.Tr key={i} data-gd-row={i}>
                <Table.Td>{g3(R!.x[i])}</Table.Td><Table.Td>{sci(gdAt(i)!.sum)}</Table.Td><Table.Td>{g3(gdAt(i)!.term)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">
        Modified Raoult's law reproduces the engine's bubble pressure and vapour composition from its
        coefficients and the two vapour pressures to the rounding of the output: with the vapour declared an
        ideal gas, the engine's gamma-phi route is the equation of the section Low pressure.  The Gibbs-Duhem
        sum is of the order of a thousandth of the terms it balances; it is the truncation error of a central
        difference over a step of 0.05 in x, and it is smaller by the step's square where the step is smaller.
      </Text>

      <Title order={5} mt="xs">Table 3. The azeotrope and the stability of the liquid</Title>
      <OriginMark of="page"
        arithmetic="the two rows between which y1 − x1 changes sign, and the linear interpolation between them; d²(G_mix/RT)/dx1² = 1/(x1 x2) + d ln(γ1/γ2)/dx1 by central differences"
        note="the azeotrope is read from engine rows and the curvature is computed from engine coefficients; neither is the engine's own result" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-azeo-table="">
          {HEAD(["quantity", "value", "unit", "by"])}
          <Table.Tbody>
            <Table.Tr><Table.Td>row of the largest bubble pressure</Table.Td>
              <Table.Td style={{ textAlign: "right" }}>{f.iPmax !== null && R ? g3(R.x[f.iPmax]) : "—"}</Table.Td><Table.Td>x ethanol</Table.Td><Table.Td>engine row</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>pressure of that row</Table.Td>
              <Table.Td style={{ textAlign: "right" }}>{f.iPmax !== null && R ? kPa(R.P[f.iPmax]) : "—"}</Table.Td><Table.Td>kPa</Table.Td><Table.Td>engine row</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>pressure of pure ethanol</Table.Td>
              <Table.Td style={{ textAlign: "right" }}>{kPa(f.Psat1)}</Table.Td><Table.Td>kPa</Table.Td><Table.Td>engine</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>rows between which y = x</Table.Td>
              <Table.Td style={{ textAlign: "right" }}>{a ? `${g3(a.xLo)} and ${g3(a.xHi)}` : "—"}</Table.Td><Table.Td>x ethanol</Table.Td><Table.Td>page on engine</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>azeotrope, interpolated</Table.Td>
              <Table.Td style={{ textAlign: "right" }}>{a ? g3(a.x) : "—"}</Table.Td><Table.Td>x ethanol</Table.Td><Table.Td>page on engine</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>smallest d²(G_mix/RT)/dx1² over the rows</Table.Td>
              <Table.Td style={{ textAlign: "right" }}>{mc ? g3(mc.c) : "—"}</Table.Td><Table.Td>at x ethanol = {mc ? g3(mc.x) : "—"}</Table.Td><Table.Td>page on engine</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      {a && mc ? (
        <Text size="sm" data-azeo-read="">
          The bubble pressure passes through a maximum of {kPa(R!.P[f.iPmax!])} kPa, above that of pure ethanol,
          and the vapour and the liquid have one composition between x = {g3(a.xLo)} and x = {g3(a.xHi)}: a
          minimum-boiling azeotrope, as a positive deviation large against the difference of the two vapour
          pressures requires.  The curvature of the Gibbs energy of mixing stays positive, its smallest value
          being {g3(mc.c)}: this liquid is one stable phase at every composition at this temperature, and the
          split into two liquids of the section Deviations is not reached.
        </Text>
      ) : (
        <Text size="sm" c="dimmed" data-azeo-pending="">The azeotrope and the curvature are read when the engine run has ended.</Text>
      )}
    </Box>
  );
}

// ---- the problems: statement, then the worked solution, apart and folded -----------------

const f1 = (v: number): string => v.toFixed(1);
const f3 = (v: number): string => v.toFixed(3);

/** The worked solution of each problem, as lines; exported so a test reads the numbers. */
export function problemSolutions(): Readonly<Record<number, { lines: string[]; error: string }>> {
  const B = MIXTURE_PROBLEM;
  const m = solveMargules(), e = solveExcess(), r = solveReference(), s = solveStability();
  return {
    1: {
      lines: [
        `γ1 = exp(${B.A} × ${f1(m.x2)}²) = ${g4(m.g1)}; γ2 = exp(${B.A} × ${f1(m.x1)}²) = ${g4(m.g2)}.`,
        `p1 = ${f1(m.x1)} × ${g4(m.g1)} × ${B.P1} = ${f1(m.p1)} kPa; p2 = ${f1(m.x2)} × ${g4(m.g2)} × ${B.P2} = ${f1(m.p2)} kPa; P = ${f1(m.P)} kPa; y1 = ${g4(m.y1)}.`,
        `Ideal solution at the same x1: ${f1(m.ideal)} kPa; the positive deviation raises the pressure by ${f1(m.P - m.ideal)} kPa.`,
        `An azeotrope needs A > |ln(P1/P2)| = ${g4(Math.abs(m.ratio))}; A = ${B.A} satisfies it.  At the azeotrope γ1 P1 = γ2 P2 gives A (1 − 2 x1) = ln(P2/P1), so x1 = ${g4(m.xAz)}.`,
        `P_az = γ1 P1 = ${f1(m.PAz)} kPa, and γ2 P2 = ${f1(m.PAz2)} kPa is the same number: a maximum-pressure azeotrope, above both pure vapour pressures.`,
      ],
      error: "Using the vapour pressure ratio alone, as for an ideal solution, predicts no azeotrope and a bubble pressure of "
        + `${f1(m.ideal)} kPa.  The existence of the azeotrope depends on the size of the deviation against ln(P1/P2), `
        + "not on either alone.",
    },
    2: {
      lines: [
        `n G^E/RT = B n1 n2 / n.  Then ∂/∂n1 = B n2 (n − n1)/n² = B x2², so ln γ1 = B x2²; likewise ln γ2 = B x1².`,
        `At x1 = ${B.x1b}: ln γ1 = ${B.B} × ${g3(e.x2)}² = ${f3(e.l1)}, ln γ2 = ${B.B} × ${B.x1b}² = ${f3(e.l2)}; γ1 = ${g4(Math.exp(e.l1))}, γ2 = ${g4(Math.exp(e.l2))}.`,
        `Check by the sum: x1 ln γ1 + x2 ln γ2 = ${f3(e.check)}, and B x1 x2 = ${f3(e.GE)}.`,
        `At infinite dilution of 1 (x1 → 0): ln γ1∞ = B = ${B.B}, γ1∞ = ${g4(Math.exp(B.B))}; the same for component 2 by symmetry.`,
        `Gibbs-Duhem: d ln γ1/dx1 = −2 B x2 = ${f3(e.d1)}; d ln γ2/dx1 = 2 B x1 = ${f3(e.d2)}; x1 (${f3(e.d1)}) + x2 (${f3(e.d2)}) = ${f3(e.gd)}.`,
      ],
      error: "Differentiating G^E/RT with respect to x1 and calling the result ln γ1 gives B (1 − 2 x1), which is "
        + "ln(γ1/γ2) and not ln γ1.  The coefficient is the derivative with respect to the moles at constant "
        + "other moles, which is the derivative against x1 only after the term of the other component is added back.",
    },
    3: {
      lines: [
        `v (P − Psat) = ${B.vL}×10⁻⁶ m³/mol × ${(B.P - B.Psat) * 100} kPa = ${f1(r.exponent * 8.314462618 * B.T)} J/mol; divided by RT = ${f1(8.314462618 * B.T)} J/mol the exponent is ${g4(r.exponent)} and the Poynting factor is ${g4(r.poy)}.`,
        `K (gamma-phi) = γ Psat φsat Poynting / (φV P) = ${B.gamma} × ${B.Psat} × ${B.phiSat} × ${g4(r.poy)} / (${B.phiV} × ${B.P}) = ${g4(r.K)}.`,
        `K (modified Raoult) = γ Psat / P = ${B.gamma} × ${B.Psat} / ${B.P} = ${g4(r.Kmr)}.`,
        `The factors are φsat = ${B.phiSat} (lowers K by ${f1(100 * (1 - B.phiSat))} %), 1/φV = ${g4(r.fPhiV)} (raises it by ${f1(100 * (r.fPhiV - 1))} %) and Poynting = ${g4(r.poy)} (raises it by ${f1(100 * (r.poy - 1))} %); the ratio ${g4(r.K / r.Kmr)} is their product.`,
        "The vapour's non-ideality φV is the largest correction, the Poynting factor the smallest; the first two nearly cancel.",
      ],
      error: "Using φV for the vapour but dropping φsat from the reference, which looks consistent, leaves "
        + `K = ${g4(r.Kmr / B.phiV * r.poy)}, ${f1(100 * (r.Kmr / B.phiV * r.poy / r.K - 1))} % off: the saturated vapour is itself non-ideal, `
        + "and the two coefficients are written together because they cancel in the limit of low pressure.",
    },
    4: {
      lines: [
        `d²(G_mix/RT)/dx1² = 1/(x1 x2) − 2A.  At x1 = 0.5 and A = ${B.A4a}: 4 − ${f1(2 * s.a.A)} = ${f1(s.a.cHalf)} < 0.  The liquid is unstable at that composition.`,
        `The curvature vanishes where x1 x2 = 1/(2A) = ${g4(1 / (2 * s.a.A))}, so x1 = ½ (1 ± √(1 − 2/A)) = ${g4(s.a.xs![0]!)} and ${g4(s.a.xs![1]!)}.`,
        `Between these two compositions (the spinodals) the liquid cannot exist as one phase; the coexisting liquids lie outside them, on the common tangent.`,
        `A = ${B.A4b}: the curvature at x1 = 0.5 is 4 − ${f1(2 * s.b.A)} = ${f1(s.b.cHalf)} > 0, and as 2A < 4 it is positive at every x1: one stable liquid.`,
      ],
      error: "The compositions of the spinodals are not those of the two liquids in equilibrium; the liquids lie outside the "
        + "spinodals, where the common tangent touches the curve.  Reading the spinodals as the solubility limits "
        + "understates the miscibility gap's width.",
    },
  };
}

function Problems(): JSX.Element {
  const sol = problemSolutions();
  return (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["page", "assumption"]}
        assumed="the states of the four problems, the one-parameter forms of G^E and the ideal-gas vapour where a statement says so"
        arithmetic="the equations of the sections above, evaluated on the numbers of each statement"
        note="the problems are on states that appear nowhere else in the chapter; their solutions are the page's arithmetic" />
      {MIXTURE_PROBLEMS.map((p) => (
        <Box key={p.n} p="xs" style={CARD} data-problem={p.n}>
          <Title order={5}>Problem {p.n}. {p.title}</Title>
          <Text size="sm" mt={4} data-problem-statement=""><TexText text={p.statement} /></Text>
          <details data-problem-solution="" style={{ marginTop: 6 }}>
            <summary style={{ cursor: "pointer", fontSize: "var(--mantine-font-size-sm)" }}>Worked solution</summary>
            <Stack gap={2} mt={4}>
              {sol[p.n]!.lines.map((l) => <Text key={l} size="sm">{l}</Text>)}
              <Text size="sm" c="dimmed">Frequent error. {sol[p.n]!.error}</Text>
            </Stack>
          </details>
        </Box>
      ))}
    </Stack>
  );
}

// ---- the chapter ---------------------------------------------------------------------

/** The sections of the chapter, as data; exported so a test reads the table of contents. */
export function mixtureBlocks(parts: {
  system: React.ReactNode; routes: React.ReactNode; curves: React.ReactNode; tables: React.ReactNode;
  map: React.ReactNode; problems: React.ReactNode;
}): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: MIXTURE_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("system", 1, bench(parts.system)),
    section("routes", 2, bench(parts.routes)),
    section("low-pressure", 3),
    section("activity", 4),
    section("deviations", 5),
    section("map", 6, bench(parts.map)),
    section("example", 7, bench(parts.curves), bench(parts.tables)),
    { id: "problems", title: "Problems", pieces: [bench(parts.problems)] },
  ];
}

export function MixtureEquilibriumTool({ result }: { result?: RunResult | null } = {}): JSX.Element {
  const run = useCaseFilesRun(result === undefined ? () => mixtureCase() : null, "mixture-equilibrium", "choupoProps");
  const res = result === undefined ? run.result : result;
  const f = useMemo(() => mixtureFacts(res), [res]);
  const busy = result === undefined && run.busy;
  const R = f.real, I = f.ideal;

  const doc: LessonDoc = {
    form: "handbook",
    title: "A liquid mixture and its vapour: fugacity, activity and the models",
    question: MIXTURE_OPENING,
    openingNumber: R && I ? (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Ethanol and water at {MIXTURE_T_K} K and an equimolar liquid: the engine's NRTL gives activity
          coefficients of {g4(R.g1[20])} and {g4(R.g2[20])}, a bubble pressure of {kPa(R.P[20])} kPa, against
          {" "}{kPa(I.P[20])} kPa for the ideal solution.
        </Text>
        <OriginMark of="engine" run={liveRun(busy, `open:${R.P[20]}`)} />
      </Group>
    ) : (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm" c="dimmed">The example's numbers are written here when the engine run has ended.</Text>
        <OriginMark of="engine" run={liveRun(busy, "open:-")} />
      </Group>
    ),
    steps: MIXTURE_STEPS,
    quiz: [],
    limits: MIXTURE_LIMITS,
    blocks: mixtureBlocks({
      system: <MixtureSystemFigure />,
      routes: <RoutesFigure />,
      curves: <CurvesCard f={f} />,
      tables: <ExampleTables f={f} busy={busy} err={result === undefined ? run.err : null} />,
      map: <MapFigure />,
      problems: <Problems />,
    }),
  };
  return <LessonDocument tool="mixture-equilibrium" doc={doc} />;
}
