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
  "Liquid-mixture models and the information each requires" (tool
  `four-ways-mixture`) -- a handbook chapter with a live engine (C535,
  docs/design/c535-handbook-chapter.md).  It began as the owner's request of
  2026-08-31: COSMO-SAC, PC-SAFT and the other models presented properly, with
  practical examples.

  THE LIVE RUN is props/compare/compare_vle_etoh_water in the reader's
  browser: four activity models evaluated on ethanol and water at 101.325 kPa
  and compared with one measured set.  The figure draws the engine's four
  curves (the scan CSVs) and the measured points (the engine's echo of the
  data set); Example 1 reads the consistency operation's diagnostics,
  Example 2 the lowest grid point of each curve, Example 3 the engine's own
  validation block.  The page adds no arithmetic to any of them: it selects
  and prints.

  TWO RECORDED RUNS (Examples 4 and 5) quote fitNRTL02 and flash20 from their
  goldens, each with its case and the commit that last recorded the golden;
  tests/fourWaysMixtureTool.test.ts holds every quoted figure to the golden
  row it is rounded from.  They are typed to three significant figures.

  COSMO-SAC and PC-SAFT are sections and not curves: the public tree carries
  synthetic sigma-profiles (a deviation would describe the surrogate), and
  PC-SAFT is an equation of state compared in a flash of its own.
\*---------------------------------------------------------------------------*/

import { useMemo } from "react";
import { Alert, Box, Group, Loader, SimpleGrid, Table, Text, Title } from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import type { AadRecord } from "../../adapters/SolverAdapter.js";
import { XYPlot } from "./AdsorptionIsothermsTool.js";
import { OriginMark, type EngineRun } from "./origin.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  FOUR_WAYS_LIMITS, FOUR_WAYS_OPENING, FOUR_WAYS_QUIZ, FOUR_WAYS_STEPS,
} from "./fourWaysMixtureLesson.js";

export { FOUR_WAYS_LIMITS, FOUR_WAYS_OPENING, FOUR_WAYS_QUIZ, FOUR_WAYS_STEPS };

const INK = "var(--mantine-color-dimmed)";
const GRID = "var(--mantine-color-default-border)";
const CARD = { border: `1px solid ${GRID}`, borderRadius: 6 } as const;

/** The case the chapter runs: four models against one measured set. */
export const MIXTURE_WITNESS = "props/compare/compare_vle_etoh_water";
/** The measured set's name in the case (`experimental` entry) and its echo. */
export const MEASURED_SET = "etoh_water_1atm";
export const MEASURED_CSV = `exp_${MEASURED_SET}.csv`;
export const CONSISTENCY_OP = "consistency_etoh_water";

/** The four curves, in the order of required information; `op` is the
 *  engine's operation name, `csv` the file that operation writes. */
export const AAD_MODELS = [
  { op: "txy_ideal", csv: "txy_ideal.csv", label: "Ideal solution (γ = 1)",
    source: "the two vapour-pressure records", color: "var(--mantine-color-gray-6)" },
  { op: "txy_wilson", csv: "txy_wilson.csv", label: "Wilson",
    source: "the case's own pair record, source unstated", color: "var(--mantine-color-orange-6)" },
  { op: "txy_nrtl", csv: "txy_nrtl.csv", label: "NRTL",
    source: "the catalogue pair record, regressed on measured data", color: "var(--mantine-color-blue-6)" },
  { op: "txy_unifac", csv: "txy_unifac.csv", label: "UNIFAC",
    source: "the groups of the two molecules", color: "var(--mantine-color-teal-6)" },
] as const;

/** The models by the information each requires.  `cite` names the engine
 *  file or the bundled case; the text of each model is its section. */
export const MODEL_LADDER = [
  { name: "Ideal solution", requires: "the vapour pressure of each pure component",
    pairData: "none", cite: "src/thermo/activityCoefficient/IdealSolution.cpp" },
  { name: "Wilson", requires: "two energy constants per pair and the pure liquid molar volumes",
    pairData: "regressed on the pair", cite: "src/thermo/activityCoefficient/Wilson.cpp" },
  { name: "NRTL", requires: "τ_ij, τ_ji (each a + b/T) and α per pair",
    pairData: "regressed on the pair", cite: "src/thermo/activityCoefficient/NRTL.cpp" },
  { name: "UNIFAC", requires: "the group decomposition of each molecule and the group tables",
    pairData: "none", cite: "src/thermo/activityCoefficient/UNIFAC.cpp" },
  { name: "COSMO-SAC", requires: "the σ-profile of each molecule",
    pairData: "none", cite: "src/thermo/activityCoefficient/CosmoSac.cpp · cosmoSAC01" },
  { name: "PC-SAFT", requires: "three to five molecular constants per component and its association scheme",
    pairData: "optional k_ij", cite: "src/thermo/equationOfState/PCSAFT.cpp · flash20" },
] as const;

/** Example 4: the held-out comparison of fitNRTL02, from its golden. */
export const HELDOUT_RUN = {
  case: "steady/optimisation/fitNRTL02_thermoml_isobars",
  engineCommit: "6affc6991d",
  nHeldOut: 21,
  aadCatalogue_K: 0.071,
  aadFitted_K: 0.390,
} as const;

/** Example 5: the two flashes of flash20, from its golden. */
export const TWIN_FLASH_RUN = {
  case: "steady/flash/flash20_ethanol_water_pcsaft",
  engineCommit: "7522687652",
  T_K: 358.15,
  nrtl: { K_ethanol: 3.33, K_water: 0.598, V_over_F: 0.446 },
  pcsaft: { K_ethanol: 11.5, K_water: 0.581, V_over_F: 0.649 },
} as const;

/** What establishes the reliability of a mixture model for a given result. */
export const MODEL_CHECKS = [
  "The information the model had about the pair: measured data of the pair, the groups, the charge surface, or the pure-component vapour pressures alone.",
  "The position of the operating conditions relative to the evidence behind a fitted pair: inside its pressures, temperatures and compositions, or an extrapolation of the regression.",
  "For a predictive method, its deviation on a measured system of similar chemistry, and the margin of the design against that deviation.",
  "The frame of the calculation: one equation of state for both phases (φ-φ), or an activity model for the liquid with a separate vapour model (gamma-phi).",
  "A comparison of the model with a measured point of this system, and the place where that number is recorded.",
] as const;

// ---- reading the engine's files --------------------------------------------

export type XY = readonly [number, number];
export interface TxyCurve { x: number[]; T: number[]; y: number[] }

/** The three columns of a T-x-y CSV the engine wrote (x, T_bubble, y_eq). */
export function readTxyCsv(text: string | undefined): TxyCurve | null {
  if (!text) return null;
  const rows = text.trim().split(/\r?\n/);
  const header = (rows.shift() ?? "").split(",").map((h) => h.trim());
  const cT = header.indexOf("T_bubble");
  const cY = header.findIndex((h) => h.startsWith("y_eq_"));
  const cX = header.findIndex((h) => h.startsWith("x["));
  if (cT < 0 || cY < 0 || cX < 0) return null;
  const out: TxyCurve = { x: [], T: [], y: [] };
  for (const r of rows) {
    const v = r.split(",").map(Number);
    const x = v[cX], T = v[cT], y = v[cY];
    if (x === undefined || T === undefined || y === undefined) continue;
    if (![x, T, y].every(Number.isFinite)) continue;
    out.x.push(x); out.T.push(T); out.y.push(y);
  }
  return out.x.length > 0 ? out : null;
}

/** The point of lowest bubble temperature of a curve, and whether it lies
 *  strictly inside the composition range.  A selection among the engine's
 *  points: nothing is interpolated. */
export function lowestPoint(c: TxyCurve): { x: number; T: number; y: number; interior: boolean } {
  let k = 0;
  for (let i = 1; i < c.T.length; ++i) if (c.T[i]! < c.T[k]!) k = i;
  return { x: c.x[k]!, T: c.T[k]!, y: c.y[k]!, interior: k > 0 && k < c.T.length - 1 };
}

const fx = (v: number | null | undefined, d: number): string =>
  v === null || v === undefined || !Number.isFinite(v) ? "…" : v.toFixed(d);

// ---- pieces ----------------------------------------------------------------

/** A worked example: headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="sm" style={CARD} data-example={n}>
      <Title order={5}>Example {n}. {title}</Title>
      <Box mt={6}>{children}</Box>
    </Box>
  );
}

function AadTable({ aad }: { aad: readonly AadRecord[] }): JSX.Element {
  const rec = (op: string, prop: string) => aad.find((r) => r.model === op && r.property === prop);
  const cell = (r: AadRecord | undefined, d: number) =>
    r && r.status === "ok" && r.aadAbs !== null ? r.aadAbs.toFixed(d) : r ? r.status : "…";
  return (
    <Table.ScrollContainer minWidth={520}>
      <Table withTableBorder withColumnBorders fz="xs" data-aad-table="">
        <Table.Thead><Table.Tr>
          <Table.Th>model</Table.Th><Table.Th>information about the pair</Table.Th>
          <Table.Th>AAD, bubble temperature, K</Table.Th>
          <Table.Th>AAD, vapour mole fraction of ethanol</Table.Th>
          <Table.Th>points used / measured</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {AAD_MODELS.map((m) => {
            const t = rec(m.op, "T_bubble"), y = rec(m.op, "y_eq_ethanol");
            return (
              <Table.Tr key={m.op}>
                <Table.Td>{m.label}</Table.Td>
                <Table.Td>{m.source}</Table.Td>
                <Table.Td ff="monospace">{cell(t, 3)}</Table.Td>
                <Table.Td ff="monospace">{cell(y, 4)}</Table.Td>
                <Table.Td ff="monospace">{t ? `${t.nUsed} / ${t.nMeas}` : "…"}</Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
}

// ---- the chapter -----------------------------------------------------------

export function FourWaysMixtureTool(): JSX.Element {
  const run = useMethodRun(MIXTURE_WITNESS, [], "four-ways-mixture", "choupoProps");
  const live: EngineRun = { mode: "live", case: MIXTURE_WITNESS, busy: run.busy };

  const { aad, cons, curves, measured } = useMemo(() => {
    const res = run.result;
    const files = res?.csvFiles ?? {};
    return {
      aad: res?.validation?.find((v) => v.dataset === MEASURED_SET)?.aad ?? null,
      cons: res?.operationResults?.find((o) => o.name === CONSISTENCY_OP)?.diagnostics ?? null,
      curves: AAD_MODELS.map((m) => ({ ...m, curve: readTxyCsv(files[m.csv]) })),
      measured: readTxyCsv(files[MEASURED_CSV]),
    };
  }, [run.result]);

  const aadOf = (op: string, prop: string): number | null => {
    const r = aad?.find((x) => x.model === op && x.property === prop);
    return r && r.status === "ok" && r.aadAbs !== null ? r.aadAbs : null;
  };
  const drawn = curves.filter((c) => c.curve !== null);
  const pts = (c: { x: number[] }, v: number[]): XY[] => c.x.map((x, i) => [x, v[i]!] as const);

  // ---- the figure: the engine's curves and the measured points --------------
  const figure = (
    <Box data-figure="txy">
      <OriginMark of={["engine", "reference"]} run={live}
        note="curves: the engine's four scans, run in this browser; points: Carey and Lewis (1932), as the case carries them" />
      {run.busy && (
        <Group gap={8} my={8}><Loader size="xs" />
          <Text size="sm" c="dimmed">The engine is evaluating the four models.</Text></Group>
      )}
      {run.err && (
        <Alert color="yellow" my={8}>
          The engine run failed ({run.err}), so the figure and the examples computed from it are
          empty.  The case is {MIXTURE_WITNESS}.
        </Alert>
      )}
      {drawn.length > 0 && (
        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
          <XYPlot tight ariaLabel="Bubble temperature against liquid mole fraction of ethanol at 101.325 kPa"
            xLabel="x, liquid mole fraction of ethanol" yLabel="bubble temperature, K"
            series={[
              ...drawn.map((c) => ({ name: c.label, color: c.color, line: pts(c.curve!, c.curve!.T) })),
              ...(measured ? [{ name: "measured", color: "var(--mantine-color-text)", points: pts(measured, measured.T) }] : []),
            ]} />
          <XYPlot ariaLabel="Vapour against liquid mole fraction of ethanol at 101.325 kPa"
            xLabel="x, liquid mole fraction of ethanol" yLabel="y, vapour mole fraction of ethanol"
            series={[
              { name: "y = x", color: GRID, line: [[0, 0], [1, 1]], dash: "4 3" },
              ...drawn.map((c) => ({ name: c.label, color: c.color, line: pts(c.curve!, c.curve!.y) })),
              ...(measured ? [{ name: "measured", color: "var(--mantine-color-text)", points: pts(measured, measured.y) }] : []),
            ]} />
        </SimpleGrid>
      )}
      <Text size="xs" c={INK} mt={4}>
        Ethanol and water at 101 325 Pa.  Left: bubble temperature (K) against the liquid mole fraction of
        ethanol.  Right: mole fraction of ethanol in the equilibrium vapour against that in the liquid; the
        dashed line is y = x.  Lines: the engine, one per model, 51 points each.  Points: twelve measured
        values.
      </Text>
    </Box>
  );

  // ---- Example 1: the area test on the measured points -----------------------
  const D = cons?.["herington_D"], J = cons?.["herington_J"], pass = cons?.["herington_pass"];
  const exampleConsistency = (
    <Example n={1} title="Area test of the twelve measured points">
      <OriginMark of={["engine", "reference"]} run={live}
        note="the diagnostics of the engine's vleConsistency operation on the measured set" />
      {cons && D !== undefined && J !== undefined ? (
        <Text size="sm" data-consistency="">
          Of the twelve points, {fx(cons["n_points"], 0)} have 0 &lt; x &lt; 1 and enter the test.  The engine
          reports D = {fx(D, 2)} % and J = {fx(J, 2)} %, and
          {pass === 1 ? " accepts the set: the two differ by less than 10." : " rejects the set: the two differ by 10 or more."}
          {" "}The activity coefficients at the two most dilute interior points
          are {fx(cons["gamma1_inf"], 2)} for ethanol and {fx(cons["gamma2_inf"], 2)} for water; the operation
          reports them as first estimates of the values at infinite dilution, taken at measured points and
          not extrapolated.  The mean pointwise Gibbs-Duhem residual is {fx(cons["gd_mean_resid"], 3)}.
        </Text>
      ) : (
        <Text size="sm" c="dimmed">The diagnostics appear here when the engine run has finished.</Text>
      )}
    </Example>
  );

  // ---- Example 2: the azeotrope on each curve ---------------------------------
  const lowMeasured = measured ? lowestPoint(measured) : null;
  const exampleAzeotrope = (
    <Example n={2} title="Azeotrope located by each model">
      <OriginMark of={["engine", "reference"]} run={live}
        note="the grid point of lowest bubble temperature of each engine curve, and the measured point of lowest temperature" />
      {drawn.length > 0 ? (
        <>
          <Table.ScrollContainer minWidth={480}>
            <Table withTableBorder withColumnBorders fz="xs" data-azeotrope-table="">
              <Table.Thead><Table.Tr>
                <Table.Th>curve</Table.Th><Table.Th>lowest bubble temperature, K</Table.Th>
                <Table.Th>at x of ethanol</Table.Th><Table.Th>y of ethanol there</Table.Th>
                <Table.Th>position</Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                {drawn.map((c) => {
                  const p = lowestPoint(c.curve!);
                  return (
                    <Table.Tr key={c.op}>
                      <Table.Td>{c.label}</Table.Td>
                      <Table.Td ff="monospace">{p.T.toFixed(2)}</Table.Td>
                      <Table.Td ff="monospace">{p.x.toFixed(2)}</Table.Td>
                      <Table.Td ff="monospace">{p.y.toFixed(4)}</Table.Td>
                      <Table.Td>{p.interior ? "interior minimum: an azeotrope" : "pure ethanol: the curve is monotone"}</Table.Td>
                    </Table.Tr>
                  );
                })}
                {lowMeasured && (
                  <Table.Tr>
                    <Table.Td>measured</Table.Td>
                    <Table.Td ff="monospace">{lowMeasured.T.toFixed(2)}</Table.Td>
                    <Table.Td ff="monospace">{lowMeasured.x.toFixed(4)}</Table.Td>
                    <Table.Td ff="monospace">{lowMeasured.y.toFixed(4)}</Table.Td>
                    <Table.Td>{lowMeasured.interior ? "interior minimum" : "end point"}</Table.Td>
                  </Table.Tr>
                )}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
          <Text size="sm" mt={6}>
            Each model row is the point of lowest temperature among the 51 the engine computed, so the
            composition is resolved to 0.02.  At an interior minimum y and x agree to within the grid
            spacing.  The curves share their end points, the boiling temperatures of the pure components
            from the vapour-pressure records.
          </Text>
        </>
      ) : (
        <Text size="sm" c="dimmed">The table appears here when the engine run has finished.</Text>
      )}
    </Example>
  );

  // ---- Example 3: the deviations ----------------------------------------------
  const tIdeal = aadOf("txy_ideal", "T_bubble");
  const others = (["txy_wilson", "txy_nrtl", "txy_unifac"] as const).map((op) => aadOf(op, "T_bubble"));
  const worstOther = others.every((v): v is number => v !== null) ? Math.max(...others) : null;
  const tNrtl = aadOf("txy_nrtl", "T_bubble"), tUnifac = aadOf("txy_unifac", "T_bubble");
  const yNrtl = aadOf("txy_nrtl", "y_eq_ethanol"), yUnifac = aadOf("txy_unifac", "y_eq_ethanol");
  const exampleAad = (
    <Example n={3} title="Deviation of four models from the measured points">
      <OriginMark of={["engine", "reference"]} run={live}
        note="the engine's validation block for the measured set; no arithmetic is added on the page" />
      {aad ? (
        <>
          <AadTable aad={aad} />
          {tIdeal !== null && worstOther !== null && (
            <Text size="sm" mt={6} data-aad-reading="">
              The ideal solution deviates by {tIdeal.toFixed(2)} K in bubble temperature; the largest
              deviation among the other three is {worstOther.toFixed(2)} K.
              {tNrtl !== null && tUnifac !== null && yNrtl !== null && yUnifac !== null && (
                <>
                  {" "}UNIFAC, which used no measurement of the pair, deviates
                  by {tUnifac.toFixed(2)} K against {tNrtl.toFixed(2)} K for the fitted NRTL record in
                  temperature, and by {yUnifac.toFixed(4)} against {yNrtl.toFixed(4)} in vapour mole
                  fraction{yUnifac < yNrtl
                    ? ": the order of the two models differs between the two properties."
                    : ": the order of the two models is the same for the two properties."}
                </>
              )}
              {" "}The pair is a thoroughly measured one of common functional groups; the result gives no
              estimate of the deviation of a predictive method on a molecule of unusual structure.
            </Text>
          )}
        </>
      ) : (
        <Text size="sm" c="dimmed">The table appears here when the engine run has finished.</Text>
      )}
    </Example>
  );

  // ---- Example 4 (recorded): constants outside their evidence ------------------
  const exampleHeldOut = (
    <Example n={4} title="NRTL constants inside and outside their data">
      <OriginMark of="engine"
        run={{ mode: "recorded", case: HELDOUT_RUN.case, commit: HELDOUT_RUN.engineCommit }} />
      <Text size="sm" data-heldout="">
        The recorded case regresses the NRTL constants of ethanol and water on three isobars measured
        between 13 and 33 kPa, then evaluates the result on {HELDOUT_RUN.nHeldOut} bubble temperatures of
        another laboratory at 101.3 kPa, which the regression did not see.  On those points the regressed
        constants give an average absolute deviation of {HELDOUT_RUN.aadFitted_K.toFixed(3)} K; the
        catalogue record, whose data extend to 101 kPa, gives {HELDOUT_RUN.aadCatalogue_K.toFixed(3)} K.
        The equation is the same in both evaluations.
      </Text>
    </Example>
  );

  // ---- Example 5 (recorded): the same flash on two models ----------------------
  const F = TWIN_FLASH_RUN;
  const exampleTwinFlash = (
    <Example n={5} title="One flash with NRTL and with PC-SAFT">
      <OriginMark of="engine" run={{ mode: "recorded", case: F.case, commit: F.engineCommit }} />
      <Text size="sm">
        The recorded case flashes one feed of ethanol and water at {F.T_K} K and 101 325 Pa twice: with the
        NRTL pair as the liquid model of a γ-φ calculation, and with PC-SAFT for both phases at k_ij = 0.
      </Text>
      <Table.ScrollContainer minWidth={420}>
        <Table withTableBorder withColumnBorders fz="xs" mt={6} data-twin-flash="">
          <Table.Thead><Table.Tr>
            <Table.Th>model</Table.Th><Table.Th>K, ethanol</Table.Th><Table.Th>K, water</Table.Th>
            <Table.Th>vapour fraction V/F</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr><Table.Td>NRTL, fitted pair</Table.Td>
              <Table.Td ff="monospace">{F.nrtl.K_ethanol}</Table.Td><Table.Td ff="monospace">{F.nrtl.K_water}</Table.Td>
              <Table.Td ff="monospace">{F.nrtl.V_over_F}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>PC-SAFT, k_ij = 0</Table.Td>
              <Table.Td ff="monospace">{F.pcsaft.K_ethanol}</Table.Td><Table.Td ff="monospace">{F.pcsaft.K_water}</Table.Td>
              <Table.Td ff="monospace">{F.pcsaft.V_over_F}</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      <Text size="sm" mt={6}>
        Both rows are model values; the case holds no measurement at this state.  The K-value of water is
        nearly the same in the two; that of ethanol differs by a factor of more than three, and the vapour
        fraction follows.  PC-SAFT with k_ij = 0 predicts the mixture from pure-component constants; on a
        polar pair with an azeotrope that prediction is far from an activity model regressed on the pair.
      </Text>
    </Example>
  );

  const requirementsTable = (
    <Table.ScrollContainer minWidth={520}>
      <Table withTableBorder withColumnBorders fz="xs" data-model-requirements="">
        <Table.Thead><Table.Tr>
          <Table.Th>model</Table.Th><Table.Th>information required</Table.Th>
          <Table.Th>measurements of the pair</Table.Th><Table.Th>engine source or case</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {MODEL_LADDER.map((m) => (
            <Table.Tr key={m.name}>
              <Table.Td>{m.name}</Table.Td><Table.Td>{m.requires}</Table.Td>
              <Table.Td>{m.pairData}</Table.Td><Table.Td ff="monospace">{m.cite}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );

  const checksCard = (
    <Box>
      <Box component="ol" my={4} pl="lg" data-model-checks="">
        {MODEL_CHECKS.map((q) => <Text component="li" size="sm" key={q} mb={4}>{q}</Text>)}
      </Box>
      <Text size="xs" c={INK} mt={6}>
        Related subjects: the mixing rules by which a cubic equation of state combines pure-component
        constants pair by pair (bundled case props/molecular/mixrules01_natural_gas), and the origin and
        reliability of the property data every model takes as input (the page on
        property databases).
      </Text>
    </Box>
  );

  // ---- the chapter: one section per quantity or method -------------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: FOUR_WAYS_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "bubble", title: FOUR_WAYS_STEPS[0]!.title,
      pieces: [bench(figure), { kind: "step", n: 1 }, bench(requirementsTable)] },
    section("consistency", 2, bench(exampleConsistency)),
    section("ideal", 3),
    section("wilson", 4),
    section("nrtl", 5, bench(exampleHeldOut)),
    section("unifac", 6),
    section("cosmo-sac", 7),
    section("pc-saft", 8, bench(exampleTwinFlash)),
    section("azeotrope", 9, bench(exampleAzeotrope)),
    section("deviation", 10, bench(exampleAad)),
    section("selection", 11, bench(checksCard)),
  ];

  const tI = aadOf("txy_ideal", "T_bubble"), tN = aadOf("txy_nrtl", "T_bubble");
  const doc: LessonDoc = {
    form: "handbook",
    title: "Liquid-mixture models and the information each requires",
    question: FOUR_WAYS_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Ethanol and water at 101 325 Pa, average absolute deviation in bubble temperature against twelve
          measured points: ideal solution {fx(tI, 2)} K, NRTL with the catalogue pair {fx(tN, 2)} K.
        </Text>
        <OriginMark of="engine" run={live} />
      </Group>
    ),
    steps: FOUR_WAYS_STEPS,
    quiz: FOUR_WAYS_QUIZ,
    limits: FOUR_WAYS_LIMITS,
    blocks,
  };
  return <LessonDocument tool="four-ways-mixture" doc={doc} />;
}
