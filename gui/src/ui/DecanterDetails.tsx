/* Copyright (C) 2026 Vítor Geraldes */
/* SPDX-License-Identifier: GPL-3.0-or-later */
/** The selection card of a column's decanter: only numbers the column published. */
import { Stack, Table, Text } from "@mantine/core";
import { decanterOf, decanterRun } from "../case/decanterView.js";
import type { UnitSpec } from "../case/types.js";
import { formatSig, formatTemperature, temperatureLabel, type TemperatureUnit } from "../state/displayUnits.js";

export function DecanterDetails({ unit, kpis, tUnit }: {
  unit: UnitSpec; kpis: { [k: string]: number } | undefined; tUnit: TemperatureUnit;
}) {
  const dec = decanterOf(unit);
  const run = decanterRun(kpis);
  if (!dec) return null;
  if (!run)
    return <Text size="xs" c="dimmed">Decanter of {unit.name}: reflux {dec.reflux ?? "?"} layer.  Run the case to see its numbers.</Text>;
  const f = (v: number | undefined) => (v === undefined ? "—" : formatSig(v, 4));
  return (
    <Stack gap={6} data-testid="decanter-details">
      <Text size="xs" fw={600}>Decanter of {unit.name}</Text>
      <Text size="xs">
        T = {formatTemperature(run.T_K!, tUnit)} {temperatureLabel(tUnit)}; reflux = the {dec.reflux ?? "?"} layer;
        organic fraction of the condensate {f(run.organicFraction)}; reflux ratio {f(run.refluxRatio)}
      </Text>
      <Text size="xs">
        flows (kmol/h): condensate {f(run.condensate)} = reflux {f(run.reflux)} + draw {f(run.draw)}
      </Text>
      <Table withTableBorder fz="xs">
        <Table.Thead><Table.Tr>
          <Table.Th>mole fraction</Table.Th><Table.Th>vapour in</Table.Th><Table.Th>L1 organic</Table.Th>
          <Table.Th>L2 aqueous</Table.Th><Table.Th>reflux</Table.Th><Table.Th>draw</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {run.components.map((c) => (
            <Table.Tr key={c}>
              <Table.Td>{c}</Table.Td><Table.Td>{f(run.vapour[c])}</Table.Td><Table.Td>{f(run.organic[c])}</Table.Td>
              <Table.Td>{f(run.aqueous[c])}</Table.Td><Table.Td>{f(run.returned[c])}</Table.Td><Table.Td>{f(run.drawn[c])}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Stack>
  );
}
