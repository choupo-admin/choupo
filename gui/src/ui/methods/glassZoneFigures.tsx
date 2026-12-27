// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  Where the zone is, against time: the recorded reading of the section "Where
 *  the front is" of the glass adsorption column (C705 A4), and the numbers that
 *  its table and Problem 4 read.
 *
 *  The rows (glassZoneRecorded.json, written by bin/curate/c705_profile_rows.py
 *  from two native runs of the case the page runs) are the positions at which
 *  c/c_in is 0.95 and 0.05, read on the engine's profiles by the page's own rule;
 *  gui/tests/glassBedProfile.test.ts holds them to massTransferZone.  Lengths,
 *  velocities and L / t_st are the page's subtractions and divisions.
 */
import { Box, Table } from "@mantine/core";
import { GLASS_BED_LENGTH_M, fmtFrontSpeed, fmtMillimetres, fmtSeconds, packingById, type PackingId } from "../../case/glassBed.js";
import { COLD, DIM, Frame, HEAT, INK, Key, Panels, T, wide } from "./figureMarks.js";
import RECORDED from "./glassZoneRecorded.json";

/** t in s; where c/c_in is 0.95 (trailing edge) and 0.05 (leading edge), m from the inlet; null where no two cells bracket the level. */
export type ZoneRow = readonly [t: number, trailing: number | null, leading: number | null];
export interface ZoneBed { id: PackingId; t5: number; t95: number; tst: number; rows: readonly ZoneRow[]; mesh: { nCells: number; t: number; zone: readonly [number, number] } }
export const ZONE_BEDS = RECORDED.beds as unknown as readonly ZoneBed[];
export const ZONE_CASE: string = RECORDED.case;
/** The two instants at which the page reads the velocities: both edges are inside the bed at both. */
export const ZONE_T = [1136, 2272] as const;

const L = GLASS_BED_LENGTH_M;
const FRONT = "var(--mantine-color-pink-6)";
export const zoneBed = (id: PackingId): ZoneBed => {
  const b = ZONE_BEDS.find((x) => x.id === id);
  if (!b) throw new Error(`no recorded zone of ${id}`);
  return b;
};

/** PAGE: what is read off two rows.  Lengths in m, velocities in m/s. */
export interface ZoneTravel {
  at: readonly [{ t: number; trailing: number; leading: number; length: number }, { t: number; trailing: number; leading: number; length: number }];
  vTrailing: number; vLeading: number;
  /** L / t_st, and the length that the outlet alone gives: L / t_st times (t_95 - t_5) */
  vFront: number; lengthFromOutlet: number;
}
export function zoneTravel(b: ZoneBed): ZoneTravel {
  const at = ZONE_T.map((t) => {
    const r = b.rows.find((x) => x[0] === t);
    if (!r || r[1] === null || r[2] === null) throw new Error(`the zone of ${b.id} is not whole at ${t} s`);
    return { t, trailing: r[1], leading: r[2], length: r[2] - r[1] };
  }) as unknown as ZoneTravel["at"];
  const dt = at[1].t - at[0].t, vFront = L / b.tst;
  return {
    at, vTrailing: (at[1].trailing - at[0].trailing) / dt, vLeading: (at[1].leading - at[0].leading) / dt,
    vFront, lengthFromOutlet: vFront * (b.t95 - b.t5),
  };
}
/** PAGE: how much shorter the zone is on the finer mesh of the record, m. */
export function meshExcess(b: ZoneBed): number {
  const r = b.rows.find((x) => x[0] === b.mesh.t)!;
  return r[2]! - r[1]! - (b.mesh.zone[1] - b.mesh.zone[0]);
}

export const ZONE_FIG = { left: 44, right: 384, top: 26, foot: 236, tMax: 4000 } as const;
const F = ZONE_FIG;
const X = (t: number): number => F.left + (t / F.tMax) * (F.right - F.left), Y = (z: number): number => F.top + (z / L) * (F.foot - F.top);
const pts = (r: readonly (readonly [number, number])[]): string => r.map(([t, z]) => `${X(t).toFixed(2)},${Y(z).toFixed(2)}`).join(" ");

function ZonePanel({ b }: { b: ZoneBed }): JSX.Element {
  const trail = b.rows.flatMap((r) => (r[1] === null ? [] : [[r[0], r[1]] as const]));
  const lead = b.rows.flatMap((r) => (r[2] === null ? [] : [[r[0], r[2]] as const]));
  const both = b.rows.filter((r) => r[1] !== null && r[2] !== null);
  const z = zoneTravel(b), mid = z.at[1];
  return (
    <svg viewBox="0 0 400 284" style={wide(460)} role="img" data-zone-panel={b.id}
      aria-label={`${packingById(b.id).label}: the zone is ${fmtMillimetres(mid.length)} long at ${fmtSeconds(mid.t)}; its leading edge reaches the outlet at ${fmtSeconds(b.t5)} and its trailing edge at ${fmtSeconds(b.t95)}`}>
      <T x={F.left} y={13} anchor="start" bold>{packingById(b.id).label}</T>
      <polygon points={pts([...both.map((r) => [r[0], r[2]!] as const), ...both.map((r) => [r[0], r[1]!] as const).reverse()])} fill={DIM} fillOpacity={0.2} />
      <line x1={X(0)} y1={Y(0)} x2={X(b.tst)} y2={Y(L)} stroke={FRONT} strokeWidth={1.8} strokeDasharray="7 4" data-front={b.tst} />
      <polyline points={pts(trail)} fill="none" stroke={HEAT} strokeWidth={2.4} data-edge="trailing" />
      <polyline points={pts(lead)} fill="none" stroke={COLD} strokeWidth={2.4} data-edge="leading" />
      <line x1={X(mid.t)} x2={X(mid.t)} y1={Y(mid.trailing)} y2={Y(mid.leading)} stroke={INK} strokeWidth={1.4} />
      <T x={X(mid.t) + 5} y={Y(mid.trailing) - 6} anchor="start" bold>{fmtMillimetres(mid.length)}</T>
      <rect x={F.left} y={F.top} width={F.right - F.left} height={F.foot - F.top} fill="none" stroke={INK} />
      {[0, 100, 200, 300, 400, 500].map((v) => <g key={v}><line x1={F.left - 4} x2={F.left} y1={Y(v / 1000)} y2={Y(v / 1000)} stroke={INK} /><T x={F.left - 7} y={Y(v / 1000) + 4} anchor="end">{v}</T></g>)}
      {[0, 1000, 2000, 3000, 4000].map((t) => <g key={t}><line x1={X(t)} x2={X(t)} y1={F.foot} y2={F.foot + 4} stroke={INK} /><T x={X(t)} y={F.foot + 17}>{t}</T></g>)}
      {([[b.t5, COLD], [b.t95, HEAT]] as const).map(([t, c]) => <circle key={t} cx={X(t)} cy={Y(L)} r={4.2} fill={c} data-outlet={t} />)}
      <T x={F.right - 4} y={F.top + 15} anchor="end" fill={DIM}>inlet at the top</T><T x={F.left + 5} y={F.foot - 6} anchor="start" fill={DIM}>outlet</T>
      <T x={F.right} y={F.foot + 34} anchor="end" fill={DIM}>time, s</T><T x={4} y={F.foot + 34} anchor="start" fill={DIM}>distance from the inlet, mm</T>
    </svg>
  );
}

export function ZoneTravelFigure({ mark }: { mark?: React.ReactNode }): JSX.Element {
  const [a, b] = [zoneTravel(ZONE_BEDS[0]!), zoneTravel(ZONE_BEDS[1]!)];
  return (
    <Frame id="zone-travel" mark={mark} caption={`The zone on its way down two beds of the same 13X, recorded.  A vertical cut through the gray band is the zone at that time: ${fmtMillimetres(a.at[1].length)} of the 4 mm beads and ${fmtMillimetres(b.at[1].length)} of the 1 mm beads at ${fmtSeconds(ZONE_T[1])}.  `
      + "The band has the slope of the pink line: the zone travels with the stoichiometric front.  In the 4 mm beads the band still opens on the way down.  The dots on the outlet are the times at which the analyzer reads 5 and 95 % of the feed; each line ends at the last cell center before the outlet, just short of its dot."}>
      <Panels>{ZONE_BEDS.map((z) => <ZonePanel key={z.id} b={z} />)}</Panels>
      <Key items={[{ color: COLD, name: "leading edge, c/c_in = 0.05" }, { color: HEAT, name: "trailing edge, c/c_in = 0.95" }, { color: FRONT, name: "stoichiometric front" }]} />
    </Frame>
  );
}

/** The recorded positions of both beds, and the reading worked for the 4 mm beads; the 1 mm column is left to Problem 4. */
export function ZoneReadingTable({ mark }: { mark?: React.ReactNode }): JSX.Element {
  const [a, b] = [ZONE_BEDS[0]!, ZONE_BEDS[1]!], za = zoneTravel(a), zb = zoneTravel(b);
  const mm1 = (v: number): string => `${(1000 * v).toFixed(1)} mm`;
  const rows: [string, string, string][] = [
    ...([0, 1] as const).flatMap((i): [string, string, string][] => [
      [`trailing edge at ${fmtSeconds(ZONE_T[i])}`, mm1(za.at[i].trailing), mm1(zb.at[i].trailing)],
      [`leading edge at ${fmtSeconds(ZONE_T[i])}`, mm1(za.at[i].leading), mm1(zb.at[i].leading)],
    ]),
    ["times t_5 and t_95 at the outlet", `${fmtSeconds(a.t5)}, ${fmtSeconds(a.t95)}`, `${fmtSeconds(b.t5)}, ${fmtSeconds(b.t95)}`],
    ["stoichiometric time t_st", fmtSeconds(a.tst), fmtSeconds(b.tst)],
    [`length of the zone at ${fmtSeconds(ZONE_T[0])} and ${fmtSeconds(ZONE_T[1])}`, `${mm1(za.at[0].length)}, ${mm1(za.at[1].length)}`, "Problem 4"],
    ["velocity of the trailing edge", fmtFrontSpeed(za.vTrailing), "Problem 4"],
    ["velocity of the leading edge", fmtFrontSpeed(za.vLeading), "Problem 4"],
    ["velocity of the stoichiometric front, L / t_st", fmtFrontSpeed(za.vFront), "Problem 4"],
    ["length from the outlet, (L / t_st) (t_95 - t_5)", mm1(za.lengthFromOutlet), "Problem 4"],
  ];
  return (
    <Box data-testid="zone-table">
      <Table withTableBorder={false} verticalSpacing={2} fz="sm">
        <Table.Thead><Table.Tr><Table.Th>from the recorded runs</Table.Th><Table.Th>4 mm beads</Table.Th><Table.Th>1 mm beads</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody>{rows.map((r) => <Table.Tr key={r[0]}>{r.map((c, i) => <Table.Td key={i}>{c}</Table.Td>)}</Table.Tr>)}</Table.Tbody>
      </Table>
      {mark}
    </Box>
  );
}
