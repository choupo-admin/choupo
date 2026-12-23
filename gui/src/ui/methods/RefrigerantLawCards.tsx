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
  RefrigerantLawCards -- the cards of the law steps (12-16) of the chapter
  "How a heat pump works" (BACKLOG C1011, slice L1).  Every row, date, threshold
  and potential drawn here is read from refrigerantLawFacts.ts, which reads
  gui/src/case/refrigerantLaw.json: a dated reading of the primary texts.  The
  marks say so: a sentence of the law is a REFERENCE, a threshold test or a
  quotient is the PAGE's arithmetic.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Anchor, Box, List, NativeSelect, NumberInput, Stack, Table, Text, TextInput, Title } from "@mantine/core";

import { OriginMark } from "./origin.js";
import {
  LAW, LAW_READ_ON, corrigendaListed, dateWords, daysAhead, gwpRows, isFluorinated, lawScreenLine, limitWords, passesRow, prohibitionsFor,
  quotaKgPerTonne, quotaRows, quotaShare, row, rowsOf, source, stateOnReadOn, type EquipmentQuery, type LawRow,
} from "./refrigerantLawFacts.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const sig3 = (v: number): string => String(Number(v.toPrecision(3)));
const pct = (v: number): string => `${(100 * v).toFixed(1)} %`;
const thousands = (n: number): string => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

/** The line every law step prints: what was read, when, in which version. */
export function LawStamp(): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-law-stamp="">
      <OriginMark of="reference" note="a dated reading of the Official Journal act and its consolidated text" />
      <Text size="sm" data-law-read-on={LAW_READ_ON}>{lawScreenLine()}</Text>
    </Box>
  );
}

/** One law row as the page shows it: locator, the quoted words, the source address and, where a corrigendum applies, which one. */
export function Quote({ r }: { r: LawRow }): JSX.Element {
  const s = source(r.source);
  return (
    <Box p="xs" style={CARD} data-law-row={r.id}>
      <Text size="xs" fw={600}>{s.citation}, {r.locator}</Text>
      <Text size="sm" fs="italic" data-law-quote="">{r.quote}</Text>
      {r.quoteNote && <Text size="xs" c="dimmed">{r.quoteNote}</Text>}
      {r.correctedBy && <Text size="xs" c="dimmed">As corrected by {r.correctedBy}{r.urlCorrigendum ? <> (<Anchor href={r.urlCorrigendum} target="_blank" rel="noreferrer" size="xs">corrigendum</Anchor>)</> : null}.</Text>}
      <Text size="xs">Source: <Anchor href={r.url} target="_blank" rel="noreferrer" size="xs">{r.url}</Anchor>; read on {dateWords(s.readOn)}; version {s.versionRead}.</Text>
    </Box>
  );
}

export function Quotes({ ids }: { ids: readonly string[] }): JSX.Element {
  return <Stack gap={6}>{ids.map((id) => <Quote key={id} r={row(id)} />)}</Stack>;
}

/** The thresholds of the prohibitions that name heat pumps, air conditioners and chillers: the distinct GWP limits of the rows. */
const limits = (): number[] =>
  [...new Set(LAW.rows.filter((r) => r.kind === "prohibition" && !r.comparison && r.limit?.gwp !== undefined).map((r) => r.limit!.gwp!))].sort((a, b) => a - b);

export function GwpCard(): JSX.Element {
  const ths = limits();
  return (
    <Stack gap="xs" data-card="gwp">
      <LawStamp />
      <OriginMark of={["reference", "page"]} note="the annex rows are quoted; the columns of kilograms per tonne and of thresholds are the page's arithmetic on them" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="gwp">
          <Table.Thead><Table.Tr>
            <Table.Th>fluid</Table.Th><Table.Th>chemical name</Table.Th><Table.Th>annex</Table.Th><Table.Th>GWP 100 years</Table.Th><Table.Th>GWP 20 years</Table.Th>
            <Table.Th>basis</Table.Th><Table.Th>kg per tonne of CO2e</Table.Th>
            {ths.map((t) => <Table.Th key={t}>below {t}</Table.Th>)}
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {gwpRows().map((r) => (
              <Table.Tr key={r.id} data-gwp-row={r.fluid}>
                <Table.Td>{r.iso || r.fluid}</Table.Td><Table.Td>{r.chemicalName}</Table.Td><Table.Td>{r.locator}</Table.Td>
                <Table.Td style={{ textAlign: "right" }}>{(r.gwp100Printed ?? "").replace(",", ".")}</Table.Td><Table.Td style={{ textAlign: "right" }}>{(r.gwp20Printed ?? "-").replace(",", ".")}</Table.Td>
                <Table.Td>{r.basis}</Table.Td>
                <Table.Td style={{ textAlign: "right" }}>{r.gwp100! > 0 ? sig3(quotaKgPerTonne(r.fluid!)) : "-"}</Table.Td>
                {ths.map((t) => <Table.Td key={t}>{r.gwp100! < t ? "yes" : "no"}</Table.Td>)}
              </Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed">Carbon dioxide is the reference of the definition and water is not listed; Annex VI gives a listed-nowhere substance the default of zero.  A potential of zero leaves the quotient undefined and the cell shows a dash.  Basis notes: {gwpRows().map((r) => `${r.iso || r.fluid}: ${r.basisNote}`).join("; ")}.</Text>
      <Quotes ids={["a3-1-gwp", "rec-8", "vi-mixture", "vi-default", "vi-example"]} />
    </Stack>
  );
}

export function QuotaCard(): JSX.Element {
  return (
    <Stack gap="xs" data-card="quota">
      <LawStamp />
      <OriginMark of={["reference", "page"]} note="Annex VII is quoted; the share of the 2015 base value is the page's division" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="quota">
          <Table.Thead><Table.Tr><Table.Th>years</Table.Th><Table.Th>maximum, tonnes of CO2 equivalent</Table.Th><Table.Th>share of the 2015 base value</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {quotaRows().map((r) => (
              <Table.Tr key={r.id}><Table.Td>{r.label}</Table.Td><Table.Td style={{ textAlign: "right" }}>{thousands(r.tonnesCO2e!)}</Table.Td><Table.Td style={{ textAlign: "right" }}>{pct(quotaShare(r))}</Table.Td></Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="xs">Base value of 2015: {thousands(row("vii-base").tonnesCO2e!)} tonnes of CO2 equivalent (Annex VII, point 2).</Text>
    </Stack>
  );
}

const FAMILIES: { value: string; label: string; family: EquipmentQuery["family"]; circuit?: "airToWater" | "airToAir" }[] = [
  { value: "chiller", label: "chiller", family: "chiller" },
  { value: "self", label: "self-contained air conditioner or heat pump (monobloc)", family: "selfContained" },
  { value: "split-w", label: "split system, air-to-water", family: "split", circuit: "airToWater" },
  { value: "split-a", label: "split system, air-to-air", family: "split", circuit: "airToAir" },
];

export function MarketFinder(): JSX.Element {
  const [fam, setFam] = useState("split-w");
  const [kW, setKW] = useState<number>(6);
  const [placed, setPlaced] = useState<string>(LAW_READ_ON);
  const [fluid, setFluid] = useState<string>(gwpRows()[0]!.fluid!);
  const f = FAMILIES.find((x) => x.value === fam)!;
  const rows = prohibitionsFor({ family: f.family, circuit: f.circuit, kW });
  return (
    <Stack gap="xs" data-card="market-finder">
      <LawStamp />
      <OriginMark of={["reference", "page", "assumption"]} note="Annex IV rows are quoted; the choice of equipment, capacity, date and fluid are the reader's inputs; the verdict is the page's comparison" />
      <Stack gap={4}>
        <NativeSelect label="type of equipment" value={fam} onChange={(e) => setFam(e.currentTarget.value)} data={FAMILIES.map((x) => ({ value: x.value, label: x.label }))} />
        <NumberInput label="rated capacity, kW" value={kW} onChange={(v) => setKW(typeof v === "number" ? v : 6)} />
        <TextInput label="date of placing on the market" type="date" value={placed} onChange={(e) => setPlaced(e.currentTarget.value)} />
        <NativeSelect label="fluid" value={fluid} onChange={(e) => setFluid(e.currentTarget.value)}
          data={[...gwpRows().map((r) => ({ value: r.fluid!, label: `${r.iso || r.fluid} (${r.chemicalName})` }))]} />
      </Stack>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="market">
          <Table.Thead><Table.Tr><Table.Th>point</Table.Th><Table.Th>from</Table.Th><Table.Th>state on the reading date</Table.Th><Table.Th>limit</Table.Th><Table.Th>exception</Table.Th><Table.Th>applies on the placing date</Table.Th><Table.Th>verdict for the fluid</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {rows.map((r) => {
              const applies = r.date! <= placed;
              const ok = passesRow(fluid, r);
              return (
                <Table.Tr key={r.id} data-prohibition={r.id}>
                  <Table.Td>{r.locator.replace("Annex IV, point ", "")}</Table.Td><Table.Td>{dateWords(r.date!)}</Table.Td>
                  <Table.Td>{stateOnReadOn(r.date!) === "in force" ? "in force" : `${daysAhead(r.date!)} days ahead`}</Table.Td>
                  <Table.Td>{limitWords(r)}</Table.Td>
                  <Table.Td>{r.safetyException === "none" ? "none" : r.safetyGwp ? `safety requirements; limit ${r.safetyGwp}` : "safety requirements at the site"}</Table.Td>
                  <Table.Td>{applies ? "yes" : "not yet"}</Table.Td>
                  <Table.Td>{!isFluorinated(fluid) ? "outside the row" : ok ? "passes" : "prohibited (unless the exception applies)"}</Table.Td>
                </Table.Tr>);
            })}
          </Table.Tbody>
        </Table>
      </Box>
      {rows.length === 0 && <Text size="xs" c="dimmed">No row of points 7 to 9 names this equipment and capacity.</Text>}
      <Stack gap={6}>{rows.map((r) => <Quote key={r.id} r={r} />)}</Stack>
      <Quotes ids={["iv-fn9", "a11-1-main", "a11-1-repair", "a11-1-last", "a13-4", "a13-4-recl", "a13-19", "a12-15", "a3-41-heatpump"]} />
    </Stack>
  );
}

export function SafetyCard(): JSX.Element {
  return (
    <Stack gap="xs" data-card="safety">
      <LawStamp />
      <OriginMark of="reference" note="sentences of the regulation and of the forewords and scope of the product standard" />
      <Quotes ids={["a2-scope", "a3-42-safety", "rec-16", "a10-1", "rec-19", "iec7-annexgg", "iec7-clause22", "iec8-foreword", "iec8-scope"]} />
    </Stack>
  );
}

export function MovingCard(): JSX.Element {
  const s = source("reg-2024-573");
  return (
    <Stack gap="xs" data-card="moving">
      <LawStamp />
      <OriginMark of="reference" note="the corrigenda are the Publications Office's list on the reading date" />
      <Quotes ids={["a35-5a", "a35-1", "a11-5", "a11-2"]} />
      <Box p="xs" style={CARD}>
        <Title order={6}>Corrigenda of the regulation on the reading date ({corrigendaListed()})</Title>
        <List size="xs" data-corrigenda="">
          {s.corrigenda.map((c) => (
            <List.Item key={c.celex}>{c.celex}, {dateWords(c.date)}{c.read ? ` (read in full; it touches ${(c.touches ?? []).join(", ")})` : " (listed; text not read in this reading)"}</List.Item>))}
        </List>
        <Text size="xs">Amending acts listed on the reading date: {s.amendingActs.length}.  Consolidated text read: {s.versionRead}.  Source of the list: {s.listedBy}.</Text>
      </Box>
      <Text size="xs" c="dimmed">The rows of the product standard: {rowsOf("standard").map((r) => source(r.source).citation).filter((v, i, a) => a.indexOf(v) === i).join("; ")}.</Text>
    </Stack>
  );
}
