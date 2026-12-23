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
  ReactionEnthalpyTool -- the chapter "Reaction enthalpy and temperature" as a
  handbook chapter with a live engine (registry id `reaction-enthalpy`;
  C535, DEV.md 4c C31).

  THE FIGURE is one choupoProps run in the browser: the witness's `haberT`
  operation, the standard reaction enthalpy of N2 + 3 H2 -> 2 NH3 at seven
  temperatures, read from the operation's own diagnostics (per mole of
  reaction, divided here by the two moles of ammonia).  The worked examples
  set the page's arithmetic (reactionEnthalpyBench.ts: the reaction heat
  capacity and its integral from the three catalogue records, the straight
  line of a constant reaction heat capacity) beside the engine's values; every
  number carries its origin mark.  The text is in reactionEnthalpyLesson.ts.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { Alert, Badge, Box, Group, Loader, Slider, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import { KnobField } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  BASE_DATA_DH, ENTHALPY_OP, ENTHALPY_TEMPERATURES, ENTHALPY_WITNESS, NH3_PER_REACTION, T_DATUM,
  diagKey, inRange, kirchhoffConstant, kirchhoffFromRecords, reactionCp, reactionEnthalpyDatum,
  reactionSpecies, sensibleTerms, type Species,
} from "./reactionEnthalpyBench.js";
import { ENTHALPY_LIMITS, ENTHALPY_OPENING, ENTHALPY_QUIZ, ENTHALPY_STEPS } from "./reactionEnthalpyLesson.js";
import { OriginMark, type EngineRun } from "./origin.js";

export {
  BASE_DATA_DH, ENTHALPY_OP, ENTHALPY_TEMPERATURES, ENTHALPY_WITNESS, NH3_PER_REACTION, diagKey, kirchhoffConstant,
};

const INK = "var(--mantine-color-dimmed)";
const GRID = "var(--mantine-color-default-border)";
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

/** The temperature of the isothermal balance (Example 4) and of the straight-line check (Example 2), K. */
const T_REACTOR = 773.15;
/** The first declared temperature above the datum: the interval of the default slope, K. */
const T_FIRST = 400;

const fx = (v: number | null | undefined, d: number): string =>
  (v !== null && v !== undefined && Number.isFinite(v) ? v.toFixed(d).replace("-", "−") : "…");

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
  <Text size="sm" c="dimmed">The example is evaluated once the engine's run and the catalogue's records are in hand.</Text>
);

export function ReactionEnthalpyTool(): JSX.Element {
  const run = useMethodRun(ENTHALPY_WITNESS, [], "haberT", "choupoProps");
  const live: EngineRun = { mode: "live", case: ENTHALPY_WITNESS, busy: run.busy, runKey: "haberT" };
  const diag = run.result?.operationResults
    ?.find((o) => o.name === ENTHALPY_OP && o.type === "reactionGibbs")?.diagnostics;
  const pts = ENTHALPY_TEMPERATURES.map((T) => {
    const v = diag?.[diagKey(T)];
    return { T, dH: typeof v === "number" ? v / NH3_PER_REACTION : null };
  });
  const ready = pts.every((p) => p.dH !== null);
  const dHof = (T: number): number | null => pts.find((p) => p.T === T)?.dH ?? null;
  const dH0 = dHof(T_DATUM), dH1 = dHof(T_FIRST), dHr = dHof(T_REACTOR);

  const records = useMemo((): { sp: Species[] | null; err: string | null } => {
    try { return { sp: reactionSpecies(), err: null }; }
    catch (e) { return { sp: null, err: e instanceof Error ? e.message : String(e) }; }
  }, []);
  const sp = records.sp;

  // The default constant reaction heat capacity: the engine's first interval, J/(K mol NH3).
  const slope0 = dH0 !== null && dH1 !== null ? 1000 * (dH1 - dH0) / (T_FIRST - T_DATUM) : null;
  const [dCpSet, setDCpSet] = useState<number | null>(null);
  const dCp = dCpSet ?? (slope0 !== null ? Math.round(slope0 * 2) / 2 : -21);

  const alerts = (run.err || records.err) ? (
    <Alert color="red" variant="light" title={run.err ? "The engine stopped the run" : "A catalogue record could not be read"}>
      <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{run.err ?? records.err}</Text>
    </Alert>
  ) : null;

  // ---- the figure and its control: first on the page --------------------------
  const chart = (() => {
    if (!ready || dH0 === null) return null;
    const W = 560, H = 272, L = 64, R = 18, Tp = 28, B = 42;
    const tLo = 280, tHi = 820;
    const vals = pts.map((p) => p.dH as number);
    const kLo = kirchhoffConstant(dH0, dCp, T_DATUM, tLo);
    const kHi = kirchhoffConstant(dH0, dCp, T_DATUM, tHi);
    const vLo = Math.min(...vals, kLo, kHi, BASE_DATA_DH) - 1;
    const vHi = Math.max(...vals, kLo, kHi, BASE_DATA_DH) + 1;
    const px = (T: number) => L + ((T - tLo) / (tHi - tLo)) * (W - L - R);
    const py = (v: number) => Tp + ((vHi - v) / (vHi - vLo)) * (H - Tp - B);
    return (
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img"
        aria-label="standard reaction enthalpy of ammonia synthesis against temperature">
        <line x1={L} y1={H - B} x2={W - R} y2={H - B} stroke={GRID} />
        <line x1={L} y1={Tp} x2={L} y2={H - B} stroke={GRID} />
        <text x={(W + L) / 2} y={H - 8} fontSize={11} fill={INK}
          textAnchor="middle">temperature, K</text>
        <text x={8} y={Tp - 14} fontSize={11} fill={INK}>kJ per mol NH₃</text>
        {[300, 400, 500, 600, 700, 800].map((T) => (
          <text key={T} x={px(T)} y={H - B + 14} fontSize={10} fill={INK}
            textAnchor="middle">{T}</text>
        ))}
        {[Math.ceil(vLo), Math.floor(vHi)].map((v) => (
          <text key={v} x={L - 6} y={py(v) + 3} fontSize={10} fill={INK}
            textAnchor="end">{v}</text>
        ))}
        <line x1={px(tLo)} y1={py(BASE_DATA_DH)} x2={px(tHi)} y2={py(BASE_DATA_DH)}
          stroke="var(--mantine-color-red-6)" strokeDasharray="5 4" />
        <text x={px(tHi) - 4} y={py(BASE_DATA_DH) - 5} fontSize={10}
          fill="var(--mantine-color-red-6)" textAnchor="end">
          base data, {fx(BASE_DATA_DH, 1)} (the 298.15 K value)
        </text>
        <line x1={px(tLo)} y1={py(kLo)} x2={px(tHi)} y2={py(kHi)}
          stroke="var(--mantine-color-orange-6)" strokeDasharray="2 3" />
        {pts.map((p) => (
          <circle key={p.T} cx={px(p.T)} cy={py(p.dH as number)} r={4.5}
            fill="var(--mantine-color-blue-6)" />
        ))}
      </svg>
    );
  })();

  const figureBench = (
    <Stack gap="xs" data-card="reaction-enthalpy-figure">
      <Text size="xs" c={INK}>
        Standard reaction enthalpy of N₂ + 3 H₂ → 2 NH₃, per mole of NH₃, against temperature.  Blue points: the
        engine, at seven temperatures.  Red dashed line: the base-data value.  Orange dotted line: Kirchhoff's
        relation with a constant reaction heat capacity through the 298.15 K point.
      </Text>
      <Box style={{ display: "grid", gap: 14, gridTemplateColumns: "minmax(200px, 250px) 1fr" }}>
        <Stack gap={10}>
          <OriginMark of="assumption" set={["constant reaction heat capacity"]} />
          <KnobField label={`constant reaction heat capacity = ${fx(dCp, 1)} J/(K·mol NH₃)`}>
            <Slider min={-40} max={0} step={0.5} value={dCp} onChange={setDCpSet} label={null} />
          </KnobField>
          <Text size="xs" c={INK}>
            The initial value is the mean slope of the engine's first interval, 298.15 K to {T_FIRST} K,
            rounded to the step of the control; Example 2 uses the unrounded slope.
          </Text>
          {run.busy && (
            <Group gap={6} wrap="nowrap">
              <Loader size="xs" />
              <Text size="xs" c={INK}>one property run…</Text>
            </Group>
          )}
          <Stack gap={4}>
            <Badge variant="light" color="blue" tt="none">
              engine at {T_DATUM} K: {fx(dH0, 2)} kJ/mol NH₃
            </Badge>
            <Badge variant="light" color="blue" tt="none">
              engine at {T_REACTOR} K: {fx(dHr, 2)}
            </Badge>
            <Badge variant="light" color="orange" tt="none">
              straight line at {T_REACTOR} K: {fx(dH0 !== null ? kirchhoffConstant(dH0, dCp, T_DATUM, T_REACTOR) : null, 2)}
            </Badge>
          </Stack>
        </Stack>
        <Box style={{ minWidth: 0 }}>
          <OriginMark of={["engine", "page", "reference", "assumption"]} run={live}
            note="blue: the witness run in this browser (choupoProps, operation reactionGibbs); red: the base-data value of the PEQ 2026-27 project, section 2.4, a tabulated value and not a run; orange: Kirchhoff's relation with the constant reaction heat capacity set by the control, computed on this page" />
          {chart ?? (
            <Text size="sm" c={INK}>
              {run.busy ? "computing the seven temperatures…" : "the engine's values have yet to arrive"}
            </Text>
          )}
        </Box>
      </Box>
    </Stack>
  );

  // ---- Example 1: the seven values, and the base-data value --------------------
  const example1 = (
    <Example n={1} title="Standard reaction enthalpy of ammonia synthesis at seven temperatures">
      <OriginMark of={["engine", "page", "reference"]} run={live}
        note="the engine's value per mole of reaction is the witness's diagnostic; per mole of NH3 it is that value divided by 2 (page); the base-data value is the PEQ 2026-27 project's, a tabulated 298.15 K figure"
        arithmetic="per mole of NH3 = per mole of reaction / 2;  under-statement = 1 − |base-data value| / |engine value|" />
      {ready ? (
        <Table.ScrollContainer minWidth={520}>
          <Table withTableBorder withColumnBorders fz="xs" data-example-seven="">
            <Table.Thead><Table.Tr>
              <Table.Th>T, K</Table.Th><Table.Th>per mole of reaction, kJ</Table.Th>
              <Table.Th>per mole of NH₃, kJ</Table.Th>
              <Table.Th>base data {fx(BASE_DATA_DH, 1)} under-states the heat by, %</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {pts.map((p) => (
                <Table.Tr key={p.T}>
                  <Table.Td>{p.T}</Table.Td>
                  <Table.Td>{fx(p.dH! * NH3_PER_REACTION, 2)}</Table.Td>
                  <Table.Td>{fx(p.dH, 2)}</Table.Td>
                  <Table.Td>{fx(100 * (1 - Math.abs(BASE_DATA_DH) / Math.abs(p.dH!)), 1)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      ) : WAIT}
      <Text size="sm">
        The magnitude of the reaction enthalpy grows with temperature.  The base-data value is close to the
        engine's value at 298.15 K and differs from it at the temperatures of a converter.
      </Text>
    </Example>
  );

  // ---- Example 2: the reaction heat capacity from the engine's points ----------
  const lineAt = (T: number): number | null =>
    dH0 !== null && slope0 !== null ? kirchhoffConstant(dH0, slope0, T_DATUM, T) : null;
  const example2 = (
    <Example n={2} title="Mean reaction heat capacity and the straight line">
      <OriginMark of={["engine", "page"]} run={live}
        arithmetic="mean Δcp over [298.15 K, T] = (ΔH(T) − ΔH(298.15 K)) / (T − 298.15 K), with ΔH per mole of NH3;  straight line: ΔH(T) = ΔH(298.15 K) + Δcp(first interval) (T − 298.15 K)" />
      {ready && slope0 !== null ? (
        <Table.ScrollContainer minWidth={520}>
          <Table withTableBorder withColumnBorders fz="xs" data-example-cp="">
            <Table.Thead><Table.Tr>
              <Table.Th>T, K</Table.Th><Table.Th>engine, kJ/mol NH₃</Table.Th>
              <Table.Th>mean Δcp from 298.15 K, J/(K·mol NH₃)</Table.Th>
              <Table.Th>straight line, kJ/mol NH₃</Table.Th>
              <Table.Th>line minus engine, kJ/mol NH₃</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {pts.slice(1).map((p) => {
                const ln = lineAt(p.T);
                return (
                  <Table.Tr key={p.T}>
                    <Table.Td>{p.T}</Table.Td><Table.Td>{fx(p.dH, 2)}</Table.Td>
                    <Table.Td>{fx(1000 * (p.dH! - dH0!) / (p.T - T_DATUM), 2)}</Table.Td>
                    <Table.Td>{fx(ln, 2)}</Table.Td><Table.Td>{fx(ln! - p.dH!, 2)}</Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      ) : WAIT}
      <Text size="sm">
        The straight line carries the slope of the first interval, {fx(slope0, 2)} J/(K·mol NH₃).  The mean
        reaction heat capacity rises towards zero as the temperature grows, so the line departs from the
        engine's values by an amount that increases with the distance from 298.15 K; at {T_REACTOR} K the
        difference is {fx(lineAt(T_REACTOR) !== null && dHr !== null ? lineAt(T_REACTOR)! - dHr : null, 2)} kJ
        per mole of NH₃.
      </Text>
    </Example>
  );

  // ---- Example 3: Kirchhoff's integral from the records, against the engine -----
  const example3 = (
    <Example n={3} title="Kirchhoff's integral of the catalogue polynomials against the engine">
      <OriginMark of={["engine", "reference"]} run={live}
        note="the formation enthalpies and the heat-capacity polynomials are the catalogue records N2, H2 and NH3 that the witness reads" />
      <OriginMark of="page"
        arithmetic="ΔH(T) = Σ ν_i ΔfH_i + Σ ν_i ∫ cp_i dT over 298.15 K to T, per mole of NH3 (ν = −1/2, −3/2, +1);  Δcp(T) = Σ ν_i cp_i(T)" />
      {ready && sp ? (
        <>
          <Text size="sm" data-example-records="">
            Formation enthalpies at 298.15 K, J/mol: {sp.map((x) => `${x.name} ${fx(x.hf, 0)}`).join(", ")}.
            Per mole of NH₃, the sum of ν ΔfH is {fx(reactionEnthalpyDatum(sp), 2)} kJ.  The polynomial
            coefficients (a, b, c, d) are, for {sp.map((x) => `${x.name}: (${x.cp.join(", ")})`).join("; ")}.
          </Text>
          <Table.ScrollContainer minWidth={560}>
            <Table withTableBorder withColumnBorders fz="xs" data-example-kirchhoff="">
              <Table.Thead><Table.Tr>
                <Table.Th>T, K</Table.Th><Table.Th>Δcp(T), J/(K·mol NH₃)</Table.Th>
                <Table.Th>engine, kJ/mol NH₃</Table.Th><Table.Th>integral of the records, kJ/mol NH₃</Table.Th>
                <Table.Th>difference, kJ/mol NH₃</Table.Th><Table.Th>inside every record's span</Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                {pts.map((p) => {
                  const k = kirchhoffFromRecords(sp, p.T);
                  return (
                    <Table.Tr key={p.T}>
                      <Table.Td>{p.T}</Table.Td><Table.Td>{fx(reactionCp(sp, p.T), 2)}</Table.Td>
                      <Table.Td>{fx(p.dH, 4)}</Table.Td><Table.Td>{fx(k, 4)}</Table.Td>
                      <Table.Td>{k === p.dH! ? "0" : (k - p.dH!).toExponential(1)}</Table.Td>
                      <Table.Td>{inRange(sp, p.T) ? "yes" : "no"}</Table.Td>
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
          <Text size="sm">
            The page's integral of the three polynomials reproduces the engine's value at every temperature to
            within the digits of the engine's output.  The reaction heat capacity is negative throughout and
            rises towards zero with temperature; a constant value is a fair description only over a short
            interval.
          </Text>
        </>
      ) : WAIT}
    </Example>
  );

  // ---- Example 4: the isothermal balance, two paths ---------------------------
  const sens = sp ? sensibleTerms(sp, T_REACTOR) : null;
  const path1 = dH0 !== null && sens ? -sens.reactants + dH0 + sens.product : null;
  const example4 = (
    <Example n={4} title={`Isothermal balance at ${T_REACTOR} K by two paths`}>
      <OriginMark of={["engine", "reference"]} run={live}
        note="ΔH at 298.15 K and at the reactor temperature: the engine; the sensible heats: the catalogue polynomials of N2, H2 and NH3" />
      <OriginMark of="page"
        arithmetic="path 1: q = −q_R + ΔH(298.15 K) + q_P;  path 2: q = ΔH(T);  q_R, q_P = ∫ cp dT from 298.15 K to T, times the coefficient per mole of NH3" />
      {ready && sens && path1 !== null && dHr !== null && dH0 !== null ? (
        <Table.ScrollContainer minWidth={420}>
          <Table withTableBorder withColumnBorders fz="xs" data-example-two-paths="">
            <Table.Thead><Table.Tr><Table.Th>term, T = {T_REACTOR} K</Table.Th><Table.Th>kJ per mole of NH₃</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              <Table.Tr><Table.Td>cooling the reactants, −q_R</Table.Td><Table.Td>{fx(-sens.reactants, 2)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>reaction at 298.15 K, ΔH(298.15 K) (engine)</Table.Td><Table.Td>{fx(dH0, 2)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>heating the product, q_P</Table.Td><Table.Td>{fx(sens.product, 2)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>path 1, the sum</Table.Td><Table.Td>{fx(path1, 2)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>path 2, ΔH({T_REACTOR} K) (engine)</Table.Td><Table.Td>{fx(dHr, 2)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>path 1 minus path 2</Table.Td><Table.Td>{(path1 - dHr).toExponential(1)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>sensible terms together, ΔH(T) − ΔH(298.15 K)</Table.Td><Table.Td>{fx(dHr - dH0, 2)}</Table.Td></Table.Tr>
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      ) : WAIT}
      <Text size="sm">
        The two paths give one duty.  The 298.15 K value used alone as the heat released at {T_REACTOR} K
        under-states the heat removal by {fx(dH0 !== null && dHr !== null ? 100 * (1 - Math.abs(dH0) / Math.abs(dHr)) : null, 1)} %
        of the engine's value in this balance, where feed and product are both at {T_REACTOR} K.
      </Text>
    </Example>
  );

  // ---- Example 5: the inlet temperature of an adiabatic bed --------------------
  const example5 = (
    <Example n={5} title="Error of the 298.15 K value at the inlet temperature of a bed">
      <OriginMark of={["engine", "page"]} run={live}
        arithmetic="relative error = (|ΔH(T_in)| − |ΔH(298.15 K)|) / |ΔH(T_in)|, per mole of NH3" />
      {ready ? (
        <Table.ScrollContainer minWidth={420}>
          <Table withTableBorder withColumnBorders fz="xs" data-example-inlet="">
            <Table.Thead><Table.Tr>
              <Table.Th>T_in, K</Table.Th><Table.Th>ΔH(T_in), kJ/mol NH₃</Table.Th>
              <Table.Th>ΔH(298.15 K), kJ/mol NH₃</Table.Th><Table.Th>relative error, %</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {pts.slice(1, 5).map((p) => (
                <Table.Tr key={p.T}>
                  <Table.Td>{p.T}</Table.Td><Table.Td>{fx(p.dH, 2)}</Table.Td><Table.Td>{fx(dH0, 2)}</Table.Td>
                  <Table.Td>{fx(100 * (Math.abs(p.dH!) - Math.abs(dH0!)) / Math.abs(p.dH!), 1)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      ) : WAIT}
      <Text size="sm">
        The error is zero at an inlet of 298.15 K and grows with the inlet temperature.  It enters the estimate
        of the temperature rise in proportion, so a rise computed with the 298.15 K value is low by the same
        fraction.
      </Text>
    </Example>
  );

  // ---- Example 6: the one-line check -------------------------------------------
  const cp0 = sp ? reactionCp(sp, T_DATUM) : null;
  const example6 = (
    <Example n={6} title="The 298.15 K value against the size of the correction">
      <OriginMark of={["engine", "reference"]} run={live}
        note="ΔH(T) is the engine's; Δcp at 298.15 K is the sum of the catalogue polynomials of N2, H2 and NH3 at 298.15 K" />
      <OriginMark of="page"
        arithmetic="estimate = |Δcp(298.15 K)| |T − 298.15 K| / |ΔH(298.15 K)|;  actual = |ΔH(T) − ΔH(298.15 K)| / |ΔH(298.15 K)|" />
      {ready && cp0 !== null && dH0 !== null ? (
        <>
          <Text size="sm">Δcp at 298.15 K: {fx(cp0, 2)} J/(K·mol NH₃).</Text>
          <Table.ScrollContainer minWidth={420}>
            <Table withTableBorder withColumnBorders fz="xs" data-example-check="">
              <Table.Thead><Table.Tr>
                <Table.Th>T, K</Table.Th><Table.Th>estimate, %</Table.Th><Table.Th>actual change of ΔH, %</Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                {pts.slice(1).map((p) => (
                  <Table.Tr key={p.T}>
                    <Table.Td>{p.T}</Table.Td>
                    <Table.Td>{fx(100 * Math.abs(cp0) * (p.T - T_DATUM) / 1000 / Math.abs(dH0), 1)}</Table.Td>
                    <Table.Td>{fx(100 * Math.abs(p.dH! - dH0) / Math.abs(dH0), 1)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
          <Text size="sm">
            The estimate overstates the change because |Δcp| falls with temperature; both columns are the
            same order of magnitude, and both are large at the temperatures of a converter.
          </Text>
        </>
      ) : WAIT}
    </Example>
  );

  // ---- the chapter: one section per quantity, titled by it ---------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: ENTHALPY_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "standard-reaction-enthalpy", title: ENTHALPY_STEPS[0]!.title,
      pieces: [bench(figureBench), { kind: "step", n: 1 }, bench(example1)] },
    section("kirchhoff", 2, bench(example2)),
    section("engine-evaluation", 3, bench(example3)),
    section("isothermal-balance", 4, bench(example4)),
    section("adiabatic-rise", 5, bench(example5)),
    section("elements-datum", 6),
    section("range", 7, bench(example6)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Reaction enthalpy and temperature",
    question: ENTHALPY_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          N₂ + 3 H₂ → 2 NH₃: ΔᵣH° = {fx(dH0, 2)} kJ per mole of NH₃ at {T_DATUM} K and {fx(dHr, 2)} kJ at {T_REACTOR} K.
        </Text>
        <OriginMark of="engine" run={live} />
      </Group>
    ),
    steps: ENTHALPY_STEPS, quiz: ENTHALPY_QUIZ, limits: ENTHALPY_LIMITS,
    blocks,
  };
  return <LessonDocument tool="reaction-enthalpy" doc={doc} alerts={alerts} />;
}

export default ReactionEnthalpyTool;

export { ENTHALPY_LIMITS, ENTHALPY_OPENING, ENTHALPY_QUIZ, ENTHALPY_STEPS };
