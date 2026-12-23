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
  CONSISTENCY OF PROPERTY DATA as a handbook chapter with a live engine
  (C535, docs/design/c535-handbook-chapter.md).  Tool id property-trust.

  Two runs of choupoProps in the reader's browser, both of bundled cases:

    * props/thermo/temperature02_engineers_ladder: thirteen propertyPoint
      operations, each the record's own vapour-pressure correlation evaluated
      at the record's own normal boiling point and 1 atm (the figure and
      Examples 1, 2 and 4);
    * props/compare/compare_vle_etoh_water, reduced to its vleConsistency
      operation: activity coefficients recovered from Carey and Lewis's
      measured ethanol-water set, the Gibbs-Duhem residuals and Herington's
      statistics (Examples 5 to 7).

  The page computes, marked \`page\`: the residual from one atmosphere, the
  Clausius-Clapeyron slope and its consequence for a boiling-point error, the
  inversion of the retired water Antoine set, and a re-integration of the
  engine's own ln(gamma1/gamma2) column.  The text is in
  propertyTrustLesson.ts and the arithmetic in propertyTrustBench.ts.
\*---------------------------------------------------------------------------*/

import { useMemo } from "react";
import { Alert, Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { useCaseFilesRun, useMethodRun } from "../../case/methodRun.js";
import { ink } from "../../theme/inks.js";
import { XYPlot } from "./AdsorptionIsothermsTool.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark, type EngineRun } from "./origin.js";
import {
  TRUST_LIMITS, TRUST_OPENING, TRUST_QUIZ, TRUST_STEPS,
} from "./propertyTrustLesson.js";
import {
  CONSISTENCY_CSV, CONSISTENCY_OP, LADDER, LADDER_WITNESS, P_ATM, R_GAS, RETIRED_WATER, VLE_WITNESS,
  WATER_RECORD, antoinePa, antoineSlope, antoineTb, areaTest, clausiusSlope, consistencyCase,
  estimateAdvisory, parseConsistency, readLadder, residualFromTbError, rungResidual,
} from "./propertyTrustBench.js";

const GRID = "var(--mantine-color-default-border)";
const INK = "var(--mantine-color-dimmed)";
const CARD = { border: `1px solid ${GRID}`, borderRadius: 6 } as const;

/** Departure of a rung beyond which the table prints it in bold, per cent. */
export const FLAG_PCT = 2;

const fx = (v: number | null | undefined, d: number): string =>
  (v !== null && v !== undefined && Number.isFinite(v) ? v.toFixed(d) : "…");
const signed = (v: number, d: number): string => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(d)}`;

/** A worked example: headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

const WAIT = (
  <Text size="sm" c="dimmed">The example is evaluated once the engine's run is in hand.</Text>
);

/** Two-column table of quantities: name, value, unit. */
function Rows({ rows }: { rows: readonly (readonly [string, string, string])[] }): JSX.Element {
  return (
    <Table withTableBorder withColumnBorders fz="xs">
      <Table.Tbody>
        {rows.map(([a, b, c]) => (
          <Table.Tr key={a}>
            <Table.Td>{a}</Table.Td>
            <Table.Td style={{ textAlign: "right" }}>{b}</Table.Td>
            <Table.Td>{c}</Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  );
}

export function PropertyTrustTool(): JSX.Element {
  const ladderRun = useMethodRun(LADDER_WITNESS, [], "ladder", "choupoProps");
  const vleRun = useCaseFilesRun(() => consistencyCase(), "property-trust:vle", "choupoProps");
  const liveLadder: EngineRun = { mode: "live", case: LADDER_WITNESS, busy: ladderRun.busy, runKey: "ladder" };
  const liveVle: EngineRun = { mode: "live", case: VLE_WITNESS, busy: vleRun.busy, runKey: "vle" };

  const ladder = useMemo(() => readLadder(ladderRun.result?.operationResults), [ladderRun.result]);
  const row = (comp: string) => ladder.find((r) => r.comp === comp);
  const water = row("water"), glycerol = row("glycerol");

  const diag = vleRun.result?.operationResults?.find((o) => o.name === CONSISTENCY_OP)?.diagnostics;
  const csv = useMemo(() => {
    const f = Object.entries(vleRun.result?.csvFiles ?? {}).find(([k]) => k.endsWith(CONSISTENCY_CSV));
    return parseConsistency(f?.[1]);
  }, [vleRun.result]);
  const area = useMemo(() => areaTest(csv), [csv]);
  const vleReady = !!diag && csv.length >= 3;

  const errors = [ladderRun.err, vleRun.err].filter((e): e is string => !!e);
  const alerts = errors.length > 0 ? (
    <Alert variant="light" color="red" title="An engine run did not finish">
      {errors.map((e) => <Text key={e} size="sm">{e}</Text>)}
    </Alert>
  ) : undefined;

  // ---- the figure: the thirteen records, as the engine evaluates them -----------
  const figureBench = (
    <Stack gap={6} data-card="property-trust-figure">
      <Text size="xs" c={INK}>
        Vapour pressure of thirteen pure-component records at the temperature each record declares as its normal
        boiling point, 1 atm, evaluated by the engine from the record's own correlation (Pa divided by 101 325 Pa).
        The residual r = P_sat/P_atm − 1 is printed in per cent; a value above {FLAG_PCT} per cent in magnitude is bold.
      </Text>
      <OriginMark of={["engine", "page", "reference"]} run={liveLadder}
        note="P_sat at each record's declared T_b is the engine's run; the T_b are the records' declared values, typed in the case; r = P_sat/P_atm − 1 is computed on this page" />
      {ladderRun.busy && (
        <Group gap={8}><Loader size="xs" /><Text size="xs" c="dimmed">the engine is evaluating the thirteen records…</Text></Group>
      )}
      {ladder.length > 0 && (
        <Box style={{ overflowX: "auto" }} data-pan-x="">
          <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 13 }} data-ladder="">
            <thead>
              <tr style={{ borderBottom: `1px solid ${GRID}` }}>
                <th style={{ textAlign: "left", padding: "4px 8px" }}>T_b, K</th>
                <th style={{ textAlign: "left", padding: "4px 8px" }}>substance</th>
                <th style={{ textAlign: "right", padding: "4px 8px" }}>P<sub>sat</sub>(T<sub>b</sub>), atm</th>
                <th style={{ textAlign: "right", padding: "4px 8px" }}>r, %</th>
              </tr>
            </thead>
            <tbody>
              {LADDER.map((l) => {
                const hit = ladder.find((x) => x.op === l.op);
                if (!hit) return null;
                const pct = 100 * rungResidual(hit.psat);
                return (
                  <tr key={l.op} style={{ borderBottom: `1px solid ${GRID}` }}>
                    <td style={{ padding: "4px 8px" }}>{l.T.toFixed(2)}</td>
                    <td style={{ padding: "4px 8px", color: INK }}>{l.what}</td>
                    <td style={{ padding: "4px 8px", textAlign: "right" }}>{(hit.psat / P_ATM).toFixed(4)}</td>
                    <td style={{ padding: "4px 8px", textAlign: "right", fontWeight: Math.abs(pct) > FLAG_PCT ? 700 : 400 }}>
                      {signed(pct, 2)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Box>
      )}
    </Stack>
  );

  // ---- Example 1: the departures of the thirteen records ----------------------
  const within = ladder.filter((r) => Math.abs(100 * rungResidual(r.psat)) <= FLAG_PCT);
  const worstWithin = within.reduce<typeof ladder[number] | null>(
    (w, r) => (!w || Math.abs(rungResidual(r.psat)) > Math.abs(rungResidual(w.psat)) ? r : w), null);
  const outside = ladder.filter((r) => Math.abs(100 * rungResidual(r.psat)) > FLAG_PCT);
  const example1 = (
    <Example n={1} title="Residual of the thirteen records">
      <OriginMark of={["engine", "page"]} run={liveLadder}
        arithmetic={`r = P_sat(T_b)/101 325 Pa − 1 for each record; a record is counted as closing when |r| ≤ ${FLAG_PCT} %`} />
      {ladder.length > 0 && worstWithin ? (
        <Text size="sm" data-example-ladder="">
          {within.length} of {ladder.length} records close within {FLAG_PCT} per cent; the largest residual among them is{" "}
          {signed(100 * rungResidual(worstWithin.psat), 2)} per cent ({worstWithin.what}).{" "}
          {outside.length > 0
            ? `The record${outside.length > 1 ? "s" : ""} outside the band: ${outside.map((r) => `${r.what} (${signed(100 * rungResidual(r.psat), 1)} per cent)`).join("; ")}.`
            : "Every record lies inside the band."}
        </Text>
      ) : WAIT}
    </Example>
  );

  // ---- Example 2: water, the engine's residual beside the Clapeyron estimate ---
  const dTw = WATER_RECORD.Tb - WATER_RECORD.TbIapws;
  const sW = clausiusSlope(WATER_RECORD.HvapTb, WATER_RECORD.Tb);
  const rPred = residualFromTbError(sW, dTw);
  const rEng = water ? rungResidual(water.psat) : null;
  const example2 = (
    <Example n={2} title="Water: the engine's residual and the estimate from the slope">
      <OriginMark of={["engine", "page", "reference"]} run={liveLadder}
        note="HvapTb, Tb and the temperature 373.1243 K at which IAPWS SR1-86 Table 1 gives 101 325 Pa are read from the comments of data/standards/components/water.dat"
        arithmetic={`δT = 373.15 − 373.1243 = ${dTw.toFixed(4)} K; slope = HvapTb/(R T_b²) = 40 660/(${R_GAS} × 373.15²) = ${sW.toFixed(5)} 1/K; r = exp(slope × δT) − 1`} />
      {rEng !== null ? (
        <Rows rows={[
          ["declared T_b of the record", WATER_RECORD.Tb.toFixed(2), "K"],
          ["T_b of the saturation equation (IAPWS SR1-86)", WATER_RECORD.TbIapws.toFixed(4), "K"],
          ["δT", dTw.toFixed(4), "K"],
          ["ΔH_vap at T_b (the record's HvapTb)", WATER_RECORD.HvapTb.toFixed(0), "J/mol"],
          ["slope d ln P_sat/dT = ΔH_vap/(R T_b²)", sW.toFixed(5), "1/K"],
          ["r estimated from the slope", signed(100 * rPred, 4), "%"],
          ["r evaluated by the engine", signed(100 * rEng, 4), "%"],
        ]} />
      ) : WAIT}
      <Text size="sm">
        The water record's correlation is the saturation equation of IAPWS SR1-86, which gives one atmosphere
        at 373.1243 K, and the record declares T_b = 373.15 K, 0.0257 K higher.  The residual of the table is the
        consequence of that difference, and the estimate from the slope reproduces it.
      </Text>
    </Example>
  );

  // ---- Example 3: the retired record -------------------------------------------
  const Tb3 = antoineTb();
  const s3 = antoineSlope(WATER_RECORD.Tb);
  const r373 = antoinePa(373.15) / P_ATM - 1, r373in = antoinePa(373.0) / P_ATM - 1;
  const example3 = (
    <Example n={3} title="The retired water record: two statements of one fact">
      <OriginMark of={["reference", "page"]}
        note="the coefficients are those of the water record replaced on 2026-11-16; the engine no longer holds them"
        arithmetic={`log10(P/bar) = ${RETIRED_WATER.A} − ${RETIRED_WATER.B}/(T + (${RETIRED_WATER.C})); T_b = B/(A − log10(1.01325)) − C; slope = ln(10) B/(T + C)²; r = P(T)/101 325 Pa − 1`} />
      <Rows rows={[
        ["declared T_b of the retired record", WATER_RECORD.Tb.toFixed(2), "K"],
        ["T_b implied by its Antoine set (P = 1 atm)", Tb3.toFixed(2), "K"],
        ["δT", (WATER_RECORD.Tb - Tb3).toFixed(2), "K"],
        ["P_sat(373.15 K)/P_atm − 1", signed(100 * r373, 2), "%"],
        ["P_sat(373.00 K)/P_atm − 1, inside the declared range 273 to 373 K", signed(100 * r373in, 2), "%"],
        ["slope d ln P_sat/dT at 373.15 K", s3.toFixed(4), "1/K"],
        ["r estimated as exp(slope × δT) − 1", signed(100 * residualFromTbError(s3, WATER_RECORD.Tb - Tb3), 2), "%"],
      ]} />
      <Text size="sm">
        The set reads {signed(100 * r373in, 1)} per cent inside its own range, so the 0.15 K of extrapolation beyond
        373 K contributes {(100 * (r373 - r373in)).toFixed(2)} percentage points of the {(100 * r373).toFixed(1)}.  The
        rest is the {(WATER_RECORD.Tb - Tb3).toFixed(2)} K between the declared T_b and the temperature the
        coefficients imply.  The test shows
        that the two statements cannot both be right.  It does not show which is wrong, and the record's law is now
        the IAPWS saturation equation of Example 2.
      </Text>
    </Example>
  );

  // ---- Example 4: glycerol ------------------------------------------------------
  const advisory = estimateAdvisory(ladderRun.log, "glycerol");
  const example4 = (
    <Example n={4} title="Glycerol: a predicted vapour pressure at its declared boiling point">
      <OriginMark of={["engine", "page", "reference"]} run={liveLadder}
        note="T_b = 563.15 K is the record's declared value (ChemSep import, as the record states); the advisory is the engine's own line"
        arithmetic="factor = P_atm/P_sat(T_b)" />
      {glycerol ? (
        <Rows rows={[
          ["T_b declared by the record", "563.15", "K"],
          ["P_sat evaluated by the engine", glycerol.psat.toFixed(0), "Pa"],
          ["r", signed(100 * rungResidual(glycerol.psat), 1), "%"],
          ["P_atm/P_sat", (P_ATM / glycerol.psat).toFixed(1), "-"],
        ]} />
      ) : WAIT}
      {advisory && (
        <Text size="xs" c={INK} data-engine-advisory="">Engine, on the same run: {advisory}</Text>
      )}
      <Text size="sm">
        The boiling-point identity is the check that the engine's announcement leaves to the reader: the estimate
        is returned at the declared boiling point as a pressure a factor {glycerol ? (P_ATM / glycerol.psat).toFixed(0) : "…"} below
        one atmosphere.  The record states its origin as predictive and asks for validation against saturation data,
        and this evaluation is a validation by the record's own boiling point.
      </Text>
    </Example>
  );

  // ---- the plot of the binary set -------------------------------------------------
  const series = useMemo(() => {
    if (csv.length < 3) return [];
    return [
      { name: "ln γ1 (ethanol)", color: ink("model"), points: csv.map((r) => [r.x1, r.lnG1] as const),
        line: csv.map((r) => [r.x1, r.lnG1] as const) },
      { name: "ln γ2 (water)", color: ink("experimental"), points: csv.map((r) => [r.x1, r.lnG2] as const),
        line: csv.map((r) => [r.x1, r.lnG2] as const) },
      { name: "ln(γ1/γ2)", color: ink("heat"), points: csv.map((r) => [r.x1, r.lnRatio] as const),
        line: csv.map((r) => [r.x1, r.lnRatio] as const), dash: "5 4" },
    ];
  }, [csv]);

  const example5 = (
    <Example n={5} title="Activity coefficients recovered from the ethanol-water measurements">
      <OriginMark of={["engine", "reference", "assumption"]} run={liveVle}
        note="the (x1, T, y1) set is Carey and Lewis (1932) at 101.3 kPa, as the case cites it; γ from modified Raoult's law with the records' vapour-pressure correlations"
        assumed="ideal-gas vapour, no Poynting factor, no fugacity coefficients" />
      {vleReady ? (
        <>
          <Text size="xs" c={INK}>
            ln γ1 (ethanol), ln γ2 (water) and ln(γ1/γ2) against the liquid mole fraction of ethanol, {csv.length} interior
            points of the measured set at 101.325 kPa.  Dimensionless.  The area above the zero line of ln(γ1/γ2) is to
            equal the area below it (the area test of Herington).
          </Text>
          <XYPlot series={series} yZero
            xLabel="x1, liquid mole fraction of ethanol, mol/mol" yLabel="ln γ, dimensionless"
            ariaLabel="Logarithms of the activity coefficients of ethanol and water and of their ratio against liquid composition, from the measured ethanol-water set at 101.3 kPa, computed by the engine" />
          <Text size="sm">
            Ethanol in the most dilute interior point (x1 = {fx(csv[0]?.x1, 3)}) has γ1 = {fx(diag?.["gamma1_inf"], 2)}, the
            engine's proxy for the infinite-dilution value; water in the most concentrated one
            (x1 = {fx(csv[csv.length - 1]?.x1, 3)}) has γ2 = {fx(diag?.["gamma2_inf"], 2)}.
          </Text>
        </>
      ) : WAIT}
    </Example>
  );

  const signChanges = csv.reduce((n, r, i) => (i > 1 && r.gd !== null && csv[i - 1]!.gd !== null
    && Math.sign(r.gd) !== Math.sign(csv[i - 1]!.gd!) ? n + 1 : n), 0);
  const nGd = csv.filter((r) => r.gd !== null).length;
  const steepest = csv.length < 3 ? null : Math.max(...csv.slice(1, -1).flatMap((_, i) => {
    const a = csv[i]!, b = csv[i + 2]!, dx = b.x1 - a.x1;
    return [Math.abs(b.lnG1 - a.lnG1) / dx, Math.abs(b.lnG2 - a.lnG2) / dx];
  }));
  const example6 = (
    <Example n={6} title="Gibbs-Duhem residual of the measured set">
      <OriginMark of={["engine", "page"]} run={liveVle}
        arithmetic="sign changes counted along the engine's gdResidual column, interior points only; slopes of ln γ as central differences of the table" />
      {vleReady ? (
        <>
          <Table withTableBorder withColumnBorders fz="xs" data-gd-table="">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>x1</Table.Th><Table.Th>ln γ1</Table.Th><Table.Th>ln γ2</Table.Th>
                <Table.Th>ln(γ1/γ2)</Table.Th><Table.Th>ε</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {csv.map((r) => (
                <Table.Tr key={r.x1}>
                  <Table.Td>{r.x1.toFixed(4)}</Table.Td>
                  <Table.Td>{r.lnG1.toFixed(4)}</Table.Td>
                  <Table.Td>{r.lnG2.toFixed(4)}</Table.Td>
                  <Table.Td>{r.lnRatio.toFixed(4)}</Table.Td>
                  <Table.Td>{r.gd === null ? "—" : r.gd.toFixed(4)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
          <Text size="sm">
            The residual ε is evaluated at the {nGd} points that have a neighbour on each side.  Its largest magnitude
            is {fx(diag?.["gd_max_resid"], 3)} and its mean magnitude {fx(diag?.["gd_mean_resid"], 3)}, against slopes of
            ln γ that reach {fx(steepest, 1)} per unit of x1; it changes sign {signChanges} times in {Math.max(nGd - 1, 0)} steps,
            the scatter of a measured set on a coarse grid and not a trend in one direction.  The residual of the first and
            of the last point is blank, since a central difference needs a neighbour on each side.
          </Text>
        </>
      ) : WAIT}
    </Example>
  );

  const example7 = (
    <Example n={7} title="Herington area test of the ethanol-water set">
      <OriginMark of={["engine", "page"]} run={liveVle}
        arithmetic="A = Σ ½(f_k + f_k+1) Δx and S = Σ ½(|f_k| + |f_k+1|) Δx with f = ln(γ1/γ2) from the engine's column; D = 100 |A|/S" />
      {vleReady ? (
        <>
          <Rows rows={[
            ["engine: D", fx(diag?.["herington_D"], 3), "%"],
            ["engine: J = 150 (T_max − T_min)/T_min", fx(diag?.["herington_J"], 3), "%"],
            ["|D − J|", fx(Math.abs((diag?.["herington_D"] ?? NaN) - (diag?.["herington_J"] ?? NaN)), 3), "%"],
            ["engine verdict, |D − J| < 10", diag?.["herington_pass"] === 1 ? "passes" : "fails", ""],
            ["page: area of ln(γ1/γ2) above zero", fx(area.above, 4), ""],
            ["page: area below zero", fx(area.below, 4), ""],
            ["page: net area A", fx(area.A, 4), ""],
            ["page: total area S", fx(area.S, 4), ""],
            ["page: D = 100 |A|/S", fx(area.D, 3), "%"],
            ["composition range integrated", `${fx(area.x0, 3)} to ${fx(area.x1, 3)}`, "mol/mol"],
          ]} />
          <Text size="sm">
            The areas above and below zero nearly balance, and the re-integration of the engine's column reproduces its D.
            Their magnitudes add to a little less than S, because S takes the interval in which the curve crosses zero with
            both end values counted as positive.
            The set passes: D exceeds J by {fx((diag?.["herington_D"] ?? NaN) - (diag?.["herington_J"] ?? NaN), 1)} per cent,
            well inside the limit of 10.  The integral covers x1 from {fx(area.x0, 3)} to {fx(area.x1, 3)} of the
            interval 0 to 1, and a different closing of the ends would change A.  The measured set is that of
            Carey and Lewis, and the test examines the data and not a model of them.
          </Text>
        </>
      ) : WAIT}
    </Example>
  );

  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: TRUST_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "normal-boiling-point", title: TRUST_STEPS[0]!.title,
      pieces: [bench(figureBench), { kind: "step", n: 1 }, bench(example1)] },
    section("sensitivity", 2, bench(example2), bench(example3)),
    section("validity-and-origin", 3, bench(example4)),
    section("activity-coefficients-from-data", 4, bench(example5)),
    section("gibbs-duhem", 5, bench(example6)),
    section("herington", 6, bench(example7)),
    section("records-checks", 7),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Consistency of property data",
    question: TRUST_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Water at its declared boiling point: P_sat = {fx(water ? water.psat / P_ATM : null, 4)} atm.  Glycerol at its
          declared boiling point: P_sat = {fx(glycerol ? glycerol.psat / P_ATM : null, 4)} atm.
        </Text>
        <OriginMark of="engine" run={liveLadder} />
      </Group>
    ),
    steps: TRUST_STEPS, quiz: TRUST_QUIZ, limits: TRUST_LIMITS,
    blocks,
  };
  return <LessonDocument tool="property-trust" doc={doc} alerts={alerts} />;
}

export default PropertyTrustTool;

export { LADDER, LADDER_WITNESS, TRUST_LIMITS, TRUST_OPENING, TRUST_QUIZ, TRUST_STEPS };
export { readLadder, rungDeparturePct } from "./propertyTrustBench.js";
