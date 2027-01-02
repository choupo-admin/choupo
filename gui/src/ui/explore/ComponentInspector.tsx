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
  ComponentInspector — a component as a SCIENTIFIC OBJECT.

  The credo's click convention, extended to the compound browser (Vítor,
  2026-08-11):

      single click   use this component in the current property task
      double click   inspect this component as a scientific object

  Inspection is not a task, so it is NOT a workspace — a workspace in this GUI
  answers "what am I doing" (Flowsheet, Props, Explore, Streams, …) and putting
  an object beside nine verbs would also make the student LEAVE the property
  task to look at a component.  It is a deeper view OF the selected object, so
  it is a panel; and because the ThermoML datasets, residual plots and curation
  dossiers ahead will outgrow a rail, the same component also mounts full-window
  in its own tab (?component=<name>).

  ADDRESSABLE, NOT STASHED.  exploreMccabePopOut stashes a payload because a
  computed curve cannot be re-derived without the engine.  A component record
  CAN: it is resolvable by name.  So the tab boots from the NAME in the URL and
  re-derives — which makes it bookmarkable, shareable and linkable from the
  Property Guide, and means there is no stash to expire.

  It renders `componentRecord.ts` and adds nothing: every verdict shown is the
  curation dossier's, every gap is the record's own silence.
\*---------------------------------------------------------------------------*/

import { checkText, trustRows } from "../../case/predictionErrors.js";
import { Anchor, Badge, Box, Button, Code, Collapse, Divider, Group, ScrollArea, Stack, Table, Text, Tooltip } from "@mantine/core";
import { IconAlertTriangle, IconExternalLink, IconFileText } from "@tabler/icons-react";
import { lazy, Suspense, useState } from "react";

import type { ComponentRecord, CurationVerdict } from "../../case/componentRecord.js";
import { dossierCorpusSize, dossiersFor } from "../../case/dossier.js";
import { evidenceForComponent } from "../../case/evidence.js";
import { literatureLink } from "../../state/workspaceUrl.js";

//  The user-points panel draws a Plotly figure; loaded on demand so that the
//  inspector stays importable where Plotly cannot be (node tests, SSR) and the
//  figure library is fetched only when someone opens the section.
const UserPointsPanel = lazy(() => import("./UserPointsPanel.js").then((m) => ({ default: m.UserPointsPanel })));

/** How each dossier verdict is drawn.  The GUI picks a COLOUR and a sentence;
 *  it does not pick the verdict, and it does not collapse two verdicts into one
 *  badge.  `validationRefused` in particular must keep its own cell: "you
 *  fitted everything you had, so nothing tested it" is the most valuable thing
 *  a student can read here, and it is exactly what a friendlier scheme would
 *  round off into "fitted". */
export const VERDICT: Record<CurationVerdict, { label: string; color: string; help: string }> = {
  validated: { label: "VALIDATED", color: "green",
    help: "fitted on declared evidence and tested against held-out points it never saw; the held-out error met the acceptance band declared BEFORE the fit" },
  notValidated: { label: "NOT VALIDATED", color: "red",
    help: "tested against held-out points and MISSED the acceptance band declared before the fit — a finding, not a failure to hide" },
  heldOutPerformed: { label: "HELD-OUT TESTED", color: "blue",
    help: "tested against held-out points, but no acceptance band was declared beforehand — the residuals are reported and no verdict is claimed" },
  validationRefused: { label: "NOT TESTED", color: "orange",
    help: "no independent evidence remained after fitting: everything available was used to fit, so nothing tested the result. The honest answer, not a smaller split" },
  notClaimed: { label: "no dossier", color: "gray",
    help: "no curation dossier is attached to this property, so no scientific claim has been made about it. The datum may be perfectly good — nobody has declared evidence for it" },
};

//  Exported since 2026-10-20: the Evidence view (EvidenceLens.tsx) draws the
//  same verdict beside a candidate a dossier cites -- ONE home for the colour
//  and the sentence, so the two surfaces cannot describe one verdict apart.
export function VerdictCell({ v }: { v: CurationVerdict }) {
  const s = VERDICT[v];
  return (
    <Tooltip label={s.help} withArrow multiline w={300}>
      <Badge size="xs" variant="light" color={s.color} tt="none">{s.label}</Badge>
    </Tooltip>
  );
}

export function ComponentInspector({ record, onClose }: {
  record: ComponentRecord;
  onClose?: () => void;
}) {
  const [rawOpen, setRawOpen] = useState(false);
  const [ownOpen, setOwnOpen] = useState(false);
  //  THE WALL OF FIT TEXT COLLAPSES (walk-through 2026-12-01: benzene opened on
  //  a block of orange recipe prose).  A warning keeps its first sentence on
  //  one line; the rest sits behind "details".
  const [marksOpen, setMarksOpen] = useState(false);
  //  Every dossier the CORPUS carries for this component, and how many it
  //  carries in total -- so the empty case can say "nobody curated this"
  //  rather than "the reader found nothing anywhere", which are different
  //  failures and only one of them is about the component.
  const trust = trustRows(record.raw);
  const dossiers = dossiersFor(record.name);
  const corpusSize = dossierCorpusSize();

  return (
    <Stack gap="sm" style={{ height: "100%", minHeight: 0 }}>
      <Group justify="space-between" align="baseline" wrap="nowrap">
        <Group gap={8} align="baseline">
          <Text fw={700} size="lg">{record.name}</Text>
          {record.formula && <Text c="dimmed" size="sm">{record.formula}</Text>}
        </Group>
        {onClose && <Button size="compact-xs" variant="subtle" onClick={onClose}>close</Button>}
      </Group>

      {record.marks.length > 0 && (
        <Stack gap={4}>
          {record.marks.map((m) => (
            <Group key={m.kind + m.text} gap={6} wrap="nowrap" align="flex-start">
              {m.tone === "warn" && <IconAlertTriangle size={14} style={{ marginTop: 2, flexShrink: 0 }} />}
              <Text size="xs" c={m.tone === "warn" ? "orange.6" : "dimmed"}
                lineClamp={m.text.length > 110 && !marksOpen ? 1 : undefined}
                data-testid="record-mark">{m.text}</Text>
            </Group>
          ))}
          {record.marks.some((m) => m.text.length > 110) && (
            <Button size="compact-xs" variant="subtle" color="gray" w="fit-content"
              onClick={() => setMarksOpen((o) => !o)} data-testid="record-marks-details">
              {marksOpen ? "hide details" : "details"}
            </Button>
          )}
        </Stack>
      )}

      <ScrollArea style={{ flex: 1, minHeight: 0 }}>
        <Stack gap="md">
          <Section title="IDENTITY">
            <Table fz="xs" withRowBorders={false}>
              <Table.Tbody>
                {record.identity.map((r) => (
                  <Table.Tr key={r.label}>
                    <Table.Td w={110} c="dimmed">{r.label}</Table.Td>
                    <Table.Td>
                      {r.value !== null
                        ? <Text size="xs" ff="monospace">{r.value}</Text>
                        : <Text size="xs" c="dimmed" fs="italic">— {r.gap}</Text>}
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Section>

          <Section title="PROPERTY COVERAGE">
            <Table fz="xs" withRowBorders={false}>
              <Table.Tbody>
                {record.capabilities.map((c) => (
                  <Table.Tr key={c.key}>
                    <Table.Td w={16}>
                      <Text size="sm" fw={700} c={c.present ? "green.5" : "red.5"}>
                        {c.present ? "✓" : "✗"}
                      </Text>
                    </Table.Td>
                    <Table.Td w={150}>{c.label}</Table.Td>
                    <Table.Td>
                      {c.present
                        ? <Text size="xs" ff="monospace" c="dimmed">{c.detail}</Text>
                        : <Text size="xs" c="dimmed" fs="italic">{c.unlocks}</Text>}
                    </Table.Td>
                    <Table.Td w={110} ta="right">
                      {c.present && <VerdictCell v={c.verdict} />}
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
            <Text size="xs" c="dimmed" mt={4}>
              ✓ means the record CARRIES the block — never that the numbers are
              good.  The right-hand column is the curation dossier's verdict, and
              it is the only thing here that speaks to quality.
            </Text>
          </Section>

          {record.models.length > 0 && (
            <Section title="RESOLVED MODELS">
              <Table fz="xs" withRowBorders={false}>
                <Table.Tbody>
                  {record.models.map((m) => (
                    <Table.Tr key={m.slot + m.model}>
                      <Table.Td w={180} c="dimmed">{m.slot}</Table.Td>
                      <Table.Td><Text size="xs" ff="monospace">{m.detail}</Text></Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Section>
          )}

          {trust.length > 0 && (
            <Section title="HOW FAR TO TRUST EACH VALUE">
              <Table fz="xs" withRowBorders={false} data-testid="prediction-errors">
                <Table.Tbody>
                  {trust.map((t) => (
                    <Table.Tr key={t.field}>
                      <Table.Td w={170}><Text size="xs" ff="monospace">{t.field}</Text></Table.Td>
                      <Table.Td w={90}>
                        <Badge size="xs" variant="light" color={t.kind === "measured" || t.kind === "fitted" ? "green" : "yellow"}>{t.kind}</Badge>
                      </Table.Td>
                      <Table.Td w={90}><Text size="xs">{t.confidence || "not assessed"}</Text></Table.Td>
                      <Table.Td>
                        {t.kind !== "measured" && t.kind !== "fitted" && <Text size="xs" c="dimmed">{checkText(t)}</Text>}
                        {t.sources.slice(0, 3).map((d) => (
                          <Anchor key={d} size="xs" display="block" href={`https://doi.org/${d}`} target="_blank" rel="noopener">{d}</Anchor>
                        ))}
                        {t.sources.length > 3 && (
                          <Text size="xs" c="dimmed">and {t.sources.length - 3} more in the raw record</Text>
                        )}
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
              <Text size="xs" c="dimmed" mt={4}>
                The errors are those of the method, on compounds whose measured value is known.
                The error of one predicted value stays unknown until that compound is measured.
              </Text>
            </Section>
          )}

          {record.valueOrigins.length > 0 && (
            <Section title="HOW EACH VALUE WAS PRODUCED">
              <Table fz="xs" withRowBorders={false}>
                <Table.Tbody>
                  {record.valueOrigins.map((v) => (
                    <Table.Tr key={v.field}>
                      <Table.Td w={70}><Text size="xs" ff="monospace">{v.field}</Text></Table.Td>
                      <Table.Td w={90}>
                        <Badge size="xs" variant="light"
                          color={v.origin === "measured" || v.origin === "experimental"
                                   || v.origin === "literature" ? "green" : "yellow"}>
                          {v.origin}
                        </Badge>
                      </Table.Td>
                      <Table.Td>
                        <Text size="xs" ff="monospace" c="dimmed">
                          {v.method}{v.methodVersion ? ` · ${v.methodVersion}` : ""}
                        </Text>
                        {v.inputFingerprint && (
                          <Text size="xs" c="dimmed" ff="monospace">
                            inputs {v.inputFingerprint}
                          </Text>
                        )}
                      </Table.Td>
                      <Table.Td w={130} ta="right">
                        {v.uncertaintyStatus
                          ? <Text size="xs" c={v.uncertaintyStatus === "unquantified"
                                                 ? "yellow.6" : "dimmed"}>
                              {v.uncertaintyStatus}
                            </Text>
                          : <Text size="xs" c="dimmed" fs="italic">not declared</Text>}
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
              <Text size="xs" c="dimmed" mt={4}>
                Read straight off the record&apos;s own <Code>provenance {"{}"}</Code>
                {" "}blocks — one per value that declares an <Code>origin</Code>.  A
                value produced by a correlation is not a measured one, and a
                generated component would otherwise be indistinguishable on this
                screen from a curated one.  <b>unquantified</b> is the
                record&apos;s own answer about its error, not a missing field.
              </Text>
            </Section>
          )}

          <Section title="CURATION DOSSIERS">
            {dossiers.length === 0 ? (
              <Text size="xs" c="dimmed">
                No dossier in the corpus names this component ({corpusSize}{" "}
                dossier{corpusSize === 1 ? "" : "s"} were read).  One is produced
                by <Code>bin/choupo-curate &lt;{record.name}&gt;</Code>, which
                extracts ThermoML datasets, DECLARES which are fitted and which
                are held out <i>before</i> fitting, and records the held-out
                residuals beside the acceptance band.
              </Text>
            ) : (
              <>
                <Table fz="xs" withRowBorders={false}>
                  <Table.Tbody>
                    {dossiers.map((d) => (
                      <Table.Tr key={d.casePath + d.property}>
                        <Table.Td w={150}>
                          <Text size="xs" ff="monospace">{d.property}</Text>
                          <Text size="xs" c="dimmed">{d.caseName}</Text>
                        </Table.Td>
                        <Table.Td>
                          {d.aadHeldOutPct !== null ? (
                            <Text size="xs" ff="monospace" c="dimmed">
                              held-out AAD {d.aadHeldOutPct.toPrecision(4)} %
                              {d.acceptanceMaxAADPct !== null
                                ? ` · band ${d.acceptanceMaxAADPct} % declared before the fit`
                                : " · no band was declared beforehand"}
                            </Text>
                          ) : (
                            <Text size="xs" c="dimmed" fs="italic">
                              no held-out residual recorded
                            </Text>
                          )}
                          <Text size="xs" c="dimmed">
                            {d.datasets.length} dataset(s):{" "}
                            {d.datasets.map((s) => `${s.role}${s.provenance ? ` (${s.provenance})` : ""}`).join(", ")}
                          </Text>
                        </Table.Td>
                        <Table.Td w={110} ta="right">
                          <VerdictCell v={d.verdict} />
                        </Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
                <Text size="xs" c="dimmed" mt={4}>
                  Each row is one curation run in the case named beneath its
                  property — not a property of the catalogue record.  The
                  property keys are the <b>engine&apos;s</b> and are deliberately
                  not translated into the coverage rows above: one of them
                  (<Code>binaryVLE.T_bubble</Code>) is a binary pair&apos;s
                  property and has no pure-component row to map onto.
                </Text>
              </>
            )}
          </Section>

          <Section title="MEASUREMENTS (vapor pressure)">
            <Button size="compact-xs" variant="subtle" onClick={() => setOwnOpen((v) => !v)}>
              {ownOpen ? "hide" : "load measured (T, Psat) points"}
            </Button>
            <Collapse in={ownOpen}>
              {ownOpen && (
                <Suspense fallback={<Text size="xs" c="dimmed">loading...</Text>}>
                <UserPointsPanel subject={{ kind: "component", component: record.name }}
                  candidates={[{ id: "record", label: `${record.name}: the catalogue record`,
                    dossier: dossiers.find((d) => d.property === "vapourPressure") ?? null }]}
                  claimable={evidenceForComponent(record.name)} narrow={true} />
                </Suspense>)}
            </Collapse>
          </Section>

          <Box>
            <Button size="compact-xs" variant="subtle" leftSection={<IconFileText size={13} />}
              onClick={() => setRawOpen((v) => !v)}>
              {rawOpen ? "hide" : "view"} raw record
            </Button>
            <Collapse in={rawOpen}>
              <Code block fz={10} mt={6} style={{ maxHeight: 360, overflow: "auto" }}>
                {record.raw}
              </Code>
            </Collapse>
          </Box>
        </Stack>
      </ScrollArea>

      <Group gap="xs" wrap="nowrap">
        <Button size="compact-xs" variant="light" color="accent"
          leftSection={<IconExternalLink size={13} />}
          onClick={() => window.open(
            `${window.location.pathname}?component=${encodeURIComponent(record.name)}`,
            "_blank", "noopener")}>
          open full
        </Button>
        {/*  WHO MEASURED THIS?  The Literature workspace searches the
            reader's own ThermoML mirror, and until now the only way to ask
            it about the component on screen was to retype the name there.
            A new tab at an ADDRESS, never a stash: a name is a string and
            re-derives, which is this file's own rule above.  Absent mirror
            is that panel's business -- it answers with a STATUS and the
            install command, and this button must not pretend to know.  */}
        <Tooltip label="Search the ThermoML mirror for papers measuring this compound"
          withArrow position="top">
          <Button size="compact-xs" variant="subtle" color="gray"
            leftSection={<IconFileText size={13} />}
            onClick={() => window.open(
              `${window.location.pathname}${literatureLink(record.name)}`,
              "_blank", "noopener")}>
            who measured this?
          </Button>
        </Tooltip>
      </Group>
    </Stack>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Box>
      <Text size="xs" fw={700} c="dimmed" mb={4}>{title}</Text>
      <Divider mb={6} />
      {children}
    </Box>
  );
}
