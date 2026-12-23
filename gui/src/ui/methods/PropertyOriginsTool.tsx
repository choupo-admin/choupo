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
  Origin of property data: measurement, correlation, estimation, and the
  Joback group-contribution method.  A handbook chapter (C535 rollout; the
  page requested by the owner on 2026-08-31 as "where do properties come
  from") with a live engine: the engine's estimateComponent operation runs
  tutorials/props/estimate/estimate_acetone and estimate_ethanol_benzene in
  the browser (choupoProps), and the chapter sets the estimates beside the
  reference values the cases cite and beside the catalogue's records.

  Origins drawn: engine (the estimates), reference (the cited values and the
  catalogue records), page (the relative errors, the sums of the groups and
  the relations evaluated from the table of propertyOriginsJoback.ts, which
  the test pins to data/standards/parameters/Joback.dat).

  Settled by the property architecture (do NOT relitigate): the RUNTIME never
  estimates; estimation is a curation-time resolution, reviewed and promoted
  by a person (section "Estimates in the catalogue").  The text is in
  propertyOriginsLesson.ts.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { Alert, Anchor, Box, Group, Loader, SegmentedControl, Stack, Table, Text, Title } from "@mantine/core";

import { rawRecordFor } from "../../case/catalogue.js";
import { useMethodRun } from "../../case/methodRun.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import {
  ORIGINS_LIMITS, ORIGINS_OPENING, ORIGINS_QUIZ, ORIGINS_SECTIONS,
} from "./propertyOriginsLesson.js";
import {
  antoinePsat_bar, COMPOUNDS, cpPolynomial, ESTIMATE_ROWS, jobackEstimate, jobackSums, JOBACK_CONSTANTS,
  pctError, psatAtTr07_bar, recordScalars, saturationScalars, type Compound, type EstimateKey, type JobackEstimate,
  type RecordScalars,
} from "./propertyOriginsJoback.js";
import { GroupSumFigure, OmegaFigure } from "./PropertyOriginsFigures.js";
import { setActiveMethodTool } from "./registry.js";

//  The quiz and the steps are the lesson file's; the tool keeps their names
//  exported, which is where the tests that cover every quiz look for them.
export { ORIGINS_QUIZ, ORIGINS_SECTIONS };

/** The witness of the first compound: Joback estimation of a known substance. */
export const ORIGINS_WITNESS = COMPOUNDS[0]!.witness;
/** The witness of the other two compounds. */
export const ORIGINS_WITNESS_2 = COMPOUNDS[1]!.witness;

/** The records whose vapor-pressure curves the acentric-factor figure draws, the simple fluid first. */
export const OMEGA_OF = ["krypton", "acetone", "ethanol"] as const;

const BORDER = "var(--mantine-color-default-border)";
const CARD = { border: `1px solid ${BORDER}`, borderRadius: 6 } as const;

const fx = (x: number | null | undefined, dp: number): string =>
  x === null || x === undefined || !Number.isFinite(x) ? "…" : x.toFixed(dp);
const sgn = (x: number, dp: number): string => `${x >= 0 ? "+" : "−"}${Math.abs(x).toFixed(dp)}`;

type Diag = { [k: string]: number };

/** What a record of the catalogue gives for a compound, or null when it cannot be read. */
export function recordOf(name: string): RecordScalars | null {
  const text = rawRecordFor(name);
  if (!text) return null;
  try { return recordScalars(text); } catch { return null; }
}

/** The reference value the figure sets an estimate against, and where it is from. */
export function referenceFor(c: Compound, rec: RecordScalars | null, key: EstimateKey):
  { value: number; from: "case" | "record" } | null {
  switch (key) {
    case "Tb_K": case "Tc_K": case "Pc_bar": case "omega":
      return { value: c.reference[key], from: "case" };
    case "Hvap_kJmol": return rec ? { value: rec.HvapTb_Jmol / 1000, from: "record" } : null;
    case "dHf_kJmol": return rec ? { value: rec.dHf_298_Jmol / 1000, from: "record" } : null;
    case "Cp298": return rec ? { value: cpPolynomial(rec.cpPoly, 298.15), from: "record" } : null;
  }
}

function Scroll({ children }: { children: React.ReactNode }): JSX.Element {
  return <Box style={{ overflowX: "auto" }}>{children}</Box>;
}

/** A worked example: headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

const PENDING = "The example is evaluated when the engine run has finished.";

/** The fields of a record, by origin, with the calculation that consumes each. */
const FIELDS: readonly { field: string; quantity: string; origin: string; consumer: string }[] = [
  { field: "MW", quantity: "molar mass", origin: "computed from the formula",
    consumer: "every mass balance" },
  { field: "standardThermochemistry", quantity: "enthalpy of formation, third-law entropy", origin: "measured",
    consumer: "the datum of every enthalpy and entropy: duties, equilibrium constants, exergy" },
  { field: "idealGasHeatCapacity", quantity: "polynomial coefficients", origin: "correlated",
    consumer: "the temperature dependence of H, S and G" },
  { field: "Tc, Pc", quantity: "critical point", origin: "measured",
    consumer: "the parameters of a cubic equation of state (inactive under the ideal gas)" },
  { field: "omega", quantity: "acentric factor", origin: "correlated, from the vapour pressure",
    consumer: "the temperature function of the cubic equation of state" },
  { field: "Tb, HvapTb", quantity: "boiling point, latent heat at Tb", origin: "measured",
    consumer: "the latent heat at any temperature, by the Watson relation, unless the record carries a vaporisation datum at 298.15 K" },
  { field: "vaporPressure", quantity: "Antoine coefficients and window", origin: "correlated",
    consumer: "the vapour pressure and the K-values of every equilibrium calculation" },
  { field: "groups", quantity: "structural groups of the molecule", origin: "estimated",
    consumer: "the proposal of a component whose constants were never measured" },
];

export function PropertyOriginsTool(): JSX.Element {
  const [pick, setPick] = useState<Compound["id"]>("acetone");
  const runA = useMethodRun(ORIGINS_WITNESS, [], "property-origins", "choupoProps");
  const runB = useMethodRun(ORIGINS_WITNESS_2, [], "property-origins", "choupoProps");

  const diagOf = (c: Compound): Diag | undefined => {
    const run = c.witness === ORIGINS_WITNESS ? runA : runB;
    return run.result?.operationResults?.find((o) => o.name === c.op)?.diagnostics as Diag | undefined;
  };
  const diag: { [id: string]: Diag | undefined } = {
    acetone: useMemo(() => diagOf(COMPOUNDS[0]!), [runA.result]),   // eslint-disable-line react-hooks/exhaustive-deps
    ethanol: useMemo(() => diagOf(COMPOUNDS[1]!), [runB.result]),   // eslint-disable-line react-hooks/exhaustive-deps
    benzene: useMemo(() => diagOf(COMPOUNDS[2]!), [runB.result]),   // eslint-disable-line react-hooks/exhaustive-deps
  };
  const records = useMemo(() => Object.fromEntries(COMPOUNDS.map((c) => [c.id, recordOf(c.name)])), []);

  const busy = runA.busy || runB.busy;
  const err = runA.err ?? runB.err;
  const exRun: EngineRun = { mode: "live", case: ORIGINS_WITNESS, busy, runKey: `${!!diag.acetone}:${!!diag.ethanol}` };

  const c = COMPOUNDS.find((x) => x.id === pick)!;
  const dC = diag[c.id];
  const rec = records[c.id] ?? null;
  const acetone = COMPOUNDS[0]!;
  const dAcetone = diag.acetone;
  const recAcetone = records.acetone ?? null;

  // ---- the figure and its controls: first on the page ------------------------
  const estimateFigure = (
    <Stack gap="xs" data-card="estimate-table">
      <Group justify="space-between" wrap="wrap" align="center">
        <SegmentedControl size="xs" value={pick} onChange={(v) => setPick(v as Compound["id"])}
          data={COMPOUNDS.map((x) => ({ value: x.id, label: x.name }))} />
        <Text size="xs" c="dimmed">
          {c.name} ({c.formula}) priced by its groups: {c.groupText}; acentric factor by Lee-Kesler from the estimated
          T<sub>b</sub>, T<sub>c</sub>, P<sub>c</sub>.
        </Text>
      </Group>
      <OriginMark of={["engine", "page", "reference"]}
        run={exRun}
        arithmetic="error = 100 (estimate - reference) / reference, for each row that has a reference"
        note="the estimates are the engine's run in the browser; the references are the case's cited values and the catalogue record; the relative error is the page's arithmetic" />
      {busy && !dC && (
        <Group gap={8}><Loader size="xs" /><Text size="sm" c="dimmed">The engine estimates the compound from its groups.</Text></Group>
      )}
      {err && !dC && (
        <Alert color="yellow">
          The engine run did not complete ({err}).  The cases are tutorials/{ORIGINS_WITNESS} and tutorials/{ORIGINS_WITNESS_2};
          runCase prints the same estimates.
        </Alert>
      )}
      {dC && (
        <Scroll>
          <Table withTableBorder={false} verticalSpacing={4} data-estimate-table="">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>property</Table.Th>
                <Table.Th ta="right">estimate</Table.Th>
                <Table.Th ta="right">reference</Table.Th>
                <Table.Th ta="right">error, %</Table.Th>
                <Table.Th>reference from</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {ESTIMATE_ROWS.map((r) => {
                const est = dC[r.key];
                const ref = referenceFor(c, rec, r.key);
                if (est === undefined) return null;
                return (
                  <Table.Tr key={r.key} data-row={r.key}>
                    <Table.Td>{r.label}, {r.unit === "-" ? "–" : r.unit}</Table.Td>
                    <Table.Td ta="right" ff="monospace">{fx(est, r.dp)}</Table.Td>
                    <Table.Td ta="right" ff="monospace">{ref ? fx(ref.value, r.dp) : "–"}</Table.Td>
                    <Table.Td ta="right" ff="monospace">{ref ? sgn(pctError(est, ref.value), 1) : "–"}</Table.Td>
                    <Table.Td>{ref ? (ref.from === "case" ? `the case (${c.reference.source})` : `catalogue record of ${c.name}`) : "none"}</Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        </Scroll>
      )}
    </Stack>
  );

  // ---- section 1: the fields of a record -------------------------------------
  const fieldsTable = (
    <Box data-fields="">
      <OriginMark of="reference" note="the classification is that of the catalogue's record of acetone; the values are read from it" />
      <Scroll>
        <Table verticalSpacing={4} withTableBorder={false}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>field of the record</Table.Th><Table.Th>quantity</Table.Th>
              <Table.Th>origin</Table.Th><Table.Th>consumed by</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {FIELDS.map((f) => (
              <Table.Tr key={f.field} data-field={f.field}>
                <Table.Td><Text size="xs" ff="monospace">{f.field}</Text></Table.Td>
                <Table.Td>{f.quantity}</Table.Td>
                <Table.Td>{f.origin}</Table.Td>
                <Table.Td>{f.consumer}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Scroll>
      {recAcetone && (
        <Text size="xs" c="dimmed" mt={4} data-record-values="">
          Acetone in the catalogue: T<sub>b</sub> = {fx(recAcetone.Tb_K, 2)} K, T<sub>c</sub> = {fx(recAcetone.Tc_K, 2)} K,
          P<sub>c</sub> = {fx(recAcetone.Pc_bar, 2)} bar, ω = {fx(recAcetone.omega, 4)}, ΔH<sub>vap</sub>(T<sub>b</sub>) = {fx(recAcetone.HvapTb_Jmol / 1000, 2)} kJ/mol,
          ΔH<sub>f</sub>° = {fx(recAcetone.dHf_298_Jmol / 1000, 2)} kJ/mol; Antoine (A, B, C) = ({recAcetone.antoine.join(", ")}) over
          {" "}{recAcetone.antoineRange.join(" to ")} K.
        </Text>
      )}
    </Box>
  );

  // ---- Example 1: the acentric factor against the Antoine fit ----------------
  const trEx = 0.7;
  const exOmega = recAcetone ? (() => {
    const T = trEx * recAcetone.Tc_K;
    const fromOmega = psatAtTr07_bar(recAcetone.Pc_bar, recAcetone.omega);
    const fromAntoine = antoinePsat_bar(recAcetone.antoine, T);
    const inWindow = T >= recAcetone.antoineRange[0] && T <= recAcetone.antoineRange[1];
    return { T, fromOmega, fromAntoine, inWindow, diff: pctError(fromOmega, fromAntoine) };
  })() : null;
  const exampleOmega = (
    <Example n={1} title="Acentric factor of acetone against its Antoine fit">
      <OriginMark of={["reference", "page"]}
        arithmetic="T = 0.7 T_c; P_sat = P_c 10^-(1 + ω); log10 P = A - B/(T + C); difference = 100 (first - second)/second"
        note="the critical constants, ω and the Antoine coefficients are the catalogue's record of acetone; the two vapour pressures are the page's arithmetic" />
      {exOmega ? (
        <Text size="sm" data-example-omega="">
          At T<sub>r</sub> = 0.7 the temperature is {fx(exOmega.T, 2)} K.  The definition of ω with ω = {fx(recAcetone!.omega, 4)} and
          P<sub>c</sub> = {fx(recAcetone!.Pc_bar, 2)} bar gives P<sup>sat</sup> = {fx(exOmega.fromOmega, 4)} bar.  The Antoine equation of
          the same record gives {fx(exOmega.fromAntoine, 4)} bar at that temperature, which
          {exOmega.inWindow ? " lies inside" : " lies outside"} the window of the fit
          ({recAcetone!.antoineRange.join(" to ")} K).  The two differ by {sgn(exOmega.diff, 2)} %: the acentric factor
          of the record and its vapour-pressure correlation describe the same curve at this point, as a value read
          from vapour-pressure data must.
        </Text>
      ) : <Text size="sm" c="dimmed">The record of acetone is read when the catalogue is available.</Text>}
    </Example>
  );

  // ---- Example 2: the Joback relations evaluated for acetone ------------------
  const sums = jobackSums(acetone.groups);
  const est = jobackEstimate(acetone.groups);
  const cc = JOBACK_CONSTANTS;
  const engineRel = (key: keyof JobackEstimate): number | null =>
    dAcetone && dAcetone[key] !== undefined ? Math.abs(est[key] - dAcetone[key]!) / Math.abs(dAcetone[key]!) : null;
  const exampleJoback = (
    <Example n={2} title="Joback relations for acetone, evaluated and compared with the engine">
      <OriginMark of={["engine", "page"]} run={exRun}
        arithmetic={`T_b = ${cc.Tb0} + S_Tb; T_c = T_b/(${cc.Tc0} + ${cc.Tc1} S_Tc - S_Tc^2); P_c = 1/(${cc.Pc0} + ${cc.Pc1} n_A - S_Pc)^2; ω by Lee-Kesler with P_c in atm`}
        note="the group increments are the curated table of the engine; the relations are evaluated here and set beside the engine's published estimates" />
      <Text size="sm" data-example-joback="">
        Acetone is 2 CH<sub>3</sub> + 1 ketone.  The sums are S<sub>Tb</sub> = {fx(sums.Tb, 2)} K,
        S<sub>Tc</sub> = {fx(sums.Tc, 4)}, S<sub>Pc</sub> = {fx(sums.Pc, 4)} and n<sub>A</sub> = {sums.nA} atoms.  Then
        T<sub>b</sub> = {cc.Tb0} + {fx(sums.Tb, 2)} = {fx(est.Tb_K, 2)} K;
        T<sub>c</sub> = {fx(est.Tb_K, 2)} / ({cc.Tc0} + {cc.Tc1} × {fx(sums.Tc, 4)} − {fx(sums.Tc, 4)}²) = {fx(est.Tc_K, 2)} K;
        P<sub>c</sub> = 1 / ({cc.Pc0} + {cc.Pc1} × {sums.nA} − ({fx(sums.Pc, 4)}))² = {fx(est.Pc_bar, 2)} bar;
        and the Lee-Kesler relation with P<sub>c</sub> = {fx(est.Pc_bar / cc.atm_bar, 3)} atm gives ω = {fx(est.omega, 4)}.
      </Text>
      {dAcetone ? (
        <Text size="sm">
          The engine publishes T<sub>b</sub> = {fx(dAcetone.Tb_K, 2)} K, T<sub>c</sub> = {fx(dAcetone.Tc_K, 2)} K,
          P<sub>c</sub> = {fx(dAcetone.Pc_bar, 2)} bar and ω = {fx(dAcetone.omega, 4)}; the largest relative difference from
          the arithmetic above is {(Math.max(...(["Tb_K", "Tc_K", "Pc_bar", "omega"] as const).map((k) => engineRel(k) ?? 0))).toExponential(1)}.
          The textbook relations and the engine's coincide for these four quantities; the acentric factor is the
          one entry of the table that is not a group sum.
        </Text>
      ) : <Text size="sm" c="dimmed">{PENDING}</Text>}
    </Example>
  );

  // ---- Example 3: the boiling-point error carried into the critical temperature
  const denom = cc.Tc0 + cc.Tc1 * sums.Tc - sums.Tc * sums.Tc;
  const tcAtCited = acetone.reference.Tb_K / denom;
  const exampleCarry = (
    <Example n={3} title="Error of the boiling point carried into the critical temperature">
      <OriginMark of={["engine", "page", "reference"]} run={exRun}
        arithmetic="T_c' = T_b,cited / (0.584 + 0.965 S_Tc - S_Tc^2); errors by 100 (x - x_ref)/x_ref"
        note="the estimates are the engine's; the cited values are the case's; the evaluation at the cited boiling point is the page's arithmetic" />
      {dAcetone ? (
        <Text size="sm" data-example-carry="">
          The estimated boiling point of acetone is {fx(dAcetone.Tb_K, 2)} K against the cited {acetone.reference.Tb_K} K, an
          error of {sgn(pctError(dAcetone.Tb_K!, acetone.reference.Tb_K), 2)} %.  The estimated critical temperature is
          {" "}{fx(dAcetone.Tc_K, 2)} K against {acetone.reference.Tc_K} K, {sgn(pctError(dAcetone.Tc_K!, acetone.reference.Tc_K), 2)} %.
          With the cited T<sub>b</sub> in the numerator and the same denominator {fx(denom, 4)} the relation gives
          T<sub>c</sub> = {fx(tcAtCited, 2)} K, {sgn(pctError(tcAtCited, acetone.reference.Tc_K), 2)} % against the cited value.
          The error of the critical temperature combines the error of the boiling point,
          {" "}{sgn(pctError(dAcetone.Tb_K!, acetone.reference.Tb_K), 2)} %, with the error that the relation has at this
          group sum for an exact boiling point, {sgn(pctError(tcAtCited, acetone.reference.Tc_K), 2)} %.
        </Text>
      ) : <Text size="sm" c="dimmed">{PENDING}</Text>}
    </Example>
  );

  // ---- Example 4: the error by class of compound ------------------------------
  const errKeys = ["Tb_K", "Tc_K", "Pc_bar", "omega"] as const;
  const exampleClass = (
    <Example n={4} title="Error of the estimate by class of compound">
      <OriginMark of={["engine", "page", "reference"]} run={exRun}
        arithmetic="error = 100 (estimate - reference)/reference, from the three cases' reference blocks"
        note="the estimates are the engine's; the references are those the cases cite; the errors are the page's arithmetic" />
      {diag.acetone && diag.ethanol && diag.benzene ? (
        <>
          <Scroll>
            <Table verticalSpacing={4} withTableBorder={false} data-example-class="">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>compound (groups)</Table.Th>
                  {errKeys.map((k) => <Table.Th key={k} ta="right">{ESTIMATE_ROWS.find((r) => r.key === k)!.label}, %</Table.Th>)}
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {COMPOUNDS.map((x) => (
                  <Table.Tr key={x.id}>
                    <Table.Td>{x.name} ({x.groupText})</Table.Td>
                    {errKeys.map((k) => (
                      <Table.Td key={k} ta="right" ff="monospace">
                        {sgn(pctError(diag[x.id]![k]!, x.reference[k]), 1)}
                      </Table.Td>
                    ))}
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Scroll>
          <Text size="sm">
            The aromatic ring is estimated within a few percent in every column.  The alcohol departs most in every
            column: the hydrogen bond between its molecules raises the boiling point and the critical pressure, and a
            first-order group increment holds no interaction between molecules.
          </Text>
        </>
      ) : <Text size="sm" c="dimmed">{PENDING}</Text>}
    </Example>
  );

  // ---- Example 5: the consistency of the estimated constants -------------------
  const exampleConsistency = (
    <Example n={5} title="Vapour pressure at the estimated boiling point">
      <OriginMark of={["engine", "page"]} run={exRun}
        arithmetic="difference = 100 (P_sat(T_b) - 1.01325 bar)/1.01325 bar"
        note="the vapour pressure is the engine's Ambrose-Walton evaluation on the estimated constants; the normal-boiling-point pressure is the definition" />
      {dAcetone && dAcetone.Psat_Tb_bar !== undefined ? (
        <Text size="sm" data-example-consistency="">
          By definition the vapour pressure at the normal boiling point is {cc.atm_bar} bar.  The engine's vapour pressure
          of the estimated constants, evaluated at the estimated T<sub>b</sub> = {fx(dAcetone.Tb_K, 2)} K, is
          {" "}{fx(dAcetone.Psat_Tb_bar, 4)} bar, which differs by {sgn(pctError(dAcetone.Psat_Tb_bar, cc.atm_bar), 2)} %.  The difference is
          the disagreement of the Joback and Lee-Kesler relations with the Ambrose-Walton correlation, taken together;
          it measures how far the set of estimated constants is from being one consistent fluid.
        </Text>
      ) : <Text size="sm" c="dimmed">{PENDING}</Text>}
    </Example>
  );

  // ---- the two drawn figures ---------------------------------------------------
  const omegaCurves = OMEGA_OF.map((name) => { const text = rawRecordFor(name); return { name, rec: text ? saturationScalars(text) : null }; });
  const omegaFigure = omegaCurves.every((q) => q.rec !== null) && (
    <OmegaFigure curves={omegaCurves.map((q) => ({ name: q.name, rec: q.rec! }))}
      mark={<OriginMark of={["reference", "page"]} arithmetic="log10(P/Pc) from log10 P = A - B/(T + C), at T = Tr Tc"
        note="the critical constants, the acentric factors and the Antoine coefficients are the catalogue's records; the curves are the page's arithmetic" />} />
  );
  const groupSumFigure = (
    <GroupSumFigure mark={<OriginMark of={["reference", "page"]} arithmetic="T_b = 198.2 + the sum of the group increments"
      note="the increments are the curated table of the engine and the cited values are the cases'; the sum is the page's arithmetic, compared with the engine's in Example 2" />} />
  );

  // ---- the chapter: one section per quantity or method -------------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: ORIGINS_SECTIONS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "origins", title: ORIGINS_SECTIONS[0]!.title,
      pieces: [bench(estimateFigure), { kind: "step", n: 1 }, bench(fieldsTable)] },
    section("correlated", 2, ...(omegaFigure ? [bench(omegaFigure)] : []), bench(exampleOmega)),
    section("group-contribution", 3, bench(groupSumFigure)),
    section("joback", 4, bench(exampleJoback)),
    section("error", 5, bench(exampleCarry), bench(exampleClass), bench(exampleConsistency)),
    {
      id: "catalogue", title: ORIGINS_SECTIONS[5]!.title,
      pieces: [
        { kind: "step", n: 6 },
        bench(
          <Text size="xs" c="dimmed">
            Next chapter:{" "}
            <Anchor component="button" type="button" size="xs" onClick={() => setActiveMethodTool("property-trust")}>
              Consistency of property data
            </Anchor>{" "}
            (two sources that disagree).
          </Text>),
      ],
    },
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Origin of property data: measurement, correlation, estimation",
    question: ORIGINS_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Acetone from {acetone.groupText}: T<sub>b</sub> = {fx(dAcetone?.Tb_K, 1)} K against the cited {acetone.reference.Tb_K} K
          ({dAcetone ? sgn(pctError(dAcetone.Tb_K!, acetone.reference.Tb_K), 1) : "…"} %).
        </Text>
        <OriginMark of={["engine", "page", "reference"]} run={exRun}
          note="the estimate is the engine's run in the browser; the cited value is the case's; the error is the page's arithmetic" />
      </Group>
    ),
    steps: ORIGINS_SECTIONS, quiz: ORIGINS_QUIZ, limits: ORIGINS_LIMITS,
    blocks,
  };
  return <LessonDocument tool="property-origins" doc={doc} />;
}

export default PropertyOriginsTool;
