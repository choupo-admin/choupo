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
  AdsorbentSelectionTool -- the chapter "Selection of an adsorbent"
  (tool `adsorbent-selection`; DEV.md 4c C459; a handbook chapter since C535,
  docs/design/c535-handbook-chapter.md).

  WHAT THE READER DOES.  An engineer with a separation to make (drying a gas,
  purifying hydrogen, splitting air, recovering a solvent, treating water)
  opens the chapter to find which class of adsorbent the literature names for
  it and on what basis, and to compare equilibrium capacity and regeneration
  on the adsorbents the catalogue holds.

  THE ORDER.  The opening paragraph; the isotherms of one catalogue adsorbent
  with their controls (adsorbent, adsorption and regeneration temperature, the
  two partial pressures of a pressure swing), drawn at once; then one section
  per subject: classes, pore size and polarity, adsorption equilibrium,
  selectivity, working capacity and regeneration, heat of adsorption, the
  matrix of separations, the catalogue records.  Six worked examples stand
  where their quantity is defined.

  THE DATA PATH.  No engine run.  The cited values are read from pages of four
  books (adsorbentSelectionData.ts, the page beside each number).  The
  catalogue records are read as text (adsorbentCatalogue.ts), and the
  isotherms, selectivities and working capacities are the page's arithmetic on
  their parameters, with the Langmuir relations written as the engine
  evaluates them (src/thermo/adsorbent/IsothermModel.cpp, Adsorbent.cpp); the
  test of the page holds that arithmetic to the b(T) rows of an engine golden.
  The other arithmetic is Wankat's Eq. (17-25), a kcal-to-kJ conversion and a
  count of matrix cells.  Each is marked `page`.

  THE COUNT.  Nothing in the folder gives tonnes or shares, so the bars are a
  COUNT of the separations a cited page names each adsorbent for, and the
  page says that in the sentence above them.
\*---------------------------------------------------------------------------*/

import { useMemo, useState, type ReactNode } from "react";

import {
  Accordion, Badge, Box, Button, Collapse, Group, SegmentedControl, Stack, Table, Text, Title,
} from "@mantine/core";

import { caseTabSearch, openAppTab } from "../openInTab.js";
import {
  ADSORBENTS, CASES_USING, GENERIC_HEAT, KCAL_TO_KJ, MATRIX, PA_PER_BAR, R_GAS, SEPARATIONS,
  SOURCES, ZEOLITE_POLAR_HEAT, affinity, cell, competitiveLoading, equilibriumSelectivity,
  henrySlopePerBar, kcalToKj, langmuirOf, loading, maxTemperatureRise, namedCount,
  type Adsorbent, type AdsorbentId, type Cite, type LangmuirPair, type Role, type SeparationId,
} from "./adsorbentSelectionData.js";
import { catalogueAdsorbents, type CatalogueAdsorbent } from "./adsorbentCatalogue.js";
import {
  ADS_SEL_LIMITS, ADS_SEL_OPENING, ADS_SEL_QUIZ, ADS_SEL_STEPS,
} from "./adsorbentSelectionLesson.js";
import { XYPlot, fmt } from "./AdsorptionIsothermsTool.js";
import { KnobSlider, PanelNote, type PanelKnob } from "./knobPanel.js";
import { Tex } from "./lessonStep.js";
import { LessonDocument, type LessonBlock, type LessonDoc } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

const BORDER = "var(--mantine-color-default-border)";

const ROLE_WORD: Record<Role, string> = {
  dominant: "dominant", layer: "layer", named: "named",
};
const ROLE_COLOR: Record<Role, string> = {
  dominant: "teal", layer: "blue", named: "gray",
};

/** y and the heat of adsorption, the two knobs of the temperature-rise sum. */
export const Y_KNOB: PanelKnob = {
  id: "y", label: "adsorbate in the feed gas, y", min: 0.05, max: 5, step: 0.05, unit: "wt%",
  why: "A dilute feed warms the bed by a kelvin or two, a concentrated one by tens of kelvin.",
};
export const DH_KNOB: PanelKnob = {
  id: "dH", label: "heat of adsorption, |dH|", min: 1000, max: 4000, step: 100, unit: "kJ/kg",
  why: "The range the source gives for common adsorbents; the average is 2500.",
};
/** Wankat takes the feed gas heat capacity as about 1.0 kJ/(kg K). */
export const CP_FEED = 1.0;

/** A page reference, drawn small.  The title holds what is on the page and
 *  the PDF page of the literature folder, so a reader can open it. */
export function CiteMark({ cite }: { cite: Cite }): JSX.Element {
  const s = SOURCES[cite.src];
  return (
    <Text span size="xs" c="dimmed" data-cite={`${cite.src}:${cite.page}`}
      title={`${s.cite} -- p. ${cite.page}, PDF page ${cite.pdfPage} of ${s.file}: ${cite.what}`}
      style={{ whiteSpace: "nowrap" }}>
      {" "}[{s.short} p. {cite.page}]
    </Text>
  );
}

function PanTable({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder withColumnBorders fz="xs" mt={6}>
        {children}
      </Table>
    </Box>
  );
}

const range = (r: [number, number]): string =>
  (r[0] === r[1] ? String(r[0]) : `${r[0]}-${r[1]}`);

/** The not-printed state of a cell, said in words. */
function NotInSources(): JSX.Element {
  return <Text span size="xs" c="dimmed">not in the cited sources</Text>;
}

function HeatCell({ a }: { a: Adsorbent }): JSX.Element {
  if (a.heats.length === 0) return <NotInSources />;
  return (
    <>
      {a.heats.map((h) => (
        <Text key={h.sorbate} size="xs" data-heat={`${a.id}:${h.sorbate}`}>
          {h.sorbate} {h.kcalPerMol} kcal/mol ({kcalToKj(h.kcalPerMol).toFixed(1)} kJ/mol)
          <CiteMark cite={h.cite} />
        </Text>
      ))}
    </>
  );
}

function AdsorbentTable(): JSX.Element {
  return (
    <PanTable>
      <Table.Thead>
        <Table.Tr>
          <Table.Th>adsorbent</Table.Th>
          <Table.Th>pore, nm</Table.Th>
          <Table.Th>polarity</Table.Th>
          <Table.Th>heat of adsorption, printed</Table.Th>
          <Table.Th>TSA reactivation, deg C</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {ADSORBENTS.map((a) => (
          <Table.Tr key={a.id} data-adsorbent={a.id}>
            <Table.Td style={{ verticalAlign: "top" }}>
              <Text size="xs" fw={600}>{a.label}</Text>
              <Text size="xs" c="dimmed">{a.family}</Text>
            </Table.Td>
            <Table.Td style={{ verticalAlign: "top" }}>
              <Text size="xs" fw={600}>{range(a.poreNm.value.range)}</Text>
              <CiteMark cite={a.poreNm.cite} />
            </Table.Td>
            <Table.Td style={{ verticalAlign: "top" }}>
              <Badge variant="light" size="sm"
                color={a.polarity.value === "hydrophobic" ? "orange" : "blue"}>
                {a.polarity.value}
              </Badge>
              <CiteMark cite={a.polarity.cite} />
            </Table.Td>
            <Table.Td style={{ verticalAlign: "top" }}><HeatCell a={a} /></Table.Td>
            <Table.Td style={{ verticalAlign: "top" }}>
              {a.reactivationC
                ? (
                  <>
                    <Text size="xs" fw={600}>{range(a.reactivationC.value.range)}</Text>
                    <Text size="xs" c="dimmed">{a.reactivationC.value.of}</Text>
                    <CiteMark cite={a.reactivationC.cite} />
                  </>
                )
                : <NotInSources />}
            </Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </PanTable>
  );
}

function AdsorbentDetails(): JSX.Element {
  return (
    <Accordion multiple variant="separated" mt={8} data-adsorbent-details="">
      {ADSORBENTS.map((a) => (
        <Accordion.Item key={a.id} value={a.id} data-detail={a.id}>
          <Accordion.Control>
            <Text size="sm" fw={600}>{a.label}: where the sources differ, density, regeneration</Text>
          </Accordion.Control>
          <Accordion.Panel>
            <Stack gap={6}>
              <Box>
                <Text size="xs" fw={600}>Pore size, as a second source prints it</Text>
                {a.poreAlt.map((p, i) => (
                  <Text key={i} size="xs">{p.value}<CiteMark cite={p.cite} /></Text>
                ))}
              </Box>
              <Box>
                <Text size="xs" fw={600}>Packed bulk density</Text>
                {a.bulkDensity.map((b, i) => (
                  <Text key={i} size="xs" data-bulk={a.id}>
                    {range(b.value.range)} kg/m3 ({b.value.of})<CiteMark cite={b.cite} />
                  </Text>
                ))}
              </Box>
              <Box>
                <Text size="xs" fw={600}>How it is regenerated, where the pages say</Text>
                {a.regeneration.map((r, i) => (
                  <Text key={i} size="xs">{r.value}<CiteMark cite={r.cite} /></Text>
                ))}
              </Box>
            </Stack>
          </Accordion.Panel>
        </Accordion.Item>
      ))}
    </Accordion>
  );
}

/** Wankat's Eq. (17-25) at the two controls. */
function HeatRise(): JSX.Element {
  const [y, setY] = useState(1.0);
  const [dH, setDH] = useState(2500);
  const rise = maxTemperatureRise(y / 100, dH, CP_FEED);
  return (
    <Box mt={8} data-heat-rise="">
      <OriginMark of="assumption" note="y and the heat of adsorption are set with the two controls" />
      <Box mt={6} style={{
        display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
      }}>
        <Stack gap={8} style={{ maxWidth: 320 }}>
          <KnobSlider knob={Y_KNOB} value={y} onChange={setY} showWhy />
          <KnobSlider knob={DH_KNOB} value={dH} onChange={setDH} showWhy />
          <PanelNote>
            The feed gas is taken at C<sub>p,f</sub> = {CP_FEED.toFixed(1)} kJ/(kg K), as the
            source does.
          </PanelNote>
        </Stack>
        <Box>
          <OriginMark of="page" note="Eq. (17-25), redone on this page" />
          <Text size="sm" mt={6}>
            <Tex mode="inline" src={String.raw`\Delta T_{\max} = \frac{${(y / 100).toFixed(4)}\times ${dH}}{${CP_FEED.toFixed(1)}} =`} />
            {" "}<Text span fw={700} data-rise="">{rise.toFixed(rise < 10 ? 2 : 1)} K</Text>
          </Text>
          <Text size="xs" c="dimmed" mt={4}>
            {rise < 2
              ? "Under about 1-2 K the source treats the bed as isothermal."
              : "Above that the source says the temperature wave must be designed for, not ignored."}
            <CiteMark cite={GENERIC_HEAT.cite} />
          </Text>
          <Text size="xs" mt={6}>
            Printed heats of adsorption convert at {KCAL_TO_KJ} kJ per kcal. {ZEOLITE_POLAR_HEAT.value.charAt(0).toUpperCase()
              + ZEOLITE_POLAR_HEAT.value.slice(1)}.
            <CiteMark cite={ZEOLITE_POLAR_HEAT.cite} />
          </Text>
        </Box>
      </Box>
    </Box>
  );
}

function Matrix({ open, setOpen }: {
  open: SeparationId[]; setOpen: (v: SeparationId[]) => void;
}): JSX.Element {
  const toggle = (s: SeparationId): void =>
    setOpen(open.includes(s) ? open.filter((x) => x !== s) : [...open, s]);
  return (
    <Box>
      <OriginMark of="reference" note="each cell is a sentence of a cited page" />
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>separation</Table.Th>
            {ADSORBENTS.map((a) => <Table.Th key={a.id}>{a.label}</Table.Th>)}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {SEPARATIONS.map((s) => (
            <Table.Tr key={s.id} data-sep-row={s.id}>
              <Table.Td>
                <Button size="compact-xs" variant="subtle" onClick={() => toggle(s.id)}
                  aria-expanded={open.includes(s.id)}>
                  {s.label}
                </Button>
              </Table.Td>
              {ADSORBENTS.map((a) => {
                const c = cell(s.id, a.id);
                return (
                  <Table.Td key={a.id} data-cell={`${s.id}:${a.id}`}
                    style={{ textAlign: "center" }}>
                    {c
                      ? (
                        <Badge variant="light" size="sm" color={ROLE_COLOR[c.role]}
                          style={{ cursor: "pointer" }}
                          onClick={() => toggle(s.id)}>
                          {ROLE_WORD[c.role]}
                        </Badge>
                      )
                      : <Text span size="xs" c="dimmed">&ndash;</Text>}
                  </Table.Td>
                );
              })}
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="xs" c="dimmed" mt={4}>
        A dash is a cell no cited page fills. A row opens the sentences of its cells.
      </Text>
      <Stack gap="xs" mt={8}>
        {SEPARATIONS.map((s) => {
          const cells = MATRIX.filter((c) => c.sep === s.id);
          return (
            <Box key={s.id} data-sep-block={s.id} px="sm" py={8}
              style={{ border: `1px solid ${BORDER}`, borderRadius: 4 }}>
              <Group gap={6} justify="space-between" wrap="nowrap">
                <Text size="sm" fw={600}>{s.label}
                  <Badge ml={6} size="xs" variant="outline" color="gray">{s.phase}</Badge>
                </Text>
                <Button size="compact-xs" variant="default" onClick={() => toggle(s.id)}>
                  {open.includes(s.id) ? "hide" : "read"}
                </Button>
              </Group>
              <Text size="xs" c="dimmed">{s.asks}</Text>
              <Collapse in={open.includes(s.id)}>
                <Stack gap={6} mt={6}>
                  {cells.map((c) => (
                    <Text key={c.ads} size="xs" data-why={`${c.sep}:${c.ads}`}>
                      <Badge size="xs" variant="light" color={ROLE_COLOR[c.role]} mr={4}>
                        {ROLE_WORD[c.role]}
                      </Badge>
                      <b>{ADSORBENTS.find((a) => a.id === c.ads)!.label}.</b> {c.why}
                      <CiteMark cite={c.cite} />
                    </Text>
                  ))}
                  {s.notes.map((n, i) => (
                    <Text key={i} size="xs" c="dimmed" data-note={`${s.id}:${i}`}>
                      Also on the page: {n.value}<CiteMark cite={n.cite} />
                    </Text>
                  ))}
                </Stack>
              </Collapse>
            </Box>
          );
        })}
      </Stack>
    </Box>
  );
}

function CountBars(): JSX.Element {
  const rows = namedCount();
  const top = Math.max(1, ...rows.map((r) => r.count));
  return (
    <Box data-count-bars="">
      <OriginMark of="page" note="a count of the matrix above, not a measurement of use" />
      <Text size="xs" mt={4}>
        Separations, of five, for which a cited page names the adsorbent.
        This is breadth in these readings. It is not tonnes, sales or market
        share: nothing in the four books gives those.
      </Text>
      <Stack gap={4} mt={6}>
        {rows.map((r) => {
          const a = ADSORBENTS.find((x) => x.id === r.id)!;
          return (
            <Group key={r.id} gap={8} wrap="nowrap" data-count={r.id}>
              <Text size="xs" style={{ width: 150, flexShrink: 0 }}>{a.label}</Text>
              <Box style={{
                height: 12, borderRadius: 2, minWidth: 2,
                width: `${(100 * r.count) / top}%`, maxWidth: "55%",
                background: r.count > 0 ? "var(--mantine-color-teal-6)" : "transparent",
              }} />
              <Text size="xs">{r.count}{r.dominantIn > 0 ? ` (dominant in ${r.dominantIn})` : ""}</Text>
            </Group>
          );
        })}
      </Stack>
    </Box>
  );
}

/** The adsorbents the catalogue holds, each opened. */
function Catalogue(): JSX.Element {
  const cat = useMemo(() => catalogueAdsorbents(), []);
  const [shown, setShown] = useState<string | null>(null);
  return (
    <Stack gap="sm" data-catalogue="">
      <OriginMark of="reference" note="records of data/standards/, read as text; marked teachingOnly" />
      {cat.map((c) => {
        const lit = ADSORBENTS.find((a) => a.catalogue === c.identity.name);
        const cases = CASES_USING[c.identity.name] ?? [];
        return (
          <Box key={c.identity.name} px="sm" py={8} data-record={c.identity.name}
            style={{ border: `1px solid ${BORDER}`, borderRadius: 4 }}>
            <Text size="sm" fw={600}>{lit ? lit.label : c.identity.name}
              <Text span size="xs" c="dimmed"> ({c.identity.name}: {c.identity.type})</Text>
            </Text>
            <Text size="xs" data-record-density={c.identity.name}>
              Packed bulk density in the record: <b>{c.identity.rhoBulk} kg/m3</b>.
              {lit && lit.bulkDensity.map((b) => {
                const inside = c.identity.rhoBulk >= b.value.range[0] && c.identity.rhoBulk <= b.value.range[1];
                return (
                  <Text key={b.cite.src} span size="xs" c={inside ? "dimmed" : "orange"}>
                    {" "}{SOURCES[b.cite.src].short}: {range(b.value.range)} kg/m3, the record is {inside ? "inside" : "outside"}.
                  </Text>
                );
              })}
            </Text>
            <PanTable>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>gas</Table.Th><Table.Th>model</Table.Th>
                  <Table.Th>q_max, mol/kg</Table.Th>
                  <Table.Th>record heat, kJ/mol</Table.Th>
                  <Table.Th>book heat for the same pair</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {c.pairs.map((p) => {
                  const book = lit?.heats.find((h) => h.sorbate === p.pair.adsorbate);
                  return (
                    <Table.Tr key={p.pair.adsorbate} data-pair={`${c.identity.name}:${p.pair.adsorbate}`}>
                      <Table.Td>{p.pair.adsorbate}</Table.Td>
                      <Table.Td>{p.pair.model}</Table.Td>
                      <Table.Td>{p.pair.qMax ?? "-"}</Table.Td>
                      <Table.Td>{p.pair.dHads !== null ? (p.pair.dHads / 1000).toFixed(1) : "-"}</Table.Td>
                      <Table.Td>
                        {book
                          ? <>{(-kcalToKj(book.kcalPerMol)).toFixed(1)}<CiteMark cite={book.cite} /></>
                          : <Text span size="xs" c="dimmed">not printed</Text>}
                      </Table.Td>
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </PanTable>
            <Text size="xs" c="dimmed">
              The pair records are marked {c.pairs[0]?.pair.quality ?? "unstated"}: teaching anchors, not design data.
            </Text>
            <Group gap={6} mt={6}>
              <Button size="compact-xs" variant="default"
                onClick={() => setShown(shown === c.identity.name ? null : c.identity.name)}>
                {shown === c.identity.name ? "hide the record" : `open ${c.path}`}
              </Button>
              {cases.map((k) => (
                <Button key={k.id} size="compact-xs" variant="light"
                  onClick={() => openAppTab(caseTabSearch(k.id))}>
                  open the case {k.id.split("/").pop()}
                </Button>
              ))}
            </Group>
            {cases.map((k) => (
              <Text key={k.id} size="xs" c="dimmed">{k.id.split("/").pop()}: {k.why}.</Text>
            ))}
            {cases.length === 0 && (
              <Text size="xs" c="dimmed" data-no-case={c.identity.name}>
                No tutorial case uses this adsorbent yet; the record and its pair
                records are in the catalogue for a case to name.
              </Text>
            )}
            <Collapse in={shown === c.identity.name}>
              <Box component="pre" mt={6} p="xs" data-record-raw={c.identity.name}
                style={{ fontSize: 11, overflowX: "auto", border: `1px solid ${BORDER}`, borderRadius: 4 }}>
                {c.raw}
              </Box>
            </Collapse>
          </Box>
        );
      })}
      <Text size="xs" c="dimmed">
        The five that have no record are named in the table above and are not in the catalogue:
        {" "}{ADSORBENTS.filter((a) => a.catalogue === null).map((a) => a.label).join(", ")}.
      </Text>
    </Stack>
  );
}

// ---- The catalogue isotherms: controls, figure and worked examples ----------

const CARD = { border: `1px solid ${BORDER}`, borderRadius: 6 } as const;
const KELVIN = 273.15;

/** The choices of the controls: adsorption and regeneration temperature in
 *  deg C, the partial pressure during adsorption and at the end of
 *  regeneration in bar. */
export const T_ADS_C = [10, 25, 40, 60] as const;
export const T_REG_C = [100, 150, 200, 250, 300] as const;
export const P_HIGH_BAR = [1, 5, 10, 20] as const;
export const P_LOW_BAR = [0.01, 0.05, 0.1, 0.5] as const;

const GAS_COLORS = [
  "var(--mantine-color-blue-6)", "var(--mantine-color-orange-6)", "var(--mantine-color-teal-6)",
  "var(--mantine-color-grape-6)", "var(--mantine-color-red-6)", "var(--mantine-color-gray-6)",
] as const;

/** What the examples and the figure are evaluated at. */
interface Conditions {
  record: CatalogueAdsorbent;
  label: string;
  pairs: readonly LangmuirPair[];
  tAds: number;
  tReg: number;
  tAdsC: number;
  tRegC: number;
  pHigh: number;
  pLow: number;
}

const labelOf = (name: string): string =>
  ADSORBENTS.find((a) => a.catalogue === name)?.label ?? name;

const RECORD_NOTE = "parameters of the pair records under data/standards/parameters/adsorption/equilibria/";

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

function Choice({ label, value, values, unit, onChange, id }: {
  label: string; value: number; values: readonly number[]; unit: string;
  onChange: (v: number) => void; id: string;
}): JSX.Element {
  return (
    <Box data-choice={id}>
      <Text size="xs" fw={600}>{label}, {unit}</Text>
      <SegmentedControl size="xs" value={String(value)} aria-label={`${label}, ${unit}`}
        data={values.map((v) => String(v))} onChange={(v) => onChange(Number(v))} />
    </Box>
  );
}

function logGrid(lo: number, hi: number, n = 80): number[] {
  const a = Math.log10(lo), b = Math.log10(hi);
  return Array.from({ length: n + 1 }, (_, k) => Math.pow(10, a + ((b - a) * k) / n));
}

/** The figure of the chapter: loading against partial pressure for every gas
 *  that has a Langmuir pair record on the selected adsorbent, at the
 *  adsorption temperature (solid) and the regeneration temperature (dashed). */
function IsothermBench({ c, names, setName, setTAdsC, setTRegC, setPHigh, setPLow }: {
  c: Conditions; names: readonly string[]; setName: (v: string) => void;
  setTAdsC: (v: number) => void; setTRegC: (v: number) => void;
  setPHigh: (v: number) => void; setPLow: (v: number) => void;
}): JSX.Element {
  const grid = useMemo(() => logGrid(0.01, 20), []);
  const series = c.pairs.flatMap((l, i) => {
    const color = GAS_COLORS[i % GAS_COLORS.length]!;
    return [
      { name: `${l.adsorbate}, ${c.tAdsC} °C`, color,
        line: grid.map((p) => [p, loading(l, c.tAds, p * PA_PER_BAR)] as const),
        points: [c.pLow, c.pHigh].map((p) => [p, loading(l, c.tAds, p * PA_PER_BAR)] as const) },
      { name: `${l.adsorbate}, ${c.tRegC} °C`, color, dash: "5 4",
        line: grid.map((p) => [p, loading(l, c.tReg, p * PA_PER_BAR)] as const) },
    ];
  });
  return (
    <Box data-isotherm-bench="" p="xs" style={CARD}>
      <Box style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
        <Stack gap={8}>
          <OriginMark of="assumption" note="the five controls; the examples of the chapter follow them" />
          <Box data-choice="adsorbent">
            <Text size="xs" fw={600}>Adsorbent (catalogue record)</Text>
            <SegmentedControl size="xs" value={c.record.identity.name} aria-label="Adsorbent"
              data={names.map((n) => ({ value: n, label: labelOf(n) }))} onChange={setName} />
          </Box>
          <Choice id="tAds" label="Adsorption temperature" unit="°C" value={c.tAdsC} values={T_ADS_C} onChange={setTAdsC} />
          <Choice id="tReg" label="Regeneration temperature" unit="°C" value={c.tRegC} values={T_REG_C} onChange={setTRegC} />
          <Choice id="pHigh" label="Partial pressure during adsorption" unit="bar" value={c.pHigh} values={P_HIGH_BAR} onChange={setPHigh} />
          <Choice id="pLow" label="Partial pressure after regeneration" unit="bar" value={c.pLow} values={P_LOW_BAR} onChange={setPLow} />
          <PanelNote>
            Packed bulk density of the record: {c.record.identity.rhoBulk} kg/m3.
            Gases with a Langmuir pair record: {c.pairs.map((l) => l.adsorbate).join(", ")}.
          </PanelNote>
        </Stack>
        <Box style={{ minWidth: 0 }}>
          <OriginMark of={["page", "reference"]} note={RECORD_NOTE}
            arithmetic="q = q_max b p/(1 + b p), b(T) = b_298 exp(-dH_ads/R (1/T - 1/tRef)), pure gas" />
          <XYPlot series={series} xlog yZero={false}
            xLabel="partial pressure p, bar (logarithmic)"
            yLabel="loading q, mol/kg"
            ariaLabel={`Pure-gas Langmuir isotherms on ${c.label} at ${c.tAdsC} and ${c.tRegC} degrees Celsius`} />
          <Text size="xs" c="dimmed">
            Pure-gas isotherms on {c.label}: solid at {c.tAdsC} °C ({fmt(c.tAds, 5)} K), dashed
            at {c.tRegC} °C ({fmt(c.tReg, 5)} K). The points are the two partial pressures of the
            pressure swing, {c.pLow} and {c.pHigh} bar.
          </Text>
        </Box>
      </Box>
    </Box>
  );
}

/** A selectivity: an integer above 100, three figures below. */
const sel = (v: number): string => (v >= 100 ? v.toFixed(0) : fmt(v, 3));

const strongest = (c: Conditions): LangmuirPair =>
  [...c.pairs].sort((x, y) => henrySlopePerBar(y, c.tAds) - henrySlopePerBar(x, c.tAds))[0]!;
const weakest = (c: Conditions): LangmuirPair =>
  [...c.pairs].sort((x, y) => henrySlopePerBar(x, c.tAds) - henrySlopePerBar(y, c.tAds))[0]!;

function OpeningNumber({ c }: { c: Conditions }): JSX.Element {
  const s = strongest(c), w = weakest(c);
  return (
    <Group gap={8} wrap="wrap" align="center" data-opening-number="">
      <Text size="sm">
        On {c.label} at {c.tAdsC} °C the pair records give an equilibrium selectivity
        of {s.adsorbate} over {w.adsorbate} of {sel(equilibriumSelectivity(s, w, c.tAds))}.
      </Text>
      <OriginMark of={["page", "reference"]} note={RECORD_NOTE}
        arithmetic="selectivity = (q_max b)_i / (q_max b)_j at the adsorption temperature" />
    </Group>
  );
}

/** Example 1: the affinity and the pure-gas loading of every gas. */
function ExampleAffinity({ c }: { c: Conditions }): JSX.Element {
  const s = strongest(c);
  return (
    <Example n={1} title="Affinity and pure-gas loading at the adsorption temperature">
      <OriginMark of={["page", "reference"]} note={RECORD_NOTE}
        arithmetic="b(T) = b_298 exp(-dH_ads/R (1/T - 1/tRef)); q = q_max b p/(1 + b p)" />
      <Text size="xs">
        {c.label}, {c.tAdsC} °C ({fmt(c.tAds, 5)} K), p = {c.pHigh} bar. For {s.adsorbate} the
        record gives b<sub>298</sub> = {s.b298} 1/bar, ΔH<sub>ads</sub> = {s.dHads} J/mol
        and T<sub>ref</sub> = {s.tRef} K, so
        b = {s.b298} × exp[{fmt(-s.dHads / R_GAS, 5)} K × (1/{fmt(c.tAds, 5)} − 1/{s.tRef}) 1/K]
        = <b data-affinity={s.adsorbate}>{fmt(affinity(s, c.tAds), 4)} 1/bar</b> and
        q = {s.qMax} × {fmt(affinity(s, c.tAds) * c.pHigh, 4)} / (1 + {fmt(affinity(s, c.tAds) * c.pHigh, 4)})
        = <b>{fmt(loading(s, c.tAds, c.pHigh * PA_PER_BAR), 4)} mol/kg</b>.
      </Text>
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>gas</Table.Th><Table.Th>q_max, mol/kg</Table.Th>
            <Table.Th>b_298, 1/bar</Table.Th><Table.Th>heat of adsorption, kJ/mol</Table.Th>
            <Table.Th>b at {c.tAdsC} °C, 1/bar</Table.Th>
            <Table.Th>q_max b, mol/(kg bar)</Table.Th>
            <Table.Th>q at {c.pHigh} bar, mol/kg</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {c.pairs.map((l) => (
            <Table.Tr key={l.adsorbate} data-ex1={l.adsorbate}>
              <Table.Td>{l.adsorbate}</Table.Td>
              <Table.Td>{l.qMax}</Table.Td>
              <Table.Td>{l.b298}</Table.Td>
              <Table.Td>{(l.dHads / 1000).toFixed(1)}</Table.Td>
              <Table.Td>{fmt(affinity(l, c.tAds), 4)}</Table.Td>
              <Table.Td>{fmt(henrySlopePerBar(l, c.tAds), 4)}</Table.Td>
              <Table.Td>{fmt(loading(l, c.tAds, c.pHigh * PA_PER_BAR), 4)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="xs" c="dimmed">
        The product q_max b is the slope of the isotherm at zero pressure. The first three
        columns are the record; the last three are this page&apos;s arithmetic.
      </Text>
    </Example>
  );
}

/** Example 2: an equimolar mixture of the gases, pure against competitive. */
function ExampleMixture({ c }: { c: Conditions }): JSX.Element {
  const each = (c.pHigh * PA_PER_BAR) / c.pairs.length;
  const partial = Object.fromEntries(c.pairs.map((l) => [l.adsorbate, each]));
  return (
    <Example n={2} title="Loading from an equimolar mixture">
      <OriginMark of={["page", "reference"]} note={RECORD_NOTE}
        arithmetic="q_i = q_max,i b_i p_i / (1 + sum_j b_j p_j), every p_j = P / (number of gases)" />
      <Text size="xs">
        An equimolar mixture of the {c.pairs.length} gases at a total pressure of {c.pHigh} bar
        and {c.tAdsC} °C: each partial pressure is {fmt(each / PA_PER_BAR, 3)} bar.
      </Text>
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>gas</Table.Th>
            <Table.Th>alone at its partial pressure, mol/kg</Table.Th>
            <Table.Th>in the mixture, mol/kg</Table.Th>
            <Table.Th>ratio</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {c.pairs.map((l) => {
            const pure = loading(l, c.tAds, each);
            const mix = competitiveLoading(c.pairs, l.adsorbate, c.tAds, partial);
            return (
              <Table.Tr key={l.adsorbate} data-ex2={l.adsorbate}>
                <Table.Td>{l.adsorbate}</Table.Td>
                <Table.Td>{fmt(pure, 4)}</Table.Td>
                <Table.Td>{fmt(mix, 4)}</Table.Td>
                <Table.Td>{fmt(mix / pure, 3)}</Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </PanTable>
      <Text size="xs" c="dimmed">
        The ratio is (1 + b_i p_i)/(1 + sum_j b_j p_j). The denominator is the same for every
        gas, so the gas of smallest affinity keeps the smallest fraction of its loading.
      </Text>
    </Example>
  );
}

/** The rate and sieving separations the cited pages name, beside Example 3. */
function CitedBases(): JSX.Element {
  const rate = cell("airSeparation", "carbonMolecularSieve")!;
  const sieve = cell("drying", "zeolite3A")!;
  const size = ADSORBENTS.find((a) => a.id === "zeolite5A")!.regeneration[0]!;
  return (
    <Stack gap={4} data-cited-bases="">
      <OriginMark of="reference" note="sentences of the cited pages" />
      <Text size="xs" data-basis="rate"><b>Rate, carbon molecular sieve.</b> {rate.why}<CiteMark cite={rate.cite} /></Text>
      <Text size="xs" data-basis="sieving"><b>Sieving, zeolite 3A.</b> {sieve.why}<CiteMark cite={sieve.cite} /></Text>
      <Text size="xs" data-basis="size"><b>Sieving, zeolite 5A.</b> {size.value}<CiteMark cite={size.cite} /></Text>
    </Stack>
  );
}

/** Example 3: equilibrium selectivity over the least adsorbed gas. */
function ExampleSelectivity({ c }: { c: Conditions }): JSX.Element {
  const w = weakest(c);
  return (
    <Example n={3} title="Equilibrium selectivity over the least adsorbed gas">
      <OriginMark of={["page", "reference"]} note={RECORD_NOTE}
        arithmetic="selectivity = (q_max b)_i / (q_max b)_j, each b at the stated temperature" />
      <Text size="xs">
        {c.label}; the gas of smallest q_max b at {c.tAdsC} °C is {w.adsorbate}.
      </Text>
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>gas i</Table.Th>
            <Table.Th>selectivity over {w.adsorbate} at {c.tAdsC} °C</Table.Th>
            <Table.Th>at {c.tRegC} °C</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {c.pairs.filter((l) => l !== w).map((l) => (
            <Table.Tr key={l.adsorbate} data-ex3={l.adsorbate}>
              <Table.Td>{l.adsorbate}</Table.Td>
              <Table.Td>{sel(equilibriumSelectivity(l, w, c.tAds))}</Table.Td>
              <Table.Td>{sel(equilibriumSelectivity(l, w, c.tReg))}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="xs" c="dimmed">
        Where the heat of adsorption of gas i is larger in magnitude than that of the reference
        gas, the selectivity falls as the temperature rises.
      </Text>
    </Example>
  );
}

/** Examples 4 and 5: the working capacity of a temperature and of a pressure swing. */
function ExampleSwing({ c, swing }: { c: Conditions; swing: "TSA" | "PSA" }): JSX.Element {
  const rho = c.record.identity.rhoBulk;
  const rows = c.pairs.map((l) => {
    const hi = loading(l, c.tAds, c.pHigh * PA_PER_BAR);
    const lo = swing === "TSA"
      ? loading(l, c.tReg, c.pHigh * PA_PER_BAR)
      : loading(l, c.tAds, c.pLow * PA_PER_BAR);
    return { l, hi, lo, dq: hi - lo };
  });
  const end = swing === "TSA" ? `${c.tRegC} °C, ${c.pHigh} bar` : `${c.tAdsC} °C, ${c.pLow} bar`;
  return (
    <Example n={swing === "TSA" ? 4 : 5}
      title={swing === "TSA" ? "Working capacity of a temperature swing" : "Working capacity of a pressure swing"}>
      <OriginMark of={["page", "reference"]} note={RECORD_NOTE}
        arithmetic={swing === "TSA"
          ? "dq = q(T_ads, p_H) - q(T_reg, p_H); per volume of bed, rho_bulk dq"
          : "dq = q(T_ads, p_H) - q(T_ads, p_L); per volume of bed, rho_bulk dq"} />
      <Text size="xs">
        {c.label}, pure gas, adsorption at {c.tAdsC} °C and {c.pHigh} bar, regeneration
        to {end}; packed bulk density {rho} kg/m3.
      </Text>
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>gas</Table.Th>
            <Table.Th>q after adsorption, mol/kg</Table.Th>
            <Table.Th>q after regeneration, mol/kg</Table.Th>
            <Table.Th>working capacity, mol/kg</Table.Th>
            <Table.Th>fraction given back</Table.Th>
            <Table.Th>per volume of bed, mol/m3</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map((r) => (
            <Table.Tr key={r.l.adsorbate} data-swing={`${swing}:${r.l.adsorbate}`}>
              <Table.Td>{r.l.adsorbate}</Table.Td>
              <Table.Td>{fmt(r.hi, 4)}</Table.Td>
              <Table.Td>{fmt(r.lo, 4)}</Table.Td>
              <Table.Td>{fmt(r.dq, 4)}</Table.Td>
              <Table.Td>{fmt(r.dq / r.hi, 3)}</Table.Td>
              <Table.Td>{fmt(rho * r.dq, 4)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
    </Example>
  );
}

export function AdsorbentSelectionTool(): JSX.Element {
  const [open, setOpen] = useState<SeparationId[]>([]);
  const cat = useMemo(() => catalogueAdsorbents(), []);
  const withPairs = useMemo(
    () => cat.filter((r) => r.pairs.some((p) => langmuirOf(p.pair) !== null)), [cat]);
  const [name, setName] = useState("zeolite13X");
  const [tAdsC, setTAdsC] = useState<number>(40);
  const [tRegC, setTRegC] = useState<number>(200);
  const [pHigh, setPHigh] = useState<number>(1);
  const [pLow, setPLow] = useState<number>(0.1);
  const record = withPairs.find((r) => r.identity.name === name) ?? withPairs[0];
  const c: Conditions | null = record
    ? {
      record, label: labelOf(record.identity.name),
      pairs: record.pairs.map((p) => langmuirOf(p.pair)).filter((l): l is LangmuirPair => l !== null),
      tAds: tAdsC + KELVIN, tReg: tRegC + KELVIN, tAdsC, tRegC, pHigh, pLow,
    }
    : null;
  const none = <Text size="sm">The catalogue holds no adsorbent with a Langmuir pair record.</Text>;
  const blocks: LessonBlock[] = [
    {
      id: "isotherms", title: "Isotherms of the catalogue adsorbents",
      pieces: [{
        kind: "bench",
        node: c
          ? <IsothermBench c={c} names={withPairs.map((r) => r.identity.name)} setName={setName}
              setTAdsC={setTAdsC} setTRegC={setTRegC} setPHigh={setPHigh} setPLow={setPLow} />
          : none,
      }],
    },
    {
      id: "classes", title: "Classes of adsorbent",
      pieces: [
        { kind: "step", n: 1 },
        { kind: "bench", node: <OriginMark of="reference" note="every value beside its page; PDF page in the tooltip" /> },
        { kind: "bench", node: <AdsorbentTable /> },
      ],
    },
    {
      id: "pores", title: "Pore size and surface polarity",
      pieces: [{ kind: "step", n: 2 }, { kind: "bench", node: <AdsorbentDetails /> }],
    },
    {
      id: "equilibrium", title: "Adsorption equilibrium",
      pieces: [
        { kind: "step", n: 3 },
        ...(c ? [
          { kind: "bench" as const, node: <ExampleAffinity c={c} /> },
          { kind: "bench" as const, node: <ExampleMixture c={c} /> },
        ] : []),
      ],
    },
    {
      id: "selectivity", title: "Selectivity",
      pieces: [
        { kind: "step", n: 4 },
        ...(c ? [{ kind: "bench" as const, node: <ExampleSelectivity c={c} /> }] : []),
        { kind: "bench", node: <CitedBases /> },
      ],
    },
    {
      id: "working-capacity", title: "Working capacity and regeneration",
      pieces: [
        { kind: "step", n: 5 },
        ...(c ? [
          { kind: "bench" as const, node: <ExampleSwing c={c} swing="TSA" /> },
          { kind: "bench" as const, node: <ExampleSwing c={c} swing="PSA" /> },
        ] : []),
      ],
    },
    {
      id: "heat", title: "Heat of adsorption and temperature rise",
      pieces: [
        { kind: "step", n: 6 },
        { kind: "bench", node: <Example n={6} title="Largest temperature rise of a bed"><HeatRise /></Example> },
      ],
    },
    {
      id: "matrix", title: "Selection by separation",
      pieces: [
        { kind: "step", n: 7 },
        { kind: "bench", node: <Matrix open={open} setOpen={setOpen} /> },
        { kind: "bench", node: <CountBars /> },
      ],
    },
    {
      id: "catalogue", title: "Catalogue records and cases",
      pieces: [{ kind: "step", n: 8 }, { kind: "bench", node: <Catalogue /> }],
    },
  ];
  const doc: LessonDoc = {
    form: "handbook",
    title: "Selection of an adsorbent",
    question: ADS_SEL_OPENING,
    openingNumber: c ? <OpeningNumber c={c} /> : undefined,
    steps: ADS_SEL_STEPS, quiz: ADS_SEL_QUIZ, limits: ADS_SEL_LIMITS,
    blocks,
  };
  return <LessonDocument tool="adsorbent-selection" doc={doc} />;
}

export default AdsorbentSelectionTool;

export type { AdsorbentId };
