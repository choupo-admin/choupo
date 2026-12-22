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
  RefrigerantCycleCards -- the tables and the chart of the energy comparison of
  the working fluids (C1011 L2/L3), in the chapter `heat-pump-cycle`.  Numbers:
  recorded engine runs (refrigerantCyclesTable.json) and the page arithmetic of
  refrigerantCyclesFacts.ts; no physics here.
\*---------------------------------------------------------------------------*/

import { Box, Table, Text, Title } from "@mantine/core";

import { OriginMark } from "./origin.js";
import { PointChart } from "./recordedCharts.js";
import { g3, g4, g5, bar } from "./heatPumpCycleFacts.js";
import {
  AMMONIA_PAIR, CO2_IDS, CONDENSE_ANSWER, carnotShare, compared, copHeating, cycleRow, heatPerKg, heatPerKmol, lawColumns, reducedHot,
  suctionPerMW, thresholds, valveShare, type CycleRow,
} from "./refrigerantCyclesFacts.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const RECORDED = { mode: "recorded" as const, case: "steady/power/refrigerant02_propane", commit: "the goldens of the cycle cases" };

const label = (r: CycleRow): string => `${r.name} (${r.designation})${r.id === "ammonia-reference" ? ", reference equation" : r.id === "ammonia" ? ", cubic equation" : ""}`;
const yesNo = (v: boolean): string => (v ? "yes" : "no");
const share = (v: number | null): string => (v === null ? "not defined" : g3(v));

function Frame({ id, title, arithmetic, children }: { id: string; title: string; arithmetic: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Title order={5}>{title}</Title>
      <OriginMark of="engine" run={RECORDED} note="one recorded run of the cycle per fluid; each row names its case" />
      <OriginMark of="page" arithmetic={arithmetic} note="the page's arithmetic on engine numbers" />
      {children}
    </Box>
  );
}

function Grid({ id, head, rows }: { id: string; head: readonly string[]; rows: readonly { key: string; cells: React.ReactNode[] }[] }): JSX.Element {
  return (
    <Box style={SCROLL}>
      <Table withTableBorder withColumnBorders fz="xs" data-table={id}>
        <Table.Thead><Table.Tr>{head.map((h) => <Table.Th key={h}>{h}</Table.Th>)}</Table.Tr></Table.Thead>
        <Table.Tbody>
          {rows.map((r) => (
            <Table.Tr key={r.key} data-fluid={r.key}>{r.cells.map((c, i) => <Table.Td key={i}>{c}</Table.Td>)}</Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Box>
  );
}

export function FluidsCard(): JSX.Element {
  const rows = [cycleRow(AMMONIA_PAIR[0]), ...compared()];
  const t = rows[1]!;
  return (
    <Frame id="fluid-cycles" title="Example 11. The same four devices, one fluid after another" arithmetic="the coefficient is heat over shaft work; the share of Carnot divides it by the bound of the two temperatures; the pressures in bar">
      <Text size="xs" c="dimmed">Evaporation at {g5(t.T_cold)} K, heat delivered at {g5(t.T_hot)} K, compressor isentropic efficiency the case's own declared value, {g3(t.massFlow_kgs)} kg/s of each fluid.</Text>
      <Grid id="fluid-cycles" head={["fluid", "equation", "record review", "P low / bar", "P high / bar", "ratio", "COP heating", "share of Carnot"]}
        rows={rows.map((r) => ({ key: r.id, cells: [label(r), r.surface, r.reviewStatus, g4(bar(r.P_low_Pa)), g4(bar(r.P_high_Pa)), g3(r.pressureRatio), g4(copHeating(r)), share(carnotShare(r))] }))} />
    </Frame>
  );
}

export function SizeCard(): JSX.Element {
  return (
    <Frame id="fluid-size" title="Example 12. Heat per cubic metre of suction vapour" arithmetic="heat per kg and per kmol from the duty, the mass flow and the molar mass of the record; the suction volume is one megawatt over the capacity">
      <Grid id="fluid-size" head={["fluid", "molar mass / (kg/kmol)", "heat per kg / (kJ/kg)", "heat per kmol / (MJ/kmol)", "suction vapour / (kg/m3)", "capacity / (kJ/m3)", "suction for 1 MW of heat / (m3/s)"]}
        rows={compared().map((r) => ({ key: r.id, cells: [label(r), g5(r.molarMass), g4(heatPerKg(r)), g4(heatPerKmol(r)), g4(r.rho_suction), g4(r.vhc_kJ_m3), g3(suctionPerMW(r))] }))} />
    </Frame>
  );
}

export function ValveCard(): JSX.Element {
  const rows = compared();
  return (
    <Frame id="fluid-valve" title="Example 13. The valve's toll" arithmetic="the reduced temperature is the rejection temperature over the record's critical temperature; the share is the valve's exergy destroyed over the shaft work">
      <Grid id="fluid-valve" head={["fluid", "critical T / K", "T of rejection / critical T", "vapour after the valve", "exergy destroyed in the valve / kW", "valve's share of the work", "COP heating"]}
        rows={rows.map((r) => ({ key: r.id, cells: [label(r), g5(r.criticalT), g3(reducedHot(r)), g3(r.vf_valve), g4(r.destroyed_kW["expansionValve"]), g3(valveShare(r)), g4(copHeating(r))] }))} />
      <PointChart id="valve-toll" ariaLabel="Valve's share of the work against the reduced rejection temperature, one point per fluid"
        xLabel="rejection temperature / critical temperature" yLabel="valve's share of the work"
        series={[{ id: "share", label: "one fluid each", marker: "circle", points: rows.map((r) => ({ x: reducedHot(r), y: valveShare(r), label: r.designation })) }]} />
    </Frame>
  );
}

export function DischargeCard(): JSX.Element {
  return (
    <Frame id="fluid-discharge" title="Example 14. The compressor's outlet temperature" arithmetic="the yes and no column compares the isentropic outlet with the saturation temperature of the condenser">
      <Grid id="fluid-discharge" head={["fluid", "isentropic outlet / K", "outlet / K", "isentrope ends below the condensing temperature", "desuperheat duty / kW"]}
        rows={compared().map((r) => ({ key: r.id, cells: [label(r), g5(r.T_isentropic), g5(r.T_discharge), yesNo(r.isentropeInDome), g4(r.Q_sensible_hot_kW)] }))} />
      <Text size="xs" c="dimmed">On a row marked yes, the isentropic end state lies inside the two-phase region and the run prices it on the vapour branch: the work of that row carries that reading.</Text>
    </Frame>
  );
}

export function CarbonDioxideCard(): JSX.Element {
  return (
    <Frame id="fluid-co2" title="Example 15. Carbon dioxide, below and above its critical temperature" arithmetic="the coefficient is heat over shaft work; the share of Carnot is formed where the heat leaves at one temperature">
      <Text size="sm" data-engine-sentence="">The engine's answer when the gas cooler of the 80 bar case is asked to condense (exit {CONDENSE_ANSWER.exit}): “{CONDENSE_ANSWER.sentence}”.</Text>
      <Grid id="fluid-co2" head={["run", "evaporation / K", "outlet of the hot side / K", "high pressure / bar", "COP heating", "share of Carnot", "sensible heat of the hot side / kW", "heat delivered / kW", "valve's share", "capacity / (kJ/m3)"]}
        rows={CO2_IDS.map(cycleRow).map((r) => ({ key: r.id, cells: [r.kind === "transcritical" ? "transcritical, gas cooler" : "below the critical temperature, condenser", g5(r.T_cold), g5(r.T_hot), g4(bar(r.P_high_Pa)), g4(copHeating(r)), share(carnotShare(r)), g4(r.Q_sensible_hot_kW), g4(r.Q_hot_kW), g3(valveShare(r)), g4(r.vhc_kJ_m3)] }))} />
    </Frame>
  );
}

export function TradeoffCard(): JSX.Element {
  const t = thresholds();
  const rows = [...compared(), ...CO2_IDS.slice(2, 3).map(cycleRow)];
  return (
    <Frame id="fluid-tradeoff" title="Example 16. Energy beside the law" arithmetic="the global warming potentials are the rows of the dated reading; the two columns of yes and no compare them with the two limits of Annex IV, point 8(b)">
      <Grid id="fluid-tradeoff" head={["fluid", "COP heating", "capacity / (kJ/m3)", "high pressure / bar", "outlet / K", "100-year GWP", "fluorinated", `GWP below ${t.low}`, `GWP below ${t.high}`]}
        rows={rows.map((r) => {
          const c = lawColumns(r);
          return { key: r.id, cells: [r.kind === "transcritical" ? `${label(r)}, transcritical` : label(r), g4(copHeating(r)), g4(r.vhc_kJ_m3), g4(bar(r.P_high_Pa)), g4(r.T_discharge), c.gwp === null ? "the reference substance" : String(c.gwp), yesNo(c.fluorinated), yesNo(c.belowLow), yesNo(c.belowHigh)] };
        })} />
      <Text size="xs" c="dimmed">The table places the two readings side by side; a choice between the rows also weighs flammability, toxicity, heat transfer and cost, which the law steps and the limits of the chapter discuss.</Text>
    </Frame>
  );
}
