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
  PhaseContactTool -- the chapter "Two phases in counter-current contact",
  the FIRST chapter of the Absorption and extraction family (tool id
  `phase-contact`; BACKLOG C674), in the handbook form (lessonDocument.tsx).

  THE TASK, in one sentence: given two phases that do not mix and a solute
  that passes from one to the other, write the solute balance of the whole
  equipment and of a section, set the equilibrium beside it, and find the
  least solvent -- before any method for the number of stages or the height.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The worked example is a live
  run of steady/absorption/absorber01_NH3_water as shipped
  (phaseContactFacts.contactFacts).  The ratios, the balance sides, the
  operating line checked against the engine's stages, the driving forces, the
  minimum solvent and the four problems are arithmetic of the page, each under
  an origin mark that says so.

  THE PROBLEMS are open: a statement on a new state and, apart from it and
  folded, the worked solution with the error most often made.  There is no
  multiple-choice quiz on this chapter.
\*---------------------------------------------------------------------------*/

import { Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun, type DictOverride } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import {
  CONTACT_LIMITS, CONTACT_OPENING, CONTACT_PROBLEM, CONTACT_PROBLEMS, CONTACT_STEPS,
} from "./phaseContactLesson.js";
import {
  CONTACT_WITNESS, contactFacts, drivingForces, minimumSolvent, solveExtraction, solveMinimum,
  solveScrubber, solveStripping, type ContactFacts,
} from "./phaseContactFacts.js";

export const CONTACT_THEORY_LABEL = "sec:phase-contact";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const g3 = sig(3), g4 = sig(4);
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const NO_OVERRIDES: readonly DictOverride[] = [];

function liveRun(busy: boolean, key: string): EngineRun {
  return { mode: "live", case: CONTACT_WITNESS, busy, runKey: key };
}

// ---- the first figure: the four streams and the boundary --------------------------

/** The column as a schematic: two phases in opposite directions, the four streams, the boundary of the
 *  whole-equipment balance and one plane of the section balance.  Drawn with the absorption orientation. */
export function ContactColumnFigure(): JSX.Element {
  const ink = "currentColor";
  const t = { fontSize: 10, fill: ink } as const;
  return (
    <Box px="sm" py={8} style={CARD} data-card="contact-column" data-figure-bench="">
      <svg viewBox="0 0 360 300" width="100%" style={{ maxWidth: 440, display: "block", margin: "0 auto" }}
        role="img" aria-label="Counter-current column: the feed phase enters at the bottom left, rises along the column and leaves at the top left; the solvent phase enters at the top right, falls and leaves at the bottom right; the solute passes from the feed phase to the solvent phase; a dashed boundary encloses the column">
        <defs>
          <marker id="contact-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
            <path d="M0,0 L7,3.5 L0,7 z" fill={ink} />
          </marker>
        </defs>
        <rect x={100} y={30} width={160} height={240} fill="none" stroke={ink} strokeWidth={1} strokeDasharray="5 3" />
        <rect x={135} y={50} width={90} height={200} fill="none" stroke={ink} strokeWidth={1.5} />
        {/* feed phase: in at the bottom left, rises along the left of the column, out at the top left */}
        <line x1={14} y1={225} x2={135} y2={225} stroke={ink} strokeWidth={1.3} markerEnd="url(#contact-arrow)" />
        <line x1={145} y1={238} x2={145} y2={64} stroke={ink} strokeWidth={1.3} markerEnd="url(#contact-arrow)" />
        <line x1={135} y1={75} x2={14} y2={75} stroke={ink} strokeWidth={1.3} markerEnd="url(#contact-arrow)" />
        {/* solvent phase: in at the top right, falls along the right of the column, out at the bottom right */}
        <line x1={346} y1={75} x2={225} y2={75} stroke={ink} strokeWidth={1.3} markerEnd="url(#contact-arrow)" />
        <line x1={215} y1={62} x2={215} y2={236} stroke={ink} strokeWidth={1.3} markerEnd="url(#contact-arrow)" />
        <line x1={225} y1={225} x2={346} y2={225} stroke={ink} strokeWidth={1.3} markerEnd="url(#contact-arrow)" />
        <text x={14} y={211} {...t}>feed phase in</text>
        <text x={14} y={244} {...t}>F_s, Y_in</text>
        <text x={14} y={61} {...t}>feed phase out</text>
        <text x={14} y={94} {...t}>F_s, Y_out</text>
        <text x={346} y={61} textAnchor="end" {...t}>solvent phase in</text>
        <text x={346} y={94} textAnchor="end" {...t}>S_s, X_in</text>
        <text x={346} y={211} textAnchor="end" {...t}>solvent phase out</text>
        <text x={346} y={244} textAnchor="end" {...t}>S_s, X_out</text>
        <line x1={135} y1={150} x2={225} y2={150} stroke={ink} strokeWidth={1} strokeDasharray="2 2" />
        <text x={180} y={143} textAnchor="middle" {...t}>plane: Y, X</text>
        <line x1={155} y1={110} x2={205} y2={110} stroke={ink} strokeWidth={1.1} markerEnd="url(#contact-arrow)" />
        <text x={180} y={104} textAnchor="middle" {...t}>solute</text>
        <text x={180} y={264} textAnchor="middle" {...t}>plates or packing</text>
        <text x={180} y={289} textAnchor="middle" {...t}>boundary of the overall balance</text>
      </svg>
      <Text size="xs" c="dimmed" mt={4} data-figure-caption="">
        The four streams of a counter-current contactor and the boundary of the overall solute balance.  F_s and
        S_s are the flows of the feed phase and of the solvent phase freed of solute, in kmol/h or kg/h; Y and X
        are the solute ratios of the two phases, in the same units per unit of solute-free phase.  The drawing
        has the feed phase entering at the bottom, as the gas of an absorber does; in a stripper the feed
        phase is the liquid and enters at the top, and in an extractor the denser liquid flows down.  The
        balances do not depend on the orientation.  The two vertical arrows inside the column are the two phases
        moving in opposite directions; the dashed line across it is a plane at which the balance of the
        second section is written.
      </Text>
      <OriginMark of="page" note="a schematic of the balance; it carries no number of the engine" />
    </Box>
  );
}

// ---- the figure of variants -------------------------------------------------------

/** The variants, as data: a test reads the cells and the chapters named. */
export const CONTACT_VARIANTS = [
  { id: "physical", variant: "Physical absorption",
    phases: "feed phase a gas, solvent phase a liquid; the solute dissolves",
    equilibrium: "Henry's law, y = K x with K = H / P; K rises with temperature",
    treated: "Stages (Kremser), Height (transfer units), Coefficients (film and overall)",
    engine: "absorber; case absorber01_NH3_water, acetone05_luyben_absorber" },
  { id: "chemical", variant: "Chemical absorption",
    phases: "gas into a liquid in which the solute reacts",
    equilibrium: "the dissolved solute is held as a product; Y* lies far below that of physical dissolution; the rate is raised by an enhancement factor",
    treated: "Coefficients (enhancement factor), Height",
    engine: "packedAbsorber, with the enhancement factor along the bed; case packedAbsorber05_CO2_NaOH_reactive" },
  { id: "stripping", variant: "Stripping, desorption",
    phases: "feed phase a liquid, solvent phase a gas or steam; the solute leaves the liquid",
    equilibrium: "the same Henry's law; the operating line lies on the other side of the equilibrium line",
    treated: "Stages (stripping factor), Height",
    engine: "stripper; case stripper01_NH3_water" },
  { id: "extraction-dilute", variant: "Liquid-liquid extraction, dilute solute",
    phases: "feed liquid and extraction solvent, immiscible",
    equilibrium: "distribution coefficient, y = K x in mass or mole ratios",
    treated: "Extraction (balances and minimum solvent), Stages",
    engine: "extractor; case extract03_acetic_acid_mibk_perry" },
  { id: "extraction-ternary", variant: "Liquid-liquid extraction, partly miscible",
    phases: "feed liquid and solvent that dissolve partly in one another",
    equilibrium: "tie lines on a ternary diagram; the solute-free flows are not constant",
    treated: "Extraction (difference point, Hunter-Nash)",
    engine: "extractor; case extract01_ethanol_water_benzene" },
] as const;

/** How the contact is made: the same lines, a different count. */
export const CONTACT_EQUIPMENT = [
  { id: "plates", title: "Plate or tray column", result: "number of ideal stages, then an efficiency", chapter: "Stages" },
  { id: "packing", title: "Packed column", result: "height as N_OG times H_OG, or ideal stages times HETP", chapter: "Height" },
  { id: "mixer-settler", title: "Mixer-settler cascade", result: "number of stages, each a mixer followed by a decanter", chapter: "Extraction" },
] as const;

function VariantsFigure(): JSX.Element {
  return (
    <Box px="sm" py={8} style={CARD} data-card="contact-variants" data-figure-bench="">
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-contact-variants="" style={{ minWidth: 720 }}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th style={{ width: "16%" }}>Variant</Table.Th>
              <Table.Th style={{ width: "20%" }}>Phases and transfer</Table.Th>
              <Table.Th style={{ width: "24%" }}>What changes: the equilibrium line</Table.Th>
              <Table.Th style={{ width: "20%" }}>Chapters of the family that treat it</Table.Th>
              <Table.Th style={{ width: "20%" }}>In the engine</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {CONTACT_VARIANTS.map((v) => (
              <Table.Tr key={v.id} data-variant={v.id}>
                <Table.Th style={{ verticalAlign: "top" }}>{v.variant}</Table.Th>
                <Table.Td style={{ verticalAlign: "top" }}>{v.phases}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}>{v.equilibrium}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}>{v.treated}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}>{v.engine}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
        <Table withTableBorder withColumnBorders fz="xs" mt="xs" data-contact-equipment="" style={{ minWidth: 720 }}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Contacting equipment</Table.Th><Table.Th>What the design gives</Table.Th><Table.Th>Chapter</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {CONTACT_EQUIPMENT.map((e) => (
              <Table.Tr key={e.id} data-equipment={e.id}>
                <Table.Th>{e.title}</Table.Th><Table.Td>{e.result}</Table.Td><Table.Td>{e.chapter}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed" mt={4} data-figure-caption="">
        The variants of the operation and what each changes.  The operating line is the same in every row; the
        equilibrium line, and with it the minimum solvent and the driving force, belongs to the row.  The lines
        of the first column are straight in mole fractions only for a dilute solute.
      </Text>
      <OriginMark of="page"
        note="the division follows the usual division of the texts in the list below; the placing of the engine's units and cases in the cells is the page's" />
    </Box>
  );
}

// ---- the worked example: one column on the engine's run ---------------------------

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

function BalanceCard({ f, busy, err }: { f: ContactFacts; busy: boolean; err: string | null }): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card="contact-balance">
      <Title order={5}>Table 1. Solute balance of the whole column (engine run)</Title>
      <Text size="sm" mt={4}>
        Gas of ammonia in nitrogen meets pure water in six ideal stages at 1 atm, the gas entering at the
        bottom and the water at the top.  Nitrogen stays in the gas and water stays in the liquid, so the
        solute-free flows are the nitrogen of the gas and the water of the liquid.  The case is run as shipped.
      </Text>
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">solving the column</Text></Group>}
      {err && <Text size="xs" c="red" ff="monospace">{err}</Text>}
      <OriginMark of="engine" run={liveRun(busy, `bal:${f.recoveryEngine ?? "-"}`)}
        note="stream flows, compositions and the recovery of the unit are the run's" />
      <OriginMark of="page"
        arithmetic="F_s = nitrogen flow of the gas; S_s = water flow of the liquid; Y = ammonia / nitrogen; X = ammonia / water; the two sides of the balance; recovery = 1 − Y_out / Y_in"
        note="the solute-free flows, the ratios and the two sides of the balance are the page's arithmetic on engine flows" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-contact-table="">
          {HEAD}
          <Table.Tbody>
            <Row what="gas fed" value={g4(f.gasFeed)} unit="kmol/h" by="engine" />
            <Row what="water fed" value={g4(f.solventFlow)} unit="kmol/h" by="engine" />
            <Row what="gas leaving" value={g4(f.cleanGasFlow)} unit="kmol/h" by="engine" />
            <Row what="liquid leaving" value={g4(f.richLiquidFlow)} unit="kmol/h" by="engine" />
            <Row what="temperature of the water fed" value={g4(f.T_solvent)} unit="K" by="engine" />
            <Row what="feed phase freed of solute, F_s (nitrogen of the gas fed)" value={g4(f.Fs)} unit="kmol/h" by="page" />
            <Row what="nitrogen of the gas leaving" value={g4(f.FsOut)} unit="kmol/h" by="page" />
            <Row what="solvent phase freed of solute, S_s (water fed)" value={g4(f.Ss)} unit="kmol/h" by="page" />
            <Row what="water of the liquid leaving" value={g4(f.SsOut)} unit="kmol/h" by="page" />
            <Row what="Y_in" value={g4(f.Y_in)} unit="kmol NH3 / kmol N2" by="page" />
            <Row what="Y_out" value={g4(f.Y_out)} unit="kmol NH3 / kmol N2" by="page" />
            <Row what="X_in" value={g4(f.X_in)} unit="kmol NH3 / kmol water" by="page" />
            <Row what="X_out" value={g4(f.X_out)} unit="kmol NH3 / kmol water" by="page" />
            <Row what="solute lost by the gas, F_s (Y_in − Y_out)" value={g4(f.feedSide)} unit="kmol/h" by="page" />
            <Row what="solute gained by the liquid, S_s (X_out − X_in)" value={g4(f.solventSide)} unit="kmol/h" by="page" />
            <Row what="recovery of ammonia, 1 − Y_out / Y_in" value={g4(f.recoveryPage)} unit="-" by="page" />
            <Row what="recovery of ammonia, reported by the unit" value={g4(f.recoveryEngine)} unit="-" by="engine" />
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">
        The two sides of the solute balance are one number, and the recovery from the ratios is the unit's
        figure: the balance of the first section is satisfied by the engine's solution without having been
        imposed on the page.
      </Text>
    </Box>
  );
}

function StagesCard({ f }: { f: ContactFacts }): JSX.Element {
  const D = drivingForces(f), M = minimumSolvent(f);
  const first = f.rows[0], last = f.rows[f.rows.length - 1];
  return (
    <Box p="xs" style={CARD} data-card="contact-stages">
      <Title order={5}>Table 2. Operating line and equilibrium, stage by stage (engine run)</Title>
      <Text size="sm" mt={4}>
        The engine publishes the temperature and the ammonia mole fractions of the liquid and of the gas
        leaving each stage, numbered from the top.  The gas arriving at a stage is the gas leaving the stage
        below it, and at the bottom the gas fed.  The operating line of the second section, written from the top
        of the column to the plane below each stage, gives that gas ratio from the liquid ratio alone.
      </Text>
      <OriginMark of="engine" run={liveRun(false, `stg:${first?.x ?? "-"}`)}
        note="the stage temperature and the two mole fractions of each stage are the run's profile" />
      <OriginMark of="page"
        arithmetic="X = x / (1 − x); Y = y / (1 − y); Y on the line = Y_out + (S_s / F_s)(X − X_in); K = y / x"
        note="the ratios, the operating line and the equilibrium ratio of each stage are the page's arithmetic on the profile" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-stage-table="" style={{ minWidth: 560 }}>
          <Table.Thead><Table.Tr>
            <Table.Th>stage</Table.Th><Table.Th>T, K</Table.Th><Table.Th>x, liquid out</Table.Th>
            <Table.Th>y, gas out</Table.Th><Table.Th>X</Table.Th><Table.Th>K = y / x</Table.Th>
            <Table.Th>Y arriving, engine</Table.Th><Table.Th>Y on the operating line</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {f.rows.map((r) => (
              <Table.Tr key={r.stage} data-stage={r.stage}>
                <Table.Td>{r.stage}</Table.Td><Table.Td>{g4(r.T)}</Table.Td><Table.Td>{g4(r.x)}</Table.Td>
                <Table.Td>{g4(r.y)}</Table.Td><Table.Td>{g4(r.X)}</Table.Td><Table.Td>{g3(r.K)}</Table.Td>
                <Table.Td>{g4(r.Yarriving)}</Table.Td><Table.Td>{g4(r.YonLine)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">
        The last two columns agree at every plane: the operating line is a balance, and the engine's stages
        lie on it.  The column K = y / x is not constant.  The heat of dissolution of ammonia warms the liquid
        from {g4(f.T_solvent)} K at the top to a maximum inside the column, and K rises with it, so the
        engine's equilibrium line is a different line at each stage.
      </Text>
      <Title order={5} mt="xs">Table 3. Driving force and minimum solvent</Title>
      <OriginMark of={["engine", "page"]} run={liveRun(false, `min:${f.K_feed ?? "-"}`)}
        arithmetic="Δ_in = Y_out − Y*(X_in) with Y*(0) = 0; Δ_out = Y_in − Y of the last stage; Y*(X) = K X / (1 + (1 − K) X); X*_out = Y_in / (K − (1 − K) Y_in); (S_s / F_s)min = (Y_in − Y_out) / (X*_out − X_in)"
        note="K at the feed temperature is the unit's kpi; the last stage's y is the engine's equilibrium with the liquid leaving, at its own temperature" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-force-table="">
          {HEAD}
          <Table.Tbody>
            <Row what="K at the feed temperature" value={g4(f.K_feed)} unit="-" by="engine" />
            <Row what="K at stage 1 (top)" value={g3(first?.K)} unit="-" by="page" />
            <Row what={`K at stage ${last?.stage ?? "N"} (bottom)`} value={g3(last?.K)} unit="-" by="page" />
            <Row what="Δ_in, driving force where the water enters" value={g4(D?.deltaIn)} unit="kmol/kmol" by="page" />
            <Row what="Δ_out, where the liquid leaves, with the engine's K" value={g4(D?.deltaOut)} unit="kmol/kmol" by="page" />
            <Row what="Δ_out if the column were at K of the feed temperature" value={g4(D?.deltaOutIsothermal)} unit="kmol/kmol" by="page" />
            <Row what="X*_out, liquid in equilibrium with the gas fed (K of the feed temperature)" value={g4(M?.Xstar)} unit="kmol/kmol" by="page" />
            <Row what="(S_s / F_s)min" value={g4(M?.ratioMin)} unit="-" by="page" />
            <Row what="S_s,min" value={g4(M?.SsMin)} unit="kmol/h" by="page" />
            <Row what="water fed over S_s,min" value={g3(M?.multiple)} unit="-" by="page" />
          </Table.Tbody>
        </Table>
      </Box>
      {D && M ? (
        <Text size="sm" data-forces-read="">
          At the top the driving force is the whole of Y_out, {g4(D.deltaIn)}, because the water enters free of
          ammonia.  At the bottom it would be {g4(D.deltaOutIsothermal)} at the equilibrium ratio of the feed
          temperature, and the engine's warm liquid leaves with {g4(D.deltaOut)}: the heat of dissolution takes
          the driving force at that end almost to zero.  The water fed is {g3(M.multiple)} times the minimum of the
          cold column, and the engine's column recovers {g3(f.recoveryEngine)} of the ammonia, because the
          minimum of the warm column is higher than that of the cold one.
        </Text>
      ) : (
        <Text size="sm" c="dimmed" data-forces-pending="">
          The driving forces and the minimum are written here when the engine run has ended.
        </Text>
      )}
    </Box>
  );
}

// ---- the problems: statement, then the worked solution, apart and folded -----------

const f0 = (v: number): string => v.toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const f1 = (v: number): string => v.toFixed(1);
const f2 = (v: number): string => v.toFixed(2);

/** The worked solution of each problem, as lines; exported so a test reads the numbers. */
export function problemSolutions(): Readonly<Record<number, { lines: string[]; error: string }>> {
  const B = CONTACT_PROBLEM;
  const a = solveScrubber(), m = solveMinimum(), s = solveStripping(), e = solveExtraction();
  return {
    1: {
      lines: [
        `F_s = ${B.gas} × (1 − ${B.yIn}) = ${f0(a.Fs)} kmol/h of dry air.`,
        `Y_in = ${B.yIn} / (1 − ${B.yIn}) = ${g4(a.Yin)}; acetone fed ${f1(a.soluteIn)} kmol/h; removed ${f1(a.absorbed)} kmol/h; Y_out = (1 − ${B.recovery}) × ${g4(a.Yin)} = ${g4(a.Yout)}.`,
        `X_out = ${f1(a.absorbed)} / ${B.water} = ${g4(a.Xout)} kmol acetone / kmol water; x_out = ${g4(a.Xout)} / (1 + ${g4(a.Xout)}) = ${g4(a.xout)}.`,
        `Gas leaving = ${f0(a.Fs)} + ${f1(a.soluteIn - a.absorbed)} = ${f1(a.gasOut)} kmol/h, with y_out = ${g4(a.yOut)}; liquid leaving = ${B.water} + ${f1(a.absorbed)} = ${f1(a.liquidOut)} kmol/h.`,
      ],
      error: `Taking y_out as ${B.yIn} × (1 − ${B.recovery}) = ${g4(a.wrongY)} assumes the gas flow is unchanged; the correct value is ${g4(a.yOut)}.  `
        + `Dividing the acetone by the water and calling the result the mole fraction gives ${g4(a.wrongX)} in place of ${g4(a.xout)}: `
        + "the ratio and the mole fraction differ by the factor 1 + X, and the difference grows with the concentration.",
    },
    2: {
      lines: [
        `X*_out = Y_in / (K − (1 − K) Y_in) = ${g4(a.Yin)} / (${B.K} − ${f2(1 - B.K)} × ${g4(a.Yin)}) = ${g4(m.Xstar)}.`,
        `(S_s / F_s)min = (${g4(a.Yin)} − ${g4(a.Yout)}) / ${g4(m.Xstar)} = ${g4(m.ratioMin)}.`,
        `Minimum water = ${g4(m.ratioMin)} × ${f0(a.Fs)} = ${f1(m.SsMin)} kmol/h.`,
        `At ${B.multiple} times the minimum: ${f1(m.Ss)} kmol/h; X_out = ${f1(a.absorbed)} / ${f1(m.Ss)} = ${g4(m.Xout)} kmol acetone / kmol water.`,
        `Check against Problem 1: ${B.water} kmol/h is ${g3(B.water / m.SsMin)} times this minimum.`,
      ],
      error: `Working in mole fractions and total flows, (${B.yIn} − ${g4(a.wrongY)}) / (${B.yIn} / ${B.K}) × ${B.gas} = ${f1(m.wrongSsMin)} kmol/h, `
        + `a minimum ${f1(100 * (m.wrongSsMin / m.SsMin - 1))} % too high: the flows of the operating line are the solute-free flows.`,
    },
    3: {
      lines: [
        `L_s = ${B.liquid} × (1 − ${B.xIn}) = ${f1(s.Ls)} kmol/h; Y_in = ${g4(s.Yin)}, Y_out = ${g4(s.Yout)} (liquid ratios).`,
        `Solute removed = ${f1(s.Ls)} × (${g4(s.Yin)} − ${g4(s.Yout)}) = ${g4(s.removed)} kmol/h.`,
        `The air leaving cannot exceed equilibrium with the liquid entering: y = ${B.Kstrip} × ${B.xIn} = ${g4(s.yEq)}, a ratio of ${g4(s.GstarRatio)}.`,
        `Minimum air = ${g4(s.removed)} / ${g4(s.GstarRatio)} = ${g4(s.Gmin)} kmol/h.`,
        `At ${B.airMultiple} times the minimum: ${g4(s.G)} kmol/h of air; ratio leaving = ${g4(s.removed)} / ${g4(s.G)} = ${g4(s.GoutRatio)}; y_out = ${g4(s.yOut)}.`,
      ],
      error: `Applying y = K x to the ratios, ${B.Kstrip} × ${g4(s.Yin)} = ${g4(B.Kstrip * s.Yin)} in place of ${g4(s.GstarRatio)}, gives a minimum of ${g4(s.wrongGmin)} kmol/h, `
        + `${f1(100 * (s.wrongGmin / s.Gmin - 1))} % too high.  The straight line is in mole fractions; in ratios it is the curve of the section Equilibrium line, `
        + "and the check that y_out stays below the equilibrium value is the quickest test of a stripping result.",
    },
    4: {
      lines: [
        `Solute ${f0(e.solute)} kg/h, water ${f0(e.carrier)} kg/h; Y_in = ${f0(e.solute)} / ${f0(e.carrier)} = ${g4(e.Yin)} kg/kg.`,
        `Solute removed = ${B.removal} × ${f0(e.solute)} = ${f0(e.removed)} kg/h; Y_out = ${g4(e.Yout)}.`,
        `Solvent leaving in equilibrium with the feed: X*_out = ${B.m} × ${g4(e.Yin)} = ${g4(e.Xstar)}; S_s,min = ${f0(e.removed)} / ${g4(e.Xstar)} = ${f0(e.SsMin)} kg/h.`,
        `At ${B.solventMultiple} times: S_s = ${f0(e.Ss)} kg/h; X_out = ${g4(e.Xout)}; extract = ${f0(e.Ss)} + ${f0(e.removed)} = ${f0(e.extract)} kg/h with ${g4(100 * e.wExtract)} % by mass of solute.`,
        `Raffinate = ${f0(e.carrier)} + ${f0(e.solute - e.removed)} = ${f0(e.raffinate)} kg/h with ${g4(100 * e.wRaffinate)} % of solute.`,
      ],
      error: `Reading the distribution the other way round, X* = Y_in / ${B.m}, gives a minimum of ${f0(e.wrongSsMin)} kg/h in place of ${f0(e.SsMin)}.  `
        + "A solute that prefers the solvent needs less of it than the water it leaves; a result that asks for several "
        + "times the feed in solvent signals the inversion.",
    },
  };
}

function Problems(): JSX.Element {
  const sol = problemSolutions();
  return (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["page", "assumption"]}
        assumed="the states of the four problems and the equilibrium relation given in each statement"
        arithmetic="the balances of the sections above, evaluated on the numbers of each statement"
        note="the problems are on states that appear nowhere else in the chapter; their solutions are the page's arithmetic" />
      {CONTACT_PROBLEMS.map((p) => (
        <Box key={p.n} p="xs" style={CARD} data-problem={p.n}>
          <Title order={5}>Problem {p.n}. {p.title}</Title>
          <Text size="sm" mt={4} data-problem-statement="">{p.statement}</Text>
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
export function contactBlocks(parts: {
  system: React.ReactNode; variants: React.ReactNode; balance: React.ReactNode; stages: React.ReactNode;
  problems: React.ReactNode;
}): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: CONTACT_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("system", 1, bench(parts.system)),
    section("operating-line", 2),
    section("equilibrium", 3),
    section("minimum", 4),
    section("driving-force", 5),
    section("variants", 6, bench(parts.variants)),
    section("example", 7, bench(parts.balance), bench(parts.stages)),
    { id: "problems", title: "Problems", pieces: [bench(parts.problems)] },
  ];
}

export function PhaseContactTool({ result }: { result?: RunResult | null } = {}): JSX.Element {
  const run = useMethodRun(result === undefined ? CONTACT_WITNESS : null, NO_OVERRIDES, "", "choupoSolve");
  const f = contactFacts(result === undefined ? run.result : result);
  const busy = result === undefined && run.busy;

  const doc: LessonDoc = {
    form: "handbook",
    title: "Two phases in counter-current contact",
    question: CONTACT_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Ammonia scrubbed out of nitrogen by water: {g4(f.feedSide)} kmol/h of ammonia leave {g4(f.Fs)} kmol/h of
          nitrogen, and the same {g4(f.solventSide)} kmol/h reach {g4(f.Ss)} kmol/h of water.
        </Text>
        <OriginMark of={["engine", "page"]} run={liveRun(busy, `open:${f.recoveryEngine ?? "-"}`)}
          arithmetic="solute-free flow times the change of ratio, on each side" />
      </Group>
    ),
    steps: CONTACT_STEPS,
    quiz: [],
    limits: CONTACT_LIMITS,
    blocks: contactBlocks({
      system: <ContactColumnFigure />,
      variants: <VariantsFigure />,
      balance: <BalanceCard f={f} busy={busy} err={result === undefined ? run.err : null} />,
      stages: <StagesCard f={f} />,
      problems: <Problems />,
    }),
  };
  return <LessonDocument tool="phase-contact" doc={doc} />;
}
