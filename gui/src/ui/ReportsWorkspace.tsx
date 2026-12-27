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
  ReportsWorkspace -- the consolidated POST-RUN numbers (not plots): the
  equipment the sizing pass produced, every specification sheet the run wrote,
  the plant UTILITIES bill (which utility, kg/h, MW, EUR/h), the global MASS
  balance (in/out/closure by component), the global ENERGY balance, the
  printable datasheets and the DCF appraisal.  Reads the run result -- the
  engine emits utilityAllocation on every converged pass (direct + outer), the
  balances are the engine's own ledgers, and the sheets are the files under
  `design/` exactly as the engine wrote them.

  THE RAIL (2026-09-14).  Reports was the one workspace with no rail: up to
  eight stacked subjects and no map, on a screen where every other workspace
  gives the reader a list to jump from.  The rail lists the sections and
  scrolls to them.  WHICH sections exist is decided ONCE, in
  `case/reportSections.ts`, from facts this component computes once; the rail
  and the page both iterate that list, so neither can list a section the
  other does not draw.  A section a case did not earn is absent from both --
  the 2026-09-04 rule that Reports never opens on an apology, kept by
  construction rather than by five inline guards.

  THE EQUIPMENT SHEETS.  The specification sheet was built (2026-09-04) to be
  the surface a project is AUDITED from, per unit, and it reached the app only
  as raw file text in the Case tree.  Here it is drawn: the engine's own
  `design/<SECTOR>/<unit>/<item>` tree on the left (ONE tree renderer,
  `FileTree`, shared with the Case tab), and the selected sheet on the right
  through the ONE parser (`case/designSheet.ts`) -- identity, basis, sizing
  with its declared units, the unit's ports, and what the sizer ASSUMED.  A
  file the parser cannot read is shown as text and SAID to be unreadable,
  never silently skipped.
\*---------------------------------------------------------------------------*/

import { breakEvenPriceLine } from "../case/breakEvenLine.js";
import { Fragment, useMemo, useState } from "react";
import { useReducedMotion } from "@mantine/hooks";
import { IconExternalLink } from "@tabler/icons-react";
import {
  Box, Button, Group, ScrollArea, SimpleGrid, Stack, Table, Text, UnstyledButton,
} from "@mantine/core";

import { useStore } from "../state/store.js";
import { dutyFixed } from "../case/resultUnits.js";
import { dutyLabel, flowLabel, flowToDisplay, flowUnitForBasis, formatDuty, formatSig, kToDisplay, kWToDisplay, paToDisplay, pressureLabel, temperatureLabel } from "../state/displayUnits.js";
import { SortTh, useSortable } from "./SortableTable.js";
import { massBalance } from "../case/balances.js";
import { annualUtilitiesLine } from "../case/annualBasis.js";
import { heatExchangerDatasheetHtml } from "./HeatExchangerDatasheet.js";
import { findKernDesign, kernView } from "../case/hxDatasheet.js";
import { columnDatasheetHtml, columnProfileOf } from "./ColumnDatasheet.js";
import {
  PROVENANCE_INK, PROVENANCE_WORD, hasSchematic, pressureExchangerSvg,
} from "../case/equipmentSchematic.js";
import { tornadoFigure, fmtMoney, type TornadoFigure } from "../case/tornado.js";
import { TornadoPlot } from "./plotting/TornadoPlot.js";
import { PlantBooksTables } from "./PlantBooksTables.js";
import { layoutScene, type LayoutScene } from "../case/plantLayout.js";
import { layoutFactsOf, type LayoutFacts } from "../case/layoutFacts.js";
import { PlantLayout3D } from "./plotting/PlantLayout3D.js";
import { GmpBuildingSection, useBuildingOverlay } from "./GmpBuildingSection.js";
import { BatchPlanSection } from "./BatchPlanSection.js";
import { LiquidPropertiesReport } from "./LiquidPropertySources.js";
import { downloadPfdSvgs, openPfdTab, pfdSetOfRun } from "./pfdReport.js";
import { PAGE_SIZES, type PageSizeName } from "../case/pfdSheet.js";
import { machineUtilisation } from "../case/machineUtilisation.js";
import { PlantLayoutLegend, PlantLayoutTables } from "./PlantLayoutTables.js";
import { popOutCaseLayout } from "../state/useLayoutPopOut.js";
import { useStaleResult } from "../state/useStaleResult.js";
import { caseLayoutStash } from "../case/layoutPopOut.js";
import { rackElevationSvg } from "../case/roHallDrawings.js";
import { headersOf, readBank } from "../case/membraneBank.js";
import { allSheets } from "../case/hallSet.js";
import { TrainsAndRacks } from "./TrainsAndRacks.js";
import { hasBankSheet } from "../case/withBanks.js";
import { ExportLayoutButton } from "./ExportLayoutButton.js";
import { equipmentListHtml } from "../case/equipmentListSheet.js";
import { fetchEngineVersion, engineVersionLabel } from "../case/engineVersion.js";
import {
  parseDesignSheet, sheetNumber, unitDesignSheets, type DesignPort, type DesignSheet,
} from "../case/designSheet.js";
import {
  designSheetTree, reportSections, sectionDomId,
  type ReportFacts, type ReportSectionId,
} from "../case/reportSections.js";
import { ANCHOR_ROWS } from "virtual:anchor-rows";
import { measuredComparison } from "../case/measuredComparison.js";
import { MeasuredComparison } from "./MeasuredComparison.js";
import { FileTree, type LookOf, type OrderOf } from "./FileTree.js";
import { sortedChildren } from "./caseTree.js";
import { useMeasuredBoxWidth } from "./methods/methodsChrome.js";
import {
  REPORTS_NAV_PANEL, PanelCollapseButton, PanelReopenStrip, PanelResizeHandle,
  panelBoxProps, usePanel, usePanelShortcut,
} from "./panelContract.js";
import type { UnitSpec } from "../case/types.js";
import type { EquipmentItem, EquipmentListRow, RunResult } from "../adapters/SolverAdapter.js";
import { collapseBanks } from "../case/equipmentBanks.js";
import { secondLawSurface, stabilityCertificateRows, type SecondLawSurface } from "../case/secondLawSurface.js";

export function ReportsWorkspace() {
  const runResult = useStore((s) => s.runResult);

  if (!runResult || runResult.status !== "done" || runResult.streams.length === 0) {
    return (
      <Box p="xl">
        <Text c="dimmed"><strong>Run the flowsheet</strong> — the reports (utilities, global balances)
          are built from the converged result.</Text>
      </Box>
    );
  }
  //  The hooks live in the body, below the early return: a rail that exists
  //  only once there is a result is a hook that must not be called before it.
  return <ReportsBody runResult={runResult} />;
}

function ReportsBody({ runResult }: { runResult: RunResult }) {
  // Equipment datasheets: every heatExchanger unit whose run produced a U
  // (geometry/design mode) gets a one-click datasheet, same as the unit panel
  // -- and so does ANY unit whose sizing sheet carries a Kern design (a
  // `phaseChanger` cooler publishes no U; DEV.md 4c C51).
  const flowUnits = useStore.getState().caseFiles.flowsheet?.["units"] as UnitSpec[] | undefined;
  const hxUnits = (flowUnits ?? []).filter(
    (u) => !!u && ((u.type === "heatExchanger" && runResult.kpis?.[u.name]?.["U"] !== undefined)
      || findKernDesign(runResult.designFiles, u.name) !== null));
  //  THE COLUMNS THE RUN ACTUALLY SIZED.  A column with no `sizing {}` block in
  //  its postDict has no specification sheet and therefore nothing to draw, so
  //  it gets no row -- the same rule the exchanger list follows, and the reason
  //  this workspace does not open on an apology.
  //  Parsed ONCE per unit: the row below wants the item count and the filter
  //  wants to know there is one, and asking twice reparses every sheet under
  //  `design/` a second time on every render.
  const columnUnits = (flowUnits ?? [])
    .filter((u) => u?.type === "distillationColumn")
    .map((u) => ({ u, n: unitDesignSheets(runResult.designFiles, u.name).sheets.length }))
    .filter((c) => c.n > 0);
  const tree = useMemo(() => designSheetTree(runResult.designFiles), [runResult.designFiles]);
  const hasBanks = useMemo(() => hasBankSheet(runResult.designFiles), [runResult.designFiles]);
  const machines = useMemo(
    () => machineUtilisation(runResult.equipment, runResult.advisories),
    [runResult.equipment, runResult.advisories]);
  const econ = runResult.economics;
  //  The tornado, built ONCE from the engine's sensitivity rows; null when
  //  the case declared no sensitivity -- and then there is no section.
  const tornado = useMemo(() => tornadoFigure(econ), [econ]);
  //  The plot plan, mapped ONCE from the engine's layout block; null when
  //  the case declared no layout -- and then there is no section.
  const layout = runResult.layout;
  const scene = useMemo(() => layoutScene(layout), [layout]);
  //  What the result published beside the layout (DEV.md 4c C229): the tour,
  //  the click cards and the colour by composition read it.
  const layoutFacts = useMemo(() => layoutFactsOf(runResult), [runResult]);

  //  THE FACTS, ONCE.  Everything below that decides whether a section exists
  //  reads `sections`; nothing gates inline.
  const secondLaw = useMemo(() => secondLawSurface(runResult.csvFiles), [runResult.csvFiles]);
  const caseFiles = useStore((s) => s.caseFiles);
  const caseName = useStore((s) => s.tutorialName);
  //  C718: predicted against measured, from the rows the run and the case publish
  const measured = useMemo(() => measuredComparison(runResult,
    { propsDict: caseFiles.propsDict, flowsheet: caseFiles.flowsheet, anchors: ANCHOR_ROWS[caseName] }),
    [runResult, caseFiles, caseName]);
  const facts: ReportFacts = {
    comparison: measured !== null,
    equipment: (runResult.equipment?.length ?? 0) > 0,
    sheets: tree.files.length > 0,
    columns: columnUnits.length > 0,
    exchangers: hxUnits.length > 0,
    economics: !!econ,
    sensitivity: tornado !== null,
    layout: scene !== null,
    trains: hasBanks,
    batchPlan: !!runResult.batchPlan,
    pfd: runResult.streams.length > 0,
    propertySources: (runResult.propertySources?.used.length ?? 0) > 0,
    //  Every steady run writes the ledger; the energy ledger is the marker of
    //  a steady run, so a run that lost the second-law files says so below.
    secondLaw: secondLaw.present || !!runResult.globalEnergyBoundary,
  };
  const sections = reportSections(facts);

  const railHost = useMeasuredBoxWidth<HTMLDivElement>();
  const rail = usePanel(REPORTS_NAV_PANEL, { availablePx: railHost.width });
  usePanelShortcut(rail);
  const reduceMotion = useReducedMotion();
  const railBox = panelBoxProps(rail, !!reduceMotion);

  const jumpTo = (id: ReportSectionId) =>
    document.getElementById(sectionDomId(id))
      ?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });

  //  ONE BODY PER SECTION ID.  The list decides which are drawn and in what
  //  order; this map only knows how to draw each.  A body that reaches here
  //  for a fact that is false cannot happen: the list did not include it.
  const body: Record<ReportSectionId, () => React.ReactNode> = {
    equipment:  () => <EquipmentDesign items={runResult.equipment ?? []}
                         list={runResult.equipmentList?.rows} caseName={caseName} />,
    sheets:     () => <EquipmentSheets designFiles={runResult.designFiles} tree={tree} />,
    utilities:  () => <UtilitiesBody rows={runResult.utilityAllocation ?? []}
                                     economics={runResult.economics} />,
    mass:       () => <MassBody runResult={runResult} />,
    energy:     () => <EnergyBody gb={runResult.globalEnergyBoundary} />,
    secondLaw:  () => <><SecondLawBody surface={secondLaw} /><StabilityCertificateBlock kpis={runResult.kpis} /></>,
    comparison: () => (measured ? <MeasuredComparison comparison={measured} caseName={caseName}
                         edited={useStore.getState().hasEdits()} /> : null),
    liquidProperties: () => (runResult.propertySources
      ? <LiquidPropertiesReport report={runResult.propertySources} /> : null),
    pfd:        () => <PfdBody runResult={runResult} />,
    columns:    () => <ColumnsBody runResult={runResult} columns={columnUnits} />,
    exchangers: () => <ExchangersBody runResult={runResult} units={hxUnits} />,
    economics:  () => (econ ? <EconomicsBody econ={econ} /> : null),
    sensitivity: () => (tornado ? <SensitivityBody fig={tornado} /> : null),
    trains:     () => <TrainsAndRacks runResult={runResult} />,
    layout:     () => (scene && layout ? <LayoutBody layout={layout} scene={scene}
                                                    building={runResult.building} facts={layoutFacts} /> : null),
    batchPlan:  () => (runResult.batchPlan
      ? <BatchPlanSection plan={runResult.batchPlan} caseName={caseName} machines={machines} /> : null),
  };

  return (
    <Box ref={railHost.ref} style={{ display: "flex", flex: 1, minHeight: 0, height: "100%" }}>
      {rail.collapsed && <PanelReopenStrip panel={rail} scent="REPORTS" />}
      <Box
        data-panel={railBox["data-panel"]}
        style={{
          ...railBox.style,
          borderRight: rail.collapsed
            ? "none"
            : "1px solid light-dark(var(--mantine-color-gray-3), var(--mantine-color-dark-5))",
          background: "light-dark(var(--mantine-color-gray-0), var(--mantine-color-dark-7))",
          display: "flex", flexDirection: "column",
        }}
      >
        <Group justify="space-between" align="center" wrap="nowrap" gap={4}
          px="xs" py={4} style={{ flex: "0 0 auto" }}>
          <Text size="xs" c="dimmed" tt="uppercase"
            style={{ letterSpacing: 0.5, fontWeight: 600 }}>
            Reports
          </Text>
          <PanelCollapseButton panel={rail} />
        </Group>
        <ScrollArea type="auto" style={{ flex: 1, minHeight: 0 }}>
          <Stack gap={0} pb="xs">
            {sections.map((s) => (
              <UnstyledButton
                key={s.id}
                onClick={() => jumpTo(s.id)}
                px="xs" py={6}
                style={{ display: "block", width: "100%" }}
              >
                <Text size="sm" fw={500} c="accent">{s.title}</Text>
                <Text size="xs" c="dimmed" lineClamp={2}>{s.subtitle}</Text>
              </UnstyledButton>
            ))}
          </Stack>
        </ScrollArea>
      </Box>
      <PanelResizeHandle panel={rail} />

      <Box style={{ flex: 1, minWidth: 0, minHeight: 0, height: "100%" }}>
        <ScrollArea h="100%" type="auto">
          <Stack gap="lg" p="md">
            {sections.map((s) => (
              <Box key={s.id} id={sectionDomId(s.id)}>
                <Section title={s.title} subtitle={s.subtitle}>
                  {body[s.id]()}
                </Section>
              </Box>
            ))}
          </Stack>
        </ScrollArea>
      </Box>
    </Box>
  );
}

/*  ---- Utilities ------------------------------------------------------- */
//  The sentence under the table is the engine's annual basis, worded by
//  case/annualBasis.ts (C264: it was `x 8000 h` of the GUI's own).
export function UtilitiesBody({ rows, economics }: {
  rows: NonNullable<RunResult["utilityAllocation"]>;
  economics: RunResult["economics"];
}) {
  const duty = useStore((st) => st.displayPrefs.duty);
  // Aggregate the per-duty rows by utility name.
  const byUtil = new Map<string, { tier: string; kW: number; kgh: number; MW: number; eurh: number }>();
  for (const r of rows) {
    const g = byUtil.get(r.utility) ?? { tier: r.tier, kW: 0, kgh: 0, MW: 0, eurh: 0 };
    g.kW += Math.abs(r.duty_kW); g.kgh += (r.kg_s ?? 0) * 3600; g.MW += r.MW ?? 0; g.eurh += r.eur_h ?? 0;
    byUtil.set(r.utility, g);
  }
  const utils = [...byUtil.entries()].sort((a, b) => b[1].eurh - a[1].eurh);
  const totalEurh = utils.reduce((a, [, g]) => a + g.eurh, 0);
  const us = useSortable(utils.map(([name, g]) => ({ name, ...g })), {
    utility: (r) => r.name, tier: (r) => r.tier, kW: (r) => r.kW,
    kgh: (r) => r.kgh, MW: (r) => r.MW, eurh: (r) => r.eurh,
  });

  if (rows.length === 0) return <Text size="sm" c="dimmed">No heat duties allocated.</Text>;
  return (
    <>
      <Table striped withTableBorder fz="sm" ff="monospace">
        <Table.Thead><Table.Tr>
          <SortTh s={us} k="utility">utility</SortTh><SortTh s={us} k="tier">tier</SortTh>
          <SortTh s={us} k="kW">duty ({dutyLabel(duty)})</SortTh><SortTh s={us} k="kgh">kg/h</SortTh>
          <SortTh s={us} k="MW">MW</SortTh><SortTh s={us} k="eurh">€/h</SortTh>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {us.rows.map(({ name, ...g }) => (
            <Table.Tr key={name}>
              <Table.Td>{name}</Table.Td>
              <Table.Td c={g.tier === "heating" ? "orange" : g.tier === "power" ? "violet" : "cyan"}>{g.tier}</Table.Td>
              <Table.Td ta="right">{formatDuty(g.kW, duty)}</Table.Td>
              <Table.Td ta="right">{g.kgh > 0 ? formatSig(g.kgh) : "—"}</Table.Td>
              <Table.Td ta="right">{formatSig(g.MW)}</Table.Td>
              <Table.Td ta="right">{formatSig(g.eurh)}</Table.Td>
            </Table.Tr>
          ))}
          <Table.Tr>
            <Table.Td colSpan={5} ta="right"><strong>Total</strong></Table.Td>
            <Table.Td ta="right"><strong>{formatSig(totalEurh)} €/h</strong></Table.Td>
          </Table.Tr>
        </Table.Tbody>
      </Table>
      <Text size="xs" c="dimmed" mt={4} data-annual-utilities>
        {annualUtilitiesLine(economics)}  Per-duty breakdown is on the canvas duty stubs.
      </Text>
    </>
  );
}

/*  ---- Global mass balance --------------------------------------------- */
function MassBody({ runResult }: { runResult: RunResult }) {
  const mb = massBalance(runResult.streams, runResult.componentMolarMass);
  const kgh = (kgs: number) => (kgs * 3600);
  const ms = useSortable(mb.visibleComponents.map((c) => {
    const i = kgh(mb.inPerComp[c] ?? 0), o = kgh(mb.outPerComp[c] ?? 0);
    return { c, i, o, d: i - o };
  }), { component: (r) => r.c, i: (r) => r.i, o: (r) => r.o, d: (r) => r.d });
  return (
    <>
      <Table striped withTableBorder fz="sm" ff="monospace">
        <Table.Thead><Table.Tr>
          <SortTh s={ms} k="component">component</SortTh><SortTh s={ms} k="i">in (kg/h)</SortTh>
          <SortTh s={ms} k="o">out (kg/h)</SortTh><SortTh s={ms} k="d">Δ</SortTh>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {ms.rows.map(({ c, i, o }) => {
            return (
              <Table.Tr key={c}>
                <Table.Td>{c}</Table.Td><Table.Td ta="right">{formatSig(i)}</Table.Td>
                <Table.Td ta="right">{formatSig(o)}</Table.Td>
                <Table.Td ta="right" c={Math.abs(i - o) > 0.01 * Math.max(i, 1) ? "yellow.5" : "dimmed"}>{formatSig(i - o)}</Table.Td>
              </Table.Tr>
            );
          })}
          <Table.Tr>
            <Table.Td><strong>Total</strong></Table.Td>
            <Table.Td ta="right"><strong>{formatSig(kgh(mb.inSum))}</strong></Table.Td>
            <Table.Td ta="right"><strong>{formatSig(kgh(mb.outSum))}</strong></Table.Td>
            <Table.Td ta="right"><Text span fw={700} c={mb.closureErr > 1e-3 ? "yellow.5" : "teal.4"}>{(mb.closureErr * 100).toFixed(2)}%</Text></Table.Td>
          </Table.Tr>
        </Table.Tbody>
      </Table>
      <Text size="xs" c="dimmed" mt={4}>
        Imbalance |in−out|/in = {(mb.closureErr * 100).toFixed(3)}% — a converged steady state stays ≪0.1%.
      </Text>
      {/*  The table is the PROCESS scope when the case declares a utility
           circuit.  The TOTAL scope is stated beside it rather than
           replaced: the separation is presentation, never validation
           scope, and a reader must be able to see both. */}
      {mb.utilityCircuits.length > 0 && (
        <Text size="xs" c="dimmed" mt={2}>
          Process scope: declared utility circuit{mb.utilityCircuits.length > 1 ? "s" : ""}{" "}
          {mb.utilityCircuits.join(", ")} set aside ({kgh(mb.utilitySum).toFixed(1)} kg/h).
          Over every boundary stream the balance reads {kgh(mb.totalInSum).toFixed(1)} in /
          {" "}{kgh(mb.totalOutSum).toFixed(1)} out, closing to{" "}
          {(mb.totalClosureErr * 100).toFixed(3)}%.
        </Text>
      )}
    </>
  );
}

/*  ---- Global energy balance ------------------------------------------- */
export function EnergyBody({ gb }: { gb: RunResult["globalEnergyBoundary"] }) {
  const duty = useStore((st) => st.displayPrefs.duty);
  const Q = (v: number, d: number) => dutyFixed(v, d, { duty, temperature: "K" });
  const Ql = dutyLabel(duty);
  // The first law is the ENGINE's: its energyBalance report decides which
  // duties are boundary heat, which are internal and which are already a
  // feed, and stamps the ledger on the result.  The GUI draws it.  (It used
  // to sum utility-allocated duties itself and missed every cooling duty no
  // utility served -- 372.5 kW against the engine's 34.4 kW on the flagship.)
  if (!gb) {
    return (
      <Text size="sm" c="dimmed" ff="monospace">
        The energyBalance report did not run for this case (or refused) — see
        the run log. The GUI computes no balance of its own.
      </Text>
    );
  }
  if (gb.n_gap > 0) {
    // No-silent-crutch: a boundary stream carries a component with no
    // enthalpy datum, so the elements-datum balance cannot close.  The
    // engine skipped it and said so; we present no number in its place.
    return (
      <Text size="sm" c="red.5" ff="monospace">
        REFUSED — the energy balance cannot close: {gb.n_gap} boundary
        stream(s) have no enthalpy datum (named in the run log). Add a
        standardThermochemistry{" "}block to the component .dat, or configure
        it as an electrolyte. The mass balance is unaffected.
      </Text>
    );
  }
  if (gb.noBoundary) {
    return (
      <Text size="sm" c="dimmed" ff="monospace">
        Closed loop — nothing crosses the plant boundary, so the first law
        over it is vacuous; the per-unit balances carry the verification.
      </Text>
    );
  }
  return (
    <>
      <Table withTableBorder fz="sm" ff="monospace" w="auto">
        <Table.Tbody>
          <Table.Tr><Table.Td>Stream enthalpy IN (Σ H feeds)</Table.Td><Table.Td ta="right">{Q(gb.H_feeds_kW, 1)} {Ql}</Table.Td></Table.Tr>
          {Math.abs(gb.Q_boundary_kW) > 0.05 && <Table.Tr><Table.Td>Boundary heat + work into process</Table.Td><Table.Td ta="right">{Q(gb.Q_boundary_kW, 1)} {Ql}</Table.Td></Table.Tr>}
          {/*  THE SAME NUMBER, TOLD APART (2026-09-12).  The row above is
              their SUM, which is what the ledger used to carry -- and on a
              plant like rankine02 that sum is 2e-10 kW while the two terms
              are +8.84 and -8.84 kW, so the total alone says "nothing
              crosses the boundary" about a plant that takes heat in and
              puts work out.  Drawn ONLY when the engine published the
              split: an older result carries neither field and this panel
              adds no arithmetic of its own.  Indented under the sum so a
              reader sees a decomposition, never two more independent
              terms to add.  */}
          {gb.Q_heat_kW !== undefined && gb.W_shaft_kW !== undefined
           && Math.abs(gb.W_shaft_kW) > 0.05 && (
            <>
              <Table.Tr><Table.Td pl="lg" c="dimmed">— of which heat, Q</Table.Td><Table.Td ta="right" c="dimmed">{Q(gb.Q_heat_kW, 1)} {Ql}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td pl="lg" c="dimmed">— of which shaft work (+ = into the fluid, so −W)</Table.Td><Table.Td ta="right" c="dimmed">{Q(gb.W_shaft_kW, 1)} {Ql}</Table.Td></Table.Tr>
            </>
          )}
          <Table.Tr><Table.Td>Stream enthalpy OUT (Σ H products)</Table.Td><Table.Td ta="right">{Q(gb.H_products_kW, 1)} {Ql}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td><strong>First-law residual</strong></Table.Td><Table.Td ta="right"><strong>{Q(gb.residual_kW, 3)} {Ql}</strong></Table.Td></Table.Tr>
        </Table.Tbody>
      </Table>
      <Text size="xs" c={gb.residual_pct === null || gb.residual_pct_available === false
                           ? "yellow.5"
                           : Math.abs(gb.residual_pct) <= 0.1 ? "teal.4" : "yellow.5"} mt={4}>
        {/*  THE ENGINE PUBLISHES THE BASIS AND THIS DRAWS IT.  This line
            used to spell the formula out itself, and on 2026-09-08 the
            basis moved (from the stream enthalpy scale, which cooling
            water dominates, to the energy the plant exchanges) and the
            prose here would have gone quietly false.  A restatement of
            a rule goes false the day the rule moves.  */}
        {gb.residual_pct === null || gb.residual_pct_available === false ? (
          <>
            {/*  NO SCALE, SO NO RATIO.  Drawing one would mean picking a
                denominator here, which is the second home the engine
                owns this number to prevent.  */}
            Imbalance |H in + Q + W − H out| = {Q(Math.abs(gb.residual_kW), 3)} {Ql}.
            This plant declares no duty and carries no boundary heat, so the
            engine reports NO exchanged-energy scale and the percentage is
            unavailable — the {Ql} above is the whole of what is known.
          </>
        ) : (
          <>
            Imbalance |H in + Q + W − H out| = {Math.abs(gb.residual_pct).toFixed(4)}% of{" "}
            {gb.residual_basis ?? "a basis this run did not publish"}
            {gb.residual_denom_kW !== undefined && gb.residual_denom_kW !== null
              ? ` (${Q(gb.residual_denom_kW, 1)} ${Ql})`
              : ""}
          </>
        )} — the engine's
        globalEnergyBoundary ledger ({gb.n_feeds} feed(s), {gb.n_products} product(s)).
      </Text>
      <Text size="xs" c="dimmed" mt={2}>
        All enthalpies are on the {gb.datum ?? "elements"} datum (ΔHf° of formation at 25 °C inside each
        stream's h), so the heat of reaction lives INSIDE the stream enthalpies and no reaction term appears
        in this equation; the absolute values are large and negative for that reason — only differences are
        physical. Q + W is what actually crosses the plant boundary (a duty served by a boundary steam stream
        is already inside Σ H feeds; an internal exchange is not boundary heat).
      </Text>
    </>
  );
}

/*  ---- Second law and exergy ------------------------------------------- */
const sig = (v: number, d = 4): string =>
  !Number.isFinite(v) ? "—" : Math.abs(v) >= 1e5 || (v !== 0 && Math.abs(v) < 1e-3)
    ? v.toExponential(d - 1) : Number(v.toPrecision(d)).toString();

export function SecondLawBody({ surface }: { surface: SecondLawSurface }) {
  const duty = useStore((s) => s.displayPrefs.duty);   // C640: exergy follows the Duty preference
  // The ledger is the ENGINE's (src/reporting/SecondLawLedger.H); the GUI
  // draws its rows and computes nothing.
  if (surface.rows.length === 0) {
    return (
      <Text size="sm" c="dimmed" ff="monospace">
        {surface.absentReason ?? "The run wrote no second-law ledger (see the run log)."}{" "}
        The GUI computes no entropy balance of its own.
      </Text>
    );
  }
  const verdictColour = surface.violates > 0 ? "red.5" : surface.notJudged > 0 ? "yellow.5" : "teal.4";
  return (
    <>
      <Table withTableBorder fz="sm" ff="monospace" w="auto">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Unit</Table.Th><Table.Th>Type</Table.Th>
            <Table.Th ta="right" title="Entropy has no display preference: always W/K">S_gen [W/K]</Table.Th>
            <Table.Th ta="right">Tolerance [W/K]</Table.Th>
            <Table.Th ta="right">Ex destroyed [{dutyLabel(duty)}]</Table.Th>
            <Table.Th>Outcome</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {surface.rows.map((r) => {
            const colour = r.outcome === "VIOLATES" ? "red.5"
              : r.outcome === "NOT_JUDGED" ? "yellow.5" : undefined;
            return (
              <Table.Tr key={r.unit} fw={r.kind === "plant" ? 700 : undefined}>
                <Table.Td>{r.unit}</Table.Td>
                <Table.Td c="dimmed">{r.type}</Table.Td>
                <Table.Td ta="right" c={colour}>{sig(r.sGenWperK)}</Table.Td>
                <Table.Td ta="right" c="dimmed">{sig(r.toleranceWperK, 3)}</Table.Td>
                <Table.Td ta="right">{r.exDestroyedKW === null ? "—" : sig(kWToDisplay(r.exDestroyedKW, duty))}</Table.Td>
                <Table.Td c={colour}>
                  {r.outcome === "NOT_JUDGED" ? "NOT JUDGED" : r.outcome}
                  {r.outcome !== "HOLDS" && r.reason !== "" ? ` — ${r.reason}` : ""}
                </Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </Table>
      <Text size="xs" c={verdictColour} mt={4}>
        {surface.holds} HOLDS / {surface.violates} VIOLATES / {surface.notJudged} NOT JUDGED
        {surface.runReason !== "" ? ` — ${surface.runReason}` : ""} — the engine's second-law ledger.
      </Text>
      <Text size="xs" c="dimmed" mt={2}>
        S_gen = Σ(F s)out − Σ(F s)in − Σ Q/T, each heat taken at the stream temperature that favors the
        unit, so S_gen is a LOWER BOUND on the entropy generated and a negative S_gen (beyond the
        tolerance) is a definite violation of the second law. Exergy destroyed = T0 · S_gen
        {surface.T0_K !== null ? ` (T0 = ${sig(surface.T0_K, 5)} K, the engine's reference state)` : ""};
        stream exergy is H − T0 S on the elements datum, so only differences across a unit are meaningful.
      </Text>
    </>
  );
}

/*  Phase stability certificate (C550 S2c): only when a column published it. */
export function StabilityCertificateBlock({ kpis }: { kpis: RunResult["kpis"] }) {
  const rows = stabilityCertificateRows(kpis);
  if (rows.length === 0) return null;
  return (
    <>
      <Text size="sm" fw={600} mt="md">Phase stability certificate</Text>
      <Table withTableBorder fz="sm" ff="monospace" w="auto" mt={4}>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Column</Table.Th><Table.Th ta="right">Proven</Table.Th>
            <Table.Th ta="right">Certified unstable</Table.Th>
            <Table.Th ta="right">Undecided</Table.Th>
            <Table.Th ta="right">Not certifiable</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map((r) => (
            <Table.Tr key={r.unit}>
              <Table.Td>{r.unit}</Table.Td>
              <Table.Td ta="right">{r.proven}</Table.Td>
              <Table.Td ta="right" c={r.certUnstable > 0 ? "red.5" : undefined}>{r.certUnstable}</Table.Td>
              <Table.Td ta="right" c={r.undecided > 0 ? "yellow.5" : undefined}>{r.undecided}</Table.Td>
              <Table.Td ta="right" c={r.notCertifiable > 0 ? "yellow.5" : undefined}>{r.notCertifiable}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      <Text size="xs" c="dimmed" mt={2}>
        Counts are stages. Proven means proven for the model and parameters as stored, at each stage's
        own (T, P); it says nothing about the real mixture. Information only: the column's answer is
        unchanged (opt-in, certifyLiquids yes).
      </Text>
    </>
  );
}

/*  ---- PFD sheets (S2) --------------------------------------------------- */
function PfdBody({ runResult }: { runResult: RunResult }) {
  const [size, setSize] = useState<PageSizeName | "auto">("auto");
  //  Built from the run on demand; nothing is computed that the engine did
  //  not publish (case/pfdSheet.ts).
  const set = useMemo(() => {
    try { return pfdSetOfRun(runResult, size === "auto" ? undefined : size); }
    catch { return null; }
  }, [runResult, size]);
  if (!set) return <Text size="sm" c="dimmed">No flowsheet to draw.</Text>;
  return (
    <Stack gap={6}>
      {set.sheets.map((s) => (
        <Text key={s.n} size="sm" ff="monospace">
          sheet {s.n} of {s.N} — {s.size} — {s.kind === "figure" ? s.caption : `${s.caption}, stream table continued`}
          {" "}({s.to - s.from} of {s.table.columns.length} stream column{s.table.columns.length === 1 ? "" : "s"})
        </Text>
      ))}
      <Group gap={8}>
        <Text size="xs" c="dimmed">Page size</Text>
        {(["auto", ...PAGE_SIZES] as const).map((z) => (
          <Button key={z} size="compact-xs" variant={size === z ? "filled" : "default"}
            onClick={() => setSize(z)}>{z === "auto" ? "Auto" : z}</Button>
        ))}
        <Button size="compact-xs" variant="light" onClick={() => openPfdTab(set)}>
          Open PFD (print / save as PDF)
        </Button>
        <Button size="compact-xs" variant="default" onClick={() => downloadPfdSvgs(set)}>
          SVG per sheet
        </Button>
      </Group>
      <Text size="xs" c="dimmed">
        Each sheet is a real ISO page (A3, A2 or A1 landscape) chosen so the stream table keeps its
        text at 2.5 mm printed; a larger table continues on the next sheet. In the browser's print
        dialog choose “Save as PDF”.
      </Text>
    </Stack>
  );
}

/*  ---- Printable datasheets -------------------------------------------- */
const openInTab = (html: string) => {
  const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  const a = document.createElement("a");
  a.href = url; a.target = "_blank"; a.rel = "noopener";
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
};

function ColumnsBody({ runResult, columns }: {
  runResult: RunResult; columns: { u: UnitSpec; n: number }[];
}) {
  const prefs = useStore((s) => s.displayPrefs);
  const openColumnSheet = (u: UnitSpec) =>
    openInTab(columnDatasheetHtml(u, runResult.kpis?.[u.name], runResult.designFiles, prefs,
      columnProfileOf(runResult.profiles, u.name)));
  return (
    <Stack gap={6}>
      {columns.map(({ u, n }) => {
        const k = runResult.kpis?.[u.name] ?? {};
        return (
          <Group key={u.name} justify="space-between" wrap="nowrap"
            style={{ borderBottom: "1px solid #2a2a2a", paddingBottom: 4 }}>
            <Text size="sm" ff="monospace">
              {u.name} — {Math.round(k["nTrays"] ?? 0)} trays, ⌀{k["diameter"]?.toFixed(3)} m
              {k["floodApproach_max"] !== undefined
                ? `, worst tray ${(k["floodApproach_max"] * 100).toFixed(1)} % of flood` : ""}
              {` · ${n} item${n === 1 ? "" : "s"}`}
            </Text>
            <Button size="compact-xs" variant="light" onClick={() => openColumnSheet(u)}>
              Open datasheet
            </Button>
          </Group>
        );
      })}
    </Stack>
  );
}

function ExchangersBody({ runResult, units }: { runResult: RunResult; units: UnitSpec[] }) {
  const prefs = useStore((s) => s.displayPrefs);
  const openHxSheet = (u: UnitSpec) => {
    //  The engine's own specification sheet rides `designFiles`; the datasheet
    //  READS it rather than rebuilding the design numbers from the KPIs.
    const html = heatExchangerDatasheetHtml(u, runResult.kpis?.[u.name],
      runResult.streams, runResult.designFiles, prefs);
    if (!html) return;
    openInTab(html);
  };
  return (
    <Stack gap={6}>
      {units.map((u) => {
        const k = runResult.kpis?.[u.name] ?? {};
        //  A Kern design is summarised from its SHEET, in the units the
        //  sheet declared; the rating line below stays for every other unit.
        const kern = findKernDesign(runResult.designFiles, u.name);
        if (kern) {
          const v = kernView(kern);
          const c = (key: string, unit: string, d: number) => v.q(key, unit, d)?.text ?? "—";
          const line = `${u.name} — Kern design: `
            + `${v.shells > 1 ? `${v.shells} shells × ` : ""}${v.nTubes} tubes, `
            + `${v.passes} pass${v.passes === 1 ? "" : "es"}, shell ID ${c("shellID", "mm", 0)}, `
            + `U ${c("U", "W/m2/K", 0)}, A ${c("A", "m2", 1)}`;
          return (
            <Group key={u.name} justify="space-between" wrap="nowrap"
              style={{ borderBottom: "1px solid #2a2a2a", paddingBottom: 4 }}>
              <Text size="sm" ff="monospace">{line}</Text>
              <Button size="compact-xs" variant="light" onClick={() => openHxSheet(u)}>
                Open datasheet
              </Button>
            </Group>
          );
        }
        return (
          <Group key={u.name} justify="space-between" wrap="nowrap"
            style={{ borderBottom: "1px solid #2a2a2a", paddingBottom: 4 }}>
            <Text size="sm" ff="monospace">
              {u.name} — U {k["U"]?.toFixed(0)} W/(m²·K), area {k["area"]?.toFixed(1)} m²
              {k["dP_shell_kPa"] !== undefined
                ? `, ΔP ${k["dP_tube_kPa"]?.toFixed(1)}/${k["dP_shell_kPa"]?.toFixed(1)} kPa` : ""}
            </Text>
            <Button size="compact-xs" variant="light" onClick={() => openHxSheet(u)}>
              Open datasheet
            </Button>
          </Group>
        );
      })}
    </Stack>
  );
}

/*  ---- Economic appraisal ---------------------------------------------- */
function EconomicsBody({ econ }: { econ: NonNullable<RunResult["economics"]> }) {
  // Compact money formatting in the report currency (k / M suffix); plain
  // integers for the per-year DCF cells to keep the table dense.
  const money = (v: number) => {
    const a = Math.abs(v);
    if (a >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
    if (a >= 1e3) return `${(v / 1e3).toFixed(0)}k`;
    return v.toFixed(0);
  };
  // The first operating year whose cumulative DCF turns non-negative -- the
  // discounted payback year (highlighted in the table).
  const paybackYear = econ.cashFlow.find((r) => r.year > 0 && r.cumulativeDCF >= 0)?.year;
  //  The start-up years (C63): two more columns, drawn only when the engine
  //  published them -- i.e. when the case declared a timeline.
  const timeline = econ.cashFlow.some((r) => r.startupCost !== undefined);
  //  The land (C82): a metric, a column and a sentence, drawn only when the
  //  engine published it -- i.e. when the case declared a land price.
  const land = econ.land;
  return (
    <>
      <Text size="xs" c="dimmed" mb={6}>
        Discounted cash flow over {econ.projectLife} yr — {econ.currency}.
      </Text>
      <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="xs" mb="sm">
        <Metric label="FCI" value={`${money(econ.FCI)} ${econ.currency}`} />
        <Metric label="TCI" value={`${money(econ.TCI)} ${econ.currency}`} />
        {land && <Metric label="Land (not in TCI)" value={`${money(land.cost)} ${econ.currency}`} />}
        <Metric label="COM (no depr.)" value={`${money(econ.COM_d)} ${econ.currency}/yr`} />
        <Metric label="Revenue" value={`${money(econ.revenue)} ${econ.currency}/yr`} />
        <Metric label="NPV"
          value={`${money(econ.NPV)} ${econ.currency}`}
          color={econ.NPV >= 0 ? "teal.4" : "red.5"} />
        <Metric label="IRR"
          value={econ.IRR === null ? "—" : `${(econ.IRR * 100).toFixed(1)}%`}
          color={econ.IRR === null ? "dimmed"
            : econ.IRR >= econ.discountRate ? "teal.4" : "yellow.5"} />
        <Metric label="Disc. payback"
          value={econ.discountedPayback === null ? "never"
            : `${econ.discountedPayback.toFixed(1)} yr`} />
        <Metric label="Simple payback"
          value={econ.simplePayback === null ? "never"
            : `${econ.simplePayback.toFixed(1)} yr`} />
      </SimpleGrid>
      <Text size="xs" c="dimmed" mb={6}>
        AACE Class-{econ.estimateClass} estimate — accuracy band {econ.accLo.toFixed(0)}% / +{econ.accHi.toFixed(0)}%.
        Discount rate {(econ.discountRate * 100).toFixed(1)}%, tax {(econ.taxRate * 100).toFixed(0)}%.
        {econ.irrAmbiguous ? "  IRR has multiple sign changes — interpret with care." : ""}
      </Text>
      {econ.breakEvenPrices?.map((b) => (
        <Text key={b.stream} size="xs" mb={4} data-testid={`breakEvenPrice-${b.stream}`}>
          {breakEvenPriceLine(econ.currency, b)}
        </Text>
      ))}
      {econ.priceOrigins && econ.priceOrigins.length > 0 && (
        <div data-testid="priceOrigins" style={{ marginBottom: 8 }}>
          <Text size="xs" fw={600} mb={2}>Prices and where they came from</Text>
          <Text size="xs" c="dimmed" mb={4}>
            published = a price a source publishes; quote = a quotation the case declares;
            assumption = a figure the case states; undeclared = the case names no kind.
          </Text>
          <ScrollArea type="auto">
            <Table withTableBorder fz="xs" miw={760}>
              <Table.Thead><Table.Tr>
                <Table.Th>Price</Table.Th>
                <Table.Th ta="right">Value</Table.Th>
                <Table.Th>Year</Table.Th>
                <Table.Th>Kind</Table.Th>
                <Table.Th>Origin (the case's citation)</Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                {econ.priceOrigins.map((p) => (
                  <Table.Tr key={`${p.role}-${p.name}`} data-testid={`priceOrigin-${p.name}`}>
                    <Table.Td ff="monospace">{p.name}</Table.Td>
                    <Table.Td ta="right" ff="monospace">{p.price} {p.unit}</Table.Td>
                    <Table.Td>{p.costYear || "—"}</Table.Td>
                    <Table.Td>{p.kind}</Table.Td>
                    <Table.Td style={{ whiteSpace: "normal" }}>{p.origin || "(no origin declared)"}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </ScrollArea>
        </div>
      )}
      {land && (
        <Text size="xs" c="dimmed" mb={6}>
          Land: {land.price} {econ.currency}/m² × {land.area.toFixed(0)} m²
          ({land.areaFrom === "layoutPlot" ? "the plot area the layout published" : "the area the land block declares"})
          = {money(land.cost)} {econ.currency}, bought in year {land.investedAtYear} (the start of
          construction), not depreciated, recovered at its purchase value in year {land.recoveredAtYear}.
          Price: {land.source}.
        </Text>
      )}
      <ScrollArea type="auto">
        <Table striped withTableBorder fz="xs" ff="monospace" miw={760}>
          <Table.Thead><Table.Tr>
            <Table.Th>Year</Table.Th>
            <Table.Th ta="right">Capital</Table.Th>
            {land && <Table.Th ta="right">Land</Table.Th>}
            {timeline && <Table.Th ta="right">p</Table.Th>}
            <Table.Th ta="right">Revenue</Table.Th>
            <Table.Th ta="right">OPEX</Table.Th>
            {timeline && <Table.Th ta="right">Start-up</Table.Th>}
            <Table.Th ta="right">Depr.</Table.Th>
            <Table.Th ta="right">Taxable</Table.Th>
            <Table.Th ta="right">Tax</Table.Th>
            <Table.Th ta="right">After-tax</Table.Th>
            <Table.Th ta="right">Cash flow</Table.Th>
            <Table.Th ta="right">Disc.f</Table.Th>
            <Table.Th ta="right">Disc.CF</Table.Th>
            <Table.Th ta="right">Cum. DCF</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {econ.cashFlow.map((r) => (
              <Table.Tr key={r.year}
                bg={r.year === paybackYear ? "var(--mantine-color-teal-light)" : undefined}>
                <Table.Td>{r.year}</Table.Td>
                <Table.Td ta="right">{r.investment !== 0 ? money(r.investment) : "—"}</Table.Td>
                {land && <Table.Td ta="right">{r.land ? money(r.land) : "—"}</Table.Td>}
                {timeline && <Table.Td ta="right">{(r.productionFraction ?? 0).toFixed(2)}</Table.Td>}
                <Table.Td ta="right">{money(r.revenue)}</Table.Td>
                <Table.Td ta="right">{money(r.opex)}</Table.Td>
                {timeline && <Table.Td ta="right">{money(r.startupCost ?? 0)}</Table.Td>}
                <Table.Td ta="right">{money(r.depreciation)}</Table.Td>
                <Table.Td ta="right">{money(r.taxableIncome)}</Table.Td>
                <Table.Td ta="right">{money(r.tax)}</Table.Td>
                <Table.Td ta="right">{money(r.afterTaxProfit)}</Table.Td>
                <Table.Td ta="right">{money(r.cashFlow)}</Table.Td>
                <Table.Td ta="right">{r.discountFactor.toFixed(3)}</Table.Td>
                <Table.Td ta="right">{money(r.discountedCF)}</Table.Td>
                <Table.Td ta="right"
                  c={r.cumulativeDCF >= 0 ? "teal.4" : "red.5"}>{money(r.cumulativeDCF)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </ScrollArea>
      <Text size="xs" c="dimmed" mt={4}>
        Monetary cells in {econ.currency} (k / M suffix).  Years up to 0 are construction (the capital
        outflows; year 0 is the end of construction, where the working capital is invested{land
          ? "; the land is bought in the first row, the start of construction, and recovered in the last" : ""});
        the discounted payback row{paybackYear !== undefined ? "" : " (none — never recovered)"} is highlighted.
        Full table in <code>reports/economics/cashFlow.csv</code> / <code>.ods</code>.
      </Text>
      {econ.books && <PlantBooksTables books={econ.books} currency={econ.currency} />}
      {econ.sensitivity && (
        <Text size="xs" c="dimmed" mt={8} data-testid="tornadoPointer">
          The tornado chart below (Economic sensitivity) moves each declared input alone and
          shows how far the NPV above swings.
        </Text>
      )}
    </>
  );
}

/*  ---- Economic sensitivity: the engine's tornado, drawn -------------- */
//  The caption carries the ENGINE'S OWN sentence (kSensitivityCaveat in
//  EconomicsPass.cpp, published on the result) -- not a paraphrase here that
//  could drift from what the console table and the CSV say.  The table
//  repeats every bar's numbers so nothing on the chart is colour- or
//  hover-only, and it lists the rows in the engine's order.
function SensitivityBody({ fig }: { fig: TornadoFigure }) {
  const cur = fig.currency;
  const flipText = (f: string) =>
    f === "" ? "no" : f === "both" ? "at both ends" : `at the ${f} end`;
  return (
    <>
      <Text size="xs" c="dimmed" mb={6}>
        Tornado chart of the NPV.  Base NPV {fmtMoney(fig.baseNPV)} {cur}.  One bar pair per declared input, the input
        moved alone to its low end (cyan) and its high end (amber); sorted by the engine by
        NPV swing, largest on top.
      </Text>
      <TornadoPlot fig={fig} />
      <ScrollArea type="auto" mt="xs">
        <Table striped withTableBorder fz="xs" ff="monospace" miw={760}
          captionSide="top">
          <Table.Caption style={{ textAlign: "left" }}>
            {fig.caveat || "A sensitivity, not an uncertainty analysis: each input is moved"
              + " alone, every other input held at its base value."}
          </Table.Caption>
          <Table.Thead><Table.Tr>
            <Table.Th>Input</Table.Th>
            <Table.Th ta="right">Low end</Table.Th>
            <Table.Th ta="right">High end</Table.Th>
            <Table.Th ta="right">NPV (low)</Table.Th>
            <Table.Th ta="right">NPV (high)</Table.Th>
            <Table.Th ta="right">Swing</Table.Th>
            <Table.Th>NPV sign flips</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {fig.bars.map((b) => (
              <Table.Tr key={b.input}>
                <Table.Td>{b.input}</Table.Td>
                <Table.Td ta="right">{b.lowValueText}</Table.Td>
                <Table.Td ta="right">{b.highValueText}</Table.Td>
                <Table.Td ta="right" c={b.npvLow >= 0 ? "teal.4" : "red.5"}>{fmtMoney(b.npvLow)}</Table.Td>
                <Table.Td ta="right" c={b.npvHigh >= 0 ? "teal.4" : "red.5"}>{fmtMoney(b.npvHigh)}</Table.Td>
                <Table.Td ta="right">{fmtMoney(b.swing)}</Table.Td>
                <Table.Td>{flipText(b.signFlip)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </ScrollArea>
      <Text size="xs" c="dimmed" mt={4}>
        NPVs in {cur} (k / M suffix).  Full table in{" "}
        <code>reports/economics/sensitivity.csv</code>.
      </Text>
    </>
  );
}

/*  ---- Plant layout: the plot plan the case declared, as checked -------- */

//  Every number in this section is the engine's: positions, extents, the
//  measured and the declared distance of every finding.  The 3D view draws
//  them; the tables repeat them so a reader without WebGL loses nothing.
//  The SAME block, scene and tables open full-window in a tab of their own
//  (`?layout=`, DEV.md 4c C78) from the button here; this section reaches
//  here only when there is a scene, so the button never offers an empty tab;
//  the stash is built from the store at the click (popOutCaseLayout).  The
//  GMP section's own button opens the SAME stash in its building view
//  (`&view=building`, DEV.md 4c C100).
//  "Export as page" (DEV.md 4c C81) saves the same run as one self-contained
//  HTML file; it is disabled while the result is stale (ExportLayoutButton).
function LayoutBody({ layout, scene, building, facts }: {
  layout: NonNullable<RunResult["layout"]>; scene: LayoutScene;
  facts: LayoutFacts | null;
  /** The GMP interior (DEV.md 4c C97), drawn below the plot plan. */
  building?: RunResult["building"];
}) {
  const stale = useStaleResult();
  //  The building's interior is drawn in THIS view too (DEV.md 4c C100): the
  //  shell as glass with its rooms, flows and equipment inside, and their
  //  toggles on the toolbar -- the same overlay the GMP section uses.
  const overlay = useBuildingOverlay(building, scene);
  //  The plans' title block names the case (DEV.md 4c C103).
  const caseName = useStore((s) => s.tutorialName);
  return (
    <>
      <Group justify="space-between" align="flex-start" wrap="nowrap" gap="sm">
        <PlantLayoutLegend pipes={(layout.pipes?.length ?? 0) > 0} />
        <Stack gap={4} align="flex-end" style={{ flex: "0 0 auto" }}>
          <Button size="compact-xs" variant="default" style={{ flex: "0 0 auto" }}
            leftSection={<IconExternalLink size={13} />}
            title="Open this plot plan full-window in a new browser tab"
            onClick={() => popOutCaseLayout("plot")}>
            Open in new tab
          </Button>
          <ExportLayoutButton layout={layout} stale={stale}
            getStash={() => caseLayoutStash(useStore.getState())} />
        </Stack>
      </Group>
      <PlantLayout3D scene={overlay.shown} extend={overlay.extend} toolbarExtra={overlay.toggles}
        layout={layout} facts={facts} />
      <PlantLayoutTables layout={layout} />
      {building && <GmpBuildingSection building={building} scene={scene} items={layout.items}
        caseName={caseName}
        onPopOut={() => popOutCaseLayout("building")} />}
    </>
  );
}

/*  ---- Equipment sheets: the engine's design/ tree, one sheet drawn ----- */

//  A design tree has no KINDS to colour by -- every directory is a level of
//  the plant's geography or a unit, every leaf is an item -- so the look is
//  one weight of one colour, and the children are drawn in the engine's
//  sorted order with nothing held back for later.
const sheetLook: LookOf = () => ({ colour: "accent", weight: 600 });
const sheetOrder: OrderOf = (node) => ({ before: sortedChildren(node), after: [] });

function EquipmentSheets({ designFiles, tree }: {
  designFiles: RunResult["designFiles"];
  tree: ReturnType<typeof designSheetTree>;
}) {
  const [sel, setSel] = useState<string | null>(null);
  //  A selection that the current run no longer has (a re-run that lost a
  //  sheet) falls back to the first file rather than to nothing.
  const active = sel !== null && tree.keyOf.has(sel) ? sel : (tree.files[0] ?? null);
  const text = active !== null ? designFiles?.[tree.keyOf.get(active)!] : undefined;
  const sheet = useMemo(() => (text !== undefined ? parseDesignSheet(text) : null), [text]);

  return (
    <Group align="flex-start" wrap="wrap" gap="md">
      <Box style={{
        flex: "1 1 220px", minWidth: 0, maxWidth: 360,
        borderRight: "1px solid light-dark(var(--mantine-color-gray-3), var(--mantine-color-dark-5))",
      }}>
        <FileTree files={tree.files} active={active} onSelect={setSel}
          title="" lessonFirst={false} look={sheetLook} order={sheetOrder} />
      </Box>
      <Box style={{ flex: "3 1 360px", minWidth: 0 }}>
        {active === null ? null
         : sheet ? <SheetView sheet={sheet} path={active} designFiles={designFiles} />
         : (
          //  THREE STATES, NEVER TWO: the file is there and could not be read.
          //  Say so, and show the text -- the file is what the engine wrote.
          <Stack gap="xs">
            <Text size="sm" c="yellow.5">
              <code>design/{active}</code> could not be read as a specification
              sheet (no <code>recordType designSheet;</code>, or a grammar this
              reader does not parse). The file as written:
            </Text>
            <Box component="pre" fz="xs" ff="monospace" m={0}
              style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
              {text}
            </Box>
          </Stack>
        )}
      </Box>
    </Group>
  );
}

//  The sheet's numbers as the sheet carries them: a sizing value keeps the
//  UNIT THE SHEET DECLARED (the 2026-09-04 rule -- an object declares its own
//  dimensions), so `power` prints in kW and `pressureDesign` in bar because
//  that is what the file says.  A dimensionless value is `-` from the parser
//  and drawn as such.  Nothing here converts.
//  The formatter is `sheetNumber` (case/designSheet.ts), held by a test: the
//  regex that stood here dropped the zeros of a whole number (98200 -> 982).
const num = sheetNumber;

function SheetView({ sheet, path, designFiles }: { sheet: DesignSheet; path: string; designFiles: RunResult["designFiles"] }) {
  const ident: [string, string][] = [
    ["unit", sheet.unit], ["sector", sheet.sector], ["equipment", sheet.equipment],
    ["item", sheet.item], ["material", sheet.material],
  ];
  //  THE DRAWING IS DISPATCHED ON THE EQUIPMENT KIND (equipmentSchematic.ts):
  //  a kind drawn from its ONE sheet alone is drawn here, above the table;
  //  the tower (shell + trays together) and the designed exchanger have their
  //  own printable pages and are not re-drawn on this view.
  const scheme = useMemo(() =>
    (sheet.equipment === "pressureExchanger" && hasSchematic(sheet.equipment))
      ? pressureExchangerSvg(sheet)
      //  A vessel bank is drawn as ITS RACK, with its three headers (C199).
      : (sheet.equipment === "membraneBank" && hasSchematic(sheet.equipment))
        ? rackElevationSvg(readBank(sheet), 0, (() => { const r = readBank(sheet); return r.ok ? headersOf(allSheets(designFiles), r.bank) : {}; })()) : null, [sheet, designFiles]);
  return (
    <Stack gap="sm">
      <Text size="xs" c="dimmed" ff="monospace">design/{path}</Text>
      {scheme && (
        <Box>
          <Box dangerouslySetInnerHTML={{ __html: scheme.svg }} />
          <Box component="ul" fz="xs" m={0} pl="md">
            {scheme.notes.map((n, i) => (
              <li key={i} style={n.who ? { color: PROVENANCE_INK[n.who] } : undefined}>
                {n.text}{n.who ? <i> ({PROVENANCE_WORD[n.who]})</i> : null}
              </li>
            ))}
          </Box>
        </Box>
      )}
      <Group gap="lg" wrap="wrap">
        {ident.filter(([, v]) => v !== "").map(([k, v]) => (
          <Box key={k}>
            <Text size="xs" c="dimmed">{k}</Text>
            <Text size="sm" ff="monospace">{v}</Text>
          </Box>
        ))}
      </Group>
      <Box>
        <Text size="xs" c="dimmed" fw={600}>design basis</Text>
        {/*  The engine writes `(not stated)` literally and this passes it
             through: a forgotten basis stays visible.  */}
        <Text size="sm">{sheet.basis || "(not stated)"}</Text>
      </Box>
      {sheet.sizing.length > 0 && (
        <Table withTableBorder fz="sm" ff="monospace" w="auto">
          <Table.Thead><Table.Tr>
            <Table.Th>sizing</Table.Th><Table.Th ta="right">value</Table.Th><Table.Th>unit</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {sheet.sizing.map((s) => (
              <Table.Tr key={s.key}>
                <Table.Td>{s.key}</Table.Td>
                <Table.Td ta="right">{num(s.value)}</Table.Td>
                <Table.Td c="dimmed">{s.unit === "" ? "(raw SI)" : s.unit}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
      <PortTable label="inlets" ports={sheet.inlets} />
      <PortTable label="outlets" ports={sheet.outlets} />
      {sheet.item !== "" && (sheet.inlets.length > 0 || sheet.outlets.length > 0) && (
        <Text size="xs" c="dimmed">
          The ports are the UNIT's, not this item's: the flowsheet wires the
          unit, and every item of it carries the same ports.
        </Text>
      )}
      {sheet.assumed.length > 0 && (
        <Box>
          <Text size="xs" c="yellow.5" fw={600}>
            assumed — inputs the sizer was not given and supplied itself
          </Text>
          {sheet.assumed.map((a) => (
            <Text size="xs" ff="monospace" key={a}>{a}</Text>
          ))}
        </Box>
      )}
    </Stack>
  );
}

//  Port state as the sheet carries it, in the units the parser documents
//  (T in K, P in Pa, F in kmol/s, mdot in kg/s).  A key the sheet does not
//  carry is UNDEFINED and drawn as a dash -- never zero.
function PortTable({ label, ports }: { label: string; ports: DesignPort[] }) {
  const dp = useStore((st) => st.displayPrefs);   // C640: T and P follow the preferences
  if (ports.length === 0) return null;
  const uF = flowUnitForBasis(dp.flow, "molar");   // F is kmol/s in the sheet, ṁ kg/s
  const uM = flowUnitForBasis(dp.flow, "mass");
  const cell = (v: number | undefined, f: (x: number) => string) =>
    v === undefined ? "—" : f(v);
  return (
    <Table withTableBorder fz="sm" ff="monospace" w="auto">
      <Table.Thead><Table.Tr>
        <Table.Th>{label}</Table.Th><Table.Th>stream</Table.Th><Table.Th>bc</Table.Th>
        <Table.Th ta="right">T ({temperatureLabel(dp.temperature)})</Table.Th><Table.Th ta="right">P ({pressureLabel(dp.pressure)})</Table.Th>
        <Table.Th ta="right">F ({flowLabel(uF)})</Table.Th><Table.Th ta="right">ṁ ({flowLabel(uM)})</Table.Th>
        <Table.Th ta="right">vf</Table.Th>
      </Table.Tr></Table.Thead>
      <Table.Tbody>
        {ports.map((p) => (
          <Table.Tr key={p.key}>
            <Table.Td c="dimmed">{p.key}</Table.Td>
            <Table.Td>{p.global || "—"}</Table.Td>
            <Table.Td c="dimmed">{p.bc || "—"}</Table.Td>
            <Table.Td ta="right">{cell(p.T, (x) => kToDisplay(x, dp.temperature).toFixed(2))}</Table.Td>
            <Table.Td ta="right">{cell(p.P, (x) => formatSig(paToDisplay(x, dp.pressure), 4))}</Table.Td>
            <Table.Td ta="right">{cell(p.F, (x) => flowToDisplay(x, uF).toFixed(3))}</Table.Td>
            <Table.Td ta="right">{cell(p.mdot, (x) => flowToDisplay(x, uM).toFixed(1))}</Table.Td>
            <Table.Td ta="right">{cell(p.vapourFraction, (x) => x.toFixed(3))}</Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  );
}

/*  THE PLANT'S EQUIPMENT, IN THE SHAPE THE PLANT HAS.
 *
 *  The sizing and costing passes have always produced this list -- what each
 *  unit IS, how big, in what material, on what design BASIS, and what it costs
 *  -- and it reached a console table and two CSV files and never the app.  A
 *  reader opening the Reports workspace saw balances, utilities, exchanger
 *  datasheets and a DCF appraisal, and no equipment list at all.
 *
 *  It is drawn as a TREE because a plant is built as one: sector, then the
 *  unit operations inside it, then each unit's design and its price.  The
 *  sector comes from the engine's own stamp (`item.sector`, made at the
 *  flatten seam) -- never by splitting the dotted unit name, which is right
 *  for today's corpus and silently wrong for the first unit whose name carries
 *  a dot for another reason.
 *
 *  A FLAT CASE HAS NO SECTOR LEVEL.  No entry carries one, so the rows are
 *  listed directly with no invented heading -- the same rule the design table,
 *  the CSV column and the costing console follow.  A unit with no sector
 *  INSIDE a plant that has them keeps its own honest heading rather than being
 *  absorbed into a neighbour.
 */
function EquipmentDesign({ items, list, caseName }: {
  items: EquipmentItem[]; list?: EquipmentListRow[]; caseName: string;
}) {
  //  THE PRINTABLE EQUIPMENT LIST (slice S1 of the plant document set): the
  //  engine's own rows, laid out on a page that carries its own Print button.
  //  The engine version is read from the stamp beside the binaries; unread,
  //  the page says so.
  const openList = async () => {
    if (!list || list.length === 0) return;
    const v = await fetchEngineVersion(import.meta.env.BASE_URL);
    openInTab(equipmentListHtml(list, caseName || "case",
      v ? engineVersionLabel(v) : null));
  };
  const anySector = items.some((i) => !!i.sector);
  //  Group in the engine's own order.  A Map preserves insertion order, which
  //  is the flowsheet's declared order -- a plant reads in the order it was
  //  built, not alphabetically.
  const groups = new Map<string, EquipmentItem[]>();
  for (const it of items) {
    const key = anySector ? (it.sector ?? "(no sector)") : "";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(it);
  }

  const cur = items.find((i) => i.cost)?.cost?.currency ?? "EUR";
  const totalCTM = items.reduce((s, i) => s + (i.cost?.totalModule ?? 0), 0);

  //  The size a reader wants FIRST, and the key it came under -- the same
  //  choice the console table makes, so the two cannot describe a unit
  //  differently.
  const headline = (v: { [k: string]: number }) =>
    v["V_R"] !== undefined ? { u: "m³", what: "vessel / reactor volume V_R", v: v["V_R"] }
    : v["A"] !== undefined ? { u: "m²", what: "heat-transfer area A", v: v["A"] }
    : v["V_magma"] !== undefined ? { u: "m³", what: "magma volume V_magma", v: v["V_magma"] }
    : v["W_evap"] !== undefined ? { u: "kg/s", what: "evaporation rate W_evap", v: v["W_evap"] }
    : undefined;

  const eur = (x: number) =>
    x.toLocaleString(undefined, { maximumFractionDigits: 0 });

  return (
    <>
      <Group justify="space-between" align="center" mb={6} wrap="nowrap">
        <Text size="xs" c="dimmed">
          {anySector
            ? `${items.length} item(s) across ${groups.size} sector(s) — size, material, design basis and capital cost`
            : `${items.length} item(s) — size, material, design basis and capital cost`}
        </Text>
        {list && list.length > 0 && (
          <Button size="compact-xs" variant="light" onClick={openList}>
            Open equipment list (print)
          </Button>
        )}
      </Group>
      <Table striped withTableBorder fz="sm" ff="monospace">
        <Table.Thead><Table.Tr>
          <Table.Th>tag</Table.Th>
          <Table.Th>unit</Table.Th>
          <Table.Th>equipment</Table.Th>
          <Table.Th>material</Table.Th>
          <Table.Th ta="right" title="The item's main dimension: volume for a vessel or reactor, area for an exchanger. Hover a size for which one.">size</Table.Th>
          <Table.Th ta="right" title="Total module cost: the installed capital of the item, its bare-module cost plus contingency and fee (C_TM = 1.18 C_BM, Turton).">capital cost, C_TM ({cur})</Table.Th>
          <Table.Th ta="right">share</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {[...groups.entries()].map(([sector, rows]) => {
            const sub = rows.reduce((s, i) => s + (i.cost?.totalModule ?? 0), 0);
            return (
              //  A KEYED fragment, not `<>`: these siblings are generated in a
              //  map and React needs a stable identity for each group or it
              //  re-keys rows across sectors on any re-render.
              <Fragment key={sector || "flat"}>
                {sector && (
                  <Table.Tr key={`h-${sector}`}>
                    <Table.Td colSpan={5}>
                      <Text fw={700} c="accent.3" tt="uppercase" size="xs"
                        style={{ letterSpacing: 0.5 }}>{sector}</Text>
                    </Table.Td>
                    <Table.Td ta="right"><Text fw={700} size="xs">{eur(sub)}</Text></Table.Td>
                    <Table.Td ta="right">
                      {/*  A SHARE OF ZERO IS NOT ZERO PER CENT.  With no costed
                          item there is nothing to take a share of, and printing
                          0.0 % would be a number with no arithmetic behind it. */}
                      <Text fw={700} size="xs">
                        {totalCTM > 0 ? `${(100 * sub / totalCTM).toFixed(1)} %` : "—"}
                      </Text>
                    </Table.Td>
                  </Table.Tr>
                )}
                {collapseBanks(rows).map(({ it, n, tagRange, total }) => {
                  const h = headline(it.values);
                  //  The row shows the LEAF name under its sector heading; the
                  //  full qualified name stays in the title, because that is
                  //  the name a student types into a dict.
                  const leaf = sector && it.unit.startsWith(sector + ".")
                    ? it.unit.slice(sector.length + 1) : it.unit;
                  return (
                    //  KEYED ON THE ITEM, not the unit: a distillation
                    //  column emits five rows under one unit name and React
                    //  would see five duplicate keys.
                    <Table.Tr key={it.item}>
                      {/*  THE PLANT TAG, as the engine stamped it: the name
                           this item answers to in every other document. */}
                      <Table.Td><Text span fw={700} ff="monospace">{tagRange ?? it.tagNo ?? "—"}</Text></Table.Td>
                      <Table.Td pl={sector ? "lg" : undefined} title={it.item}>{leaf}</Table.Td>
                      {/*  THE ITEM, where the unit realises several.  Two of a
                           column five items are `shellTubeHX` and two are
                           `vessel`, so the equipment KIND alone leaves the
                           condenser and the reboiler indistinguishable.  The
                           kind stays visible because it is what selects the
                           cost correlation. */}
                      <Table.Td>{n > 1 ? `${it.type} \u00d7 ${n} (identical, in parallel)` : it.tag ? `${it.tag} (${it.type})` : it.type}</Table.Td>
                      <Table.Td>{it.material}</Table.Td>
                      <Table.Td ta="right" title={h ? h.what : undefined}>
                        {h ? `${h.v.toPrecision(4)} ${h.u}${n > 1 ? " each" : ""}` : "—"}
                      </Table.Td>
                      <Table.Td ta="right">
                        {it.cost ? eur(total) : "—"}
                      </Table.Td>
                      <Table.Td ta="right">
                        {it.cost && totalCTM > 0
                          ? `${(100 * total / totalCTM).toFixed(1)} %` : "—"}
                      </Table.Td>
                    </Table.Tr>
                  );
                })}
              </Fragment>
            );
          })}
          <Table.Tr>
            <Table.Td colSpan={5}><Text fw={700}>TOTAL</Text></Table.Td>
            <Table.Td ta="right"><Text fw={700}>{eur(totalCTM)}</Text></Table.Td>
            <Table.Td ta="right"><Text fw={700}>{totalCTM > 0 ? "100.0 %" : "—"}</Text></Table.Td>
          </Table.Tr>
        </Table.Tbody>
      </Table>
      {/*  THE DESIGN ARGUMENT, not only the number.  A volume is the same
          figure whether a residence time, a space velocity or the author
          produced it, and those are three different design arguments -- so the
          basis is stated for every item that carries one. */}
      {items.some((i) => i.basis) && (
        <Stack gap={2} mt="xs">
          <Text size="xs" c="dimmed" fw={600}>design basis</Text>
          {items.filter((i) => i.basis).map((i) => (
            <Text size="xs" c="dimmed" key={i.item} ff="monospace">
              {i.unit}{i.tag ? ` · ${i.tag}` : ""} — {i.basis}
            </Text>
          ))}
        </Stack>
      )}
    </>
  );
}

function Metric({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <Box>
      <Text size="xs" c="dimmed">{label}</Text>
      <Text fw={600} c={color}>{value}</Text>
    </Box>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <Box>
      <Group gap={8} align="baseline" mb={6}>
        <Text fw={600} c="accent.3">{title}</Text>
        <Text size="xs" c="dimmed">{subtitle}</Text>
      </Group>
      {children}
    </Box>
  );
}
