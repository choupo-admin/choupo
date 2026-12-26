// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The reading of the bed at the instant shown (C705 A4), under the picture of
 *  the augmented and schematic modes: the scale of the colors, the zone in
 *  words, and the values at one height.  The height is picked with a click or a
 *  tap on the bed, or with the slider (arrow keys).  Nothing is evaluated here:
 *  readHeight and massTransferZone read the engine's profile (case/glassBed.ts).
 */
import { Group, Paper, Slider, Table, Text } from "@mantine/core";
import {
  fmtConcentration, fmtKPa, fmtLoading, fmtMillimetres, fmtRatio, fmtSeconds, readHeight, type BedPoint, type GlassBedRun,
} from "../../../case/glassBed.js";
import { OriginMark } from "../origin.js";
import { BED, NO_PROFILE_NOTE, loadingGradient, overlayAt, zoneTexts } from "./sceneParams.js";

/** The scale of the colors, the same function as the particles. */
export function LoadingLegend(): JSX.Element {
  return (
    <div data-testid="loading-legend">
      <div style={{ width: 180, maxWidth: "100%", height: 10, borderRadius: 2, background: loadingGradient() }} />
      <Group justify="space-between" style={{ width: 180, maxWidth: "100%" }} wrap="nowrap" gap={4}>
        <Text size="xs">0 clean</Text><Text size="xs">q/q*</Text><Text size="xs">1 loaded</Text>
      </Group>
    </div>
  );
}

const ROWS: readonly { label: string; value(p: BedPoint): string }[] = [
  { label: "P, pressure of the gas", value: (p) => (p.P_Pa === null ? "none in this run" : fmtKPa(p.P_Pa)) },
  { label: "c, CO2 in the gas", value: (p) => fmtConcentration(p.c_mol_m3) },
  { label: "c/c_in, over the feed", value: (p) => fmtRatio(p.cOverCin) },
  { label: "q, CO2 on the solid", value: (p) => fmtLoading(p.q_mol_kg) },
  { label: "q/q*, over the loading at the feed", value: (p) => fmtRatio(p.qOverQfeed) },
];

export interface BedReadingProps {
  beds: readonly { label?: string; run: GlassBedRun }[];
  cursor_s: number;
  zPick: number | null;
  onPick(z_m: number): void;
}

export function BedReading({ beds, cursor_s, zPick, onPick }: BedReadingProps): JSX.Element {
  const seen = beds.map((b) => ({ ...b, o: overlayAt(b.run, cursor_s) }));
  if (seen.every((b) => b.o === null))
    return <Text size="sm" mt={6} data-testid="no-profile">{NO_PROFILE_NOTE}</Text>;
  return (
    <Paper withBorder p="xs" mt={6} data-testid="bed-reading">
      <Group gap="md" align="flex-start" wrap="wrap">
        <LoadingLegend />
        <div style={{ flex: "1 1 260px" }} data-testid="zone-reading">
          {seen.map((b, i) => {
            const w = b.o && zoneTexts(b.o);
            return <Text size="xs" key={i}>{b.label ? <b>{b.label}: </b> : null}{w ? `${w.line}  ${w.front}` : NO_PROFILE_NOTE}</Text>;
          })}
        </div>
      </Group>
      <Text size="xs" mt={8}>Height read: <b data-testid="height-reading">{zPick === null ? "none picked yet" : `${fmtMillimetres(zPick)} from the inlet`}</b>, at t = {fmtSeconds(cursor_s)}.  Click or tap the bed, or move the slider.</Text>
      <Slider size="sm" mt={4} min={0} max={1000 * BED.L} step={5} value={1000 * (zPick ?? 0)} label={null} onChange={(v) => onPick(v / 1000)}
        aria-label="Height read, millimeters from the gas inlet" />
      {zPick !== null && (
        <Table withTableBorder={false} verticalSpacing={1} fz="xs" mt={4} data-testid="height-table">
          {beds.length > 1 && <Table.Thead><Table.Tr><Table.Th />{seen.map((b, i) => <Table.Th key={i}>{b.label}</Table.Th>)}</Table.Tr></Table.Thead>}
          <Table.Tbody>
            {ROWS.map((r) => (
              <Table.Tr key={r.label}><Table.Td>{r.label}</Table.Td>
                {seen.map((b, i) => <Table.Td key={i} style={{ whiteSpace: "nowrap" }}>{b.o ? r.value(readHeight(b.o.profile, zPick)) : "no profile"}</Table.Td>)}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
      <Group gap={8} mt={4}>
        <OriginMark of={["engine", "page"]} arithmetic="the straight line between two cells and two instants of the engine; the two ratios; the 0.95 and 0.05 crossings of c/c_in; L t / t_st" />
      </Group>
    </Paper>
  );
}
