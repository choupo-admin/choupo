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
  StateFunctionExample -- the example of the step "State functions and path
  quantities: d and delta" (thermodynamic-system, BACKLOG C751): one ideal gas
  in the engine, two paths between the same two states and the closed cycle.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The molar enthalpy and entropy
  of each state are the engine's (props/thermo/stateFunction01_two_paths_ideal_gas).
  Every other number is the page's declared arithmetic on them: Q = h2 - h1 on
  an isobar, Q = T (s2 - s1) on an isotherm, the sums, the ratio to ln 2.
\*---------------------------------------------------------------------------*/

import { Box, Group, Loader, Table, Text, Title } from "@mantine/core";

import type { RunResult } from "../../adapters/SolverAdapter.js";
import { OriginMark } from "./origin.js";
import { StateFunctionScales } from "./StateFunctionScales.js";
import {
  STATE_FUNCTION_CASE, STATE_NAMES, arrangements, gasStates, twoPaths, type Leg,
} from "./stateFunctionFacts.js";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const g5 = sig(5), g6 = sig(6);
/** Fixed decimals, a rounding remainder printing as zero. */
const fx = (d: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d) : "—";
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

const FORMULA = { isobar: "Q = h₂ − h₁", isotherm: "Q = T (s₂ − s₁)" } as const;

function LegRows({ legs, label }: { legs: readonly Leg[]; label: string }): JSX.Element {
  return (
    <>
      {legs.map((l) => (
        <Table.Tr key={`${label}${l.from}${l.to}`} data-leg={`${l.from}-${l.to}`}>
          <Table.Td>{label}</Table.Td>
          <Table.Td>{l.from} → {l.to}</Table.Td>
          <Table.Td>{l.kind === "isobar" ? (l.Q >= 0 ? "heat at constant P" : "cool at constant P")
            : (l.Q >= 0 ? "expand at constant T" : "compress at constant T")}</Table.Td>
          <Table.Td>{FORMULA[l.kind]}</Table.Td>
          <Table.Td style={{ textAlign: "right" }}>{g6(l.Q)}</Table.Td>
          <Table.Td style={{ textAlign: "right" }}>{g6(l.dS)}</Table.Td>
        </Table.Tr>
      ))}
    </>
  );
}

const LEG_HEAD = (
  <Table.Thead><Table.Tr>
    <Table.Th>path</Table.Th><Table.Th>leg</Table.Th><Table.Th>process, reversible</Table.Th>
    <Table.Th>page's formula</Table.Th><Table.Th>Q, J/mol</Table.Th><Table.Th>Δs, J/(mol K)</Table.Th>
  </Table.Tr></Table.Thead>
);

export function StateFunctionExample({ run, busy, err }: { run: RunResult | null; busy: boolean; err: string | null }): JSX.Element {
  const states = gasStates(run);
  const p = twoPaths(run);
  const a = arrangements(run);
  const engine = { mode: "live", case: STATE_FUNCTION_CASE, busy, runKey: `gas:${p ? 1 : 0}` } as const;
  return (
    <Box p="xs" style={CARD} data-card="example-state-functions">
      <Title order={5}>Example 1. One gas, two paths and a cycle (engine run)</Title>
      <Text size="sm" mt={4}>
        One ideal gas, nitrogen with the ideal-gas model of the engine, goes from A (300 K, 1 bar) to B (600 K,
        5 bar) in two ways.  Path 1 heats it at constant pressure to C1 (600 K, 1 bar) and then compresses it at
        constant temperature.  Path 2 compresses it at constant temperature to C2 (300 K, 5 bar) and then heats
        it at constant pressure.  Each leg is reversible.  The engine gives the molar enthalpy and entropy of
        each state; the heat of each leg is the page's arithmetic on them.
      </Text>
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">solving the six states</Text></Group>}
      {err && <Text size="xs" c="red" ff="monospace">{err}</Text>}
      <OriginMark of="engine" run={engine}
        note="the temperature, pressure, molar enthalpy and molar entropy of each of the six states are the engine's operation results, one propertyPoint per state" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-gas-states="">
          <Table.Thead><Table.Tr>
            <Table.Th>state</Table.Th><Table.Th>T, K</Table.Th><Table.Th>P, bar</Table.Th>
            <Table.Th>h, J/mol</Table.Th><Table.Th>s, J/(mol K)</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {STATE_NAMES.map((n) => (
              <Table.Tr key={n} data-state={n}>
                <Table.Td>{n}</Table.Td>
                <Table.Td style={{ textAlign: "right" }}>{g5(states[n]?.T)}</Table.Td>
                <Table.Td style={{ textAlign: "right" }}>{g5(states[n] ? states[n]!.P / 1e5 : null)}</Table.Td>
                <Table.Td style={{ textAlign: "right" }}>{g6(states[n]?.h)}</Table.Td>
                <Table.Td style={{ textAlign: "right" }}>{g6(states[n]?.s)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <OriginMark of="page"
        arithmetic="Q = h₂ − h₁ on an isobar and Q = T (s₂ − s₁) on an isotherm, both reversible; Δs = s₂ − s₁; the sums over the legs of a path"
        note="the heats, the changes of entropy and the sums are the page's arithmetic on the engine's enthalpies and entropies; no heat capacity and no gas constant is used" />
      {p && (
        <Box style={SCROLL} mt={6}>
          <Table withTableBorder withColumnBorders fz="xs" data-gas-paths="">
            {LEG_HEAD}
            <Table.Tbody>
              <LegRows legs={p.path1} label="1" />
              <LegRows legs={p.path2} label="2" />
              <Table.Tr data-total="path1"><Table.Td>1</Table.Td><Table.Td>A → B</Table.Td><Table.Td>sum of the legs</Table.Td><Table.Td>Q₁</Table.Td>
                <Table.Td style={{ textAlign: "right" }}>{g6(p.Q1)}</Table.Td><Table.Td style={{ textAlign: "right" }}>{g6(p.dS1)}</Table.Td></Table.Tr>
              <Table.Tr data-total="path2"><Table.Td>2</Table.Td><Table.Td>A → B</Table.Td><Table.Td>sum of the legs</Table.Td><Table.Td>Q₂</Table.Td>
                <Table.Td style={{ textAlign: "right" }}>{g6(p.Q2)}</Table.Td><Table.Td style={{ textAlign: "right" }}>{g6(p.dS2)}</Table.Td></Table.Tr>
            </Table.Tbody>
          </Table>
        </Box>
      )}
      <Text size="sm" mt={6} data-two-paths="">
        The change of entropy from A to B is the same by both paths, {g5(p?.dS1)} and {g5(p?.dS2)} J/(mol K),
        because it is a difference of two values of a state function.  The heat is not: {g5(p?.Q1)} J/mol by
        path 1 and {g5(p?.Q2)} J/mol by path 2, the two paths between the same states.  The enthalpy change is
        the same too, since the gas is ideal and the end states have the same temperatures: the heat of the
        isobaric leg is the same in the two paths, and the difference is in the isothermal leg, where the heat
        is the temperature of the leg times the entropy change.
      </Text>
      {p && (
        <>
          <Text size="sm" mt={6}>
            The cycle A → C1 → B → C2 → A is path 1 followed by path 2 backwards.  Its four legs are those of
            the table, plus B → C2 (cooling at 5 bar) and C2 → A (expansion at 300 K).
          </Text>
          <Box style={SCROLL}>
            <Table withTableBorder withColumnBorders fz="xs" data-gas-cycle="">
              {LEG_HEAD}
              <Table.Tbody>
                <LegRows legs={p.cycle} label="cycle" />
                <Table.Tr data-total="cycle">
                  <Table.Td>cycle</Table.Td><Table.Td>A → A</Table.Td><Table.Td>sum of the four legs</Table.Td>
                  <Table.Td>∮δQ and ∮dS</Table.Td>
                  <Table.Td style={{ textAlign: "right" }}>{g6(p.cycleQ)}</Table.Td>
                  <Table.Td style={{ textAlign: "right" }}>{fx(4)(p.cycleDS)}</Table.Td>
                </Table.Tr>
              </Table.Tbody>
            </Table>
          </Box>
          <OriginMark of="page" arithmetic="∮dS = Σ Δs over the four legs; ∮δQ = Σ Q over the four legs; work done on the gas = −∮δQ, because ∮dU = 0"
            note="the sums are the page's; the entropy sum is zero to the rounding of the engine's printed digits" />
          <Text size="sm" mt={4} data-cycle="">
            Around the cycle the entropy returns to its starting value, ∮dS = {fx(4)(p.cycleDS)} J/(mol K), and the
            heat does not: ∮δQ = {g5(p.cycleQ)} J/mol.  The energy of the gas also returns to its value, so this
            net heat is the net work: {g5(p.cycleW)} J/mol of work is done on the gas and the same amount of heat
            leaves it, the cycle of a heat pump.  A property integrates to zero around a closed path, a path
            quantity does not.
          </Text>
        </>
      )}
      <Title order={6} mt={8}>Counting the arrangements</Title>
      <Text size="sm" mt={2}>
        States A and D differ by the volume only: D (300 K, 0.5 bar) has twice the volume of A (300 K, 1 bar).
        The engine's entropy difference, divided by ln 2, is the number the count predicts to be the gas constant.
      </Text>
      <Table withTableBorder withColumnBorders fz="xs" data-gas-count="">
        <Table.Tbody>
          <Table.Tr><Table.Td>s(D) − s(A), engine's entropies</Table.Td><Table.Td style={{ textAlign: "right" }}>{g6(a?.dsDoubling)}</Table.Td><Table.Td>J/(mol K)</Table.Td><Table.Td>page</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>(s(D) − s(A)) / ln 2 = N k ln 2 / (n ln 2)</Table.Td><Table.Td style={{ textAlign: "right" }}>{g6(a?.ratio)}</Table.Td><Table.Td>J/(mol K)</Table.Td><Table.Td>page</Table.Td></Table.Tr>
        </Table.Tbody>
      </Table>
      <OriginMark of="page" arithmetic="Δs = s(D) − s(A); ratio = Δs / ln 2"
        note="the doubling of the volume and the count 2^N are the page's argument; the ratio is the gas constant of the engine's own property package, recovered from two of its entropies" />
      <StateFunctionScales run={run} />
    </Box>
  );
}
