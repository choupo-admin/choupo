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
  ReactiveFilmCard -- the bench of the step "The reacting film with a finite
  bulk concentration" of the `one-flux-many-units` chapter (C714).

  ONE engine run of the props case reactiveFilm01_testB, in the browser; the
  reader's single control is the rate constant k' of operation `testB`.  The
  numbers of the table are that run's diagnostics; the two figures draw the
  case's own sweep file (Cb = 0 and Cb = 1, Ha from 0.01 to 100).  The page's
  steps are written out under the marks (reactiveFilmData.ts).  The card is
  drawn inside the Panel of OneFluxManyUnitsTool.tsx, which carries its three
  origins (engine, page, assumption).  Nothing here
  evaluates a film: the engine publishes the end fluxes and not the profile,
  so no profile is drawn.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Alert, Box, Group, Loader, Slider, Stack, Table, Text } from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import { sig } from "../../case/oneFluxManyUnits.js";
import { Wide, XYPlot } from "./AdsorptionIsothermsTool.js";
import { OriginMark } from "./origin.js";
import {
  FIGURE_HA_MAX, FILM_INPUTS, type FilmRun, FILM_OP, FILM_WITNESS, declaredInput, filmDiag, firstNegative, fluxDirection, fluxRatio,
  kprimeOverrides, sweepBulks, sweepFor, sweepRows,
} from "./reactiveFilmData.js";

type XY = readonly [number, number];
const BLUE = "var(--mantine-color-blue-6)";
const ORANGE = "var(--mantine-color-orange-6)";
const TEXT = "var(--mantine-color-text)";

/** The diagnostics the table shows, in order, with their symbol and unit. */
const OUTPUT_ROWS: readonly { key: string; sym: string; unit: string }[] = [
  { key: "delta", sym: "δ = D_A/k_L", unit: "m" },
  { key: "Ha", sym: "Ha", unit: "-" },
  { key: "a", sym: "a = Ha coth Ha", unit: "-" },
  { key: "b", sym: "b = Ha/sinh Ha", unit: "-" },
  { key: "aMinusB", sym: "a − b", unit: "-" },
  { key: "CI", sym: "c_I", unit: "mol/m³" },
  { key: "J0", sym: "J_0", unit: "mol/(m² s)" },
  { key: "J_delta", sym: "J_δ", unit: "mol/(m² s)" },
  { key: "consumed", sym: "J_0 − J_δ", unit: "mol/(m² s)" },
  { key: "E", sym: "E = J_0/[k_L (c_I − c_b)]", unit: "-" },
  { key: "gasSideFlux", sym: "k_G (c_G,b − m_c c_I)", unit: "mol/(m² s)" },
];

export interface ReactiveFilmViewProps {
  run: FilmRun | null;
  busy: boolean;
  err: string | null;
  /** log10 of the k' the reader set */
  logK: number;
  setLogK: (v: number) => void;
  kprime: number;
}

/** The presentational part: everything it draws is a field of `run` or one of the page's steps. */
export function ReactiveFilmView({ run, busy, err, logK, setLogK, kprime }: ReactiveFilmViewProps): JSX.Element {
  const d = filmDiag(run, FILM_OP);
  const rows = sweepRows(run);
  const bulks = sweepBulks(rows);
  const shown = rows.filter((r) => r.Ha <= FIGURE_HA_MAX);
  const runKey = `${FILM_OP}:${d?.J_delta ?? "-"}`;
  const live = { mode: "live", case: FILM_WITNESS, busy, runKey } as const;
  const colour = (cb: number): string => (cb === 0 ? ORANGE : BLUE);
  return (
    <Stack gap={8} data-card="reactive-film">
        <Box>
          <Text size="sm" fw={600}>Inputs of the case (declared bench knobs, not properties of a liquid)</Text>
          <OriginMark of="assumption" note="read from the case's dictionary; k′ is the control below" />
          <Wide>
            <Table fz="xs" withTableBorder data-film-inputs="">
              <Table.Thead><Table.Tr>
                {FILM_INPUTS.map((i) => <Table.Th key={i.key}>{i.sym} / {i.unit}</Table.Th>)}
              </Table.Tr></Table.Thead>
              <Table.Tbody><Table.Tr>
                {FILM_INPUTS.map((i) => (
                  <Table.Td key={i.key}>{sig(i.key === "kprime" ? kprime : declaredInput(i.key), 4)}</Table.Td>
                ))}
              </Table.Tr></Table.Tbody>
            </Table>
          </Wide>
        </Box>
        <Box maw={520}>
          <Text size="sm">Rate constant k′ = {sig(kprime, 4)} 1/s</Text>
          <Slider min={-2} max={6} step={0.05} value={logK} onChange={setLogK} label={(v) => `k′ = ${sig(Math.pow(10, v), 3)} 1/s`}
            aria-label="rate constant k prime, log scale" />
        </Box>
        {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">the engine is running the case</Text></Group>}
        {err && <Alert color="red" variant="light" title="The run did not finish"><Text size="xs" ff="monospace">{err}</Text></Alert>}
        {d && (
          <Box>
            <Text size="sm" fw={600}>Engine output of the operation {FILM_OP}</Text>
            <OriginMark of="engine" run={live} note="the diagnostics of the operation, as printed by the run" />
            <Wide>
              <Table fz="xs" withTableBorder striped data-film-output="">
                <Table.Thead><Table.Tr><Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>unit</Table.Th></Table.Tr></Table.Thead>
                <Table.Tbody>
                  {OUTPUT_ROWS.map((r) => (
                    <Table.Tr key={r.key} data-film-row={r.key}>
                      <Table.Td>{r.sym}</Table.Td><Table.Td>{d[r.key] === undefined ? "—" : sig(d[r.key]!, 9)}</Table.Td><Table.Td>{r.unit}</Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Wide>
            <OriginMark of="page" arithmetic="J_δ / J_0 from the two fluxes above; the direction from the sign of J_δ"
              note="one ratio and one sign, the page's arithmetic on engine numbers" />
            <Text size="sm" data-film-sign="">
              J_δ / J_0 = {sig(fluxRatio(d.J0!, d.J_delta!), 4)}: the flux at the bulk edge runs {fluxDirection(d.J_delta!)}
              {d.J_delta! < 0 ? ": solute crosses the bulk edge into the film, which consumes it as well as what enters at the interface" : ""}.
            </Text>
          </Box>
        )}
        {rows.length > 0 && (
          <Box>
            <Text size="sm" fw={600}>The two fluxes against Ha, for each bulk concentration</Text>
            <OriginMark of="engine" run={live} note="the sweep file reactiveFilmSweep.csv of the case: Cb = 0 and Cb = 1 mol/m³, 41 values of Ha, the other inputs as declared" />
            <OriginMark of="page" arithmetic={`rows with Ha ≤ ${FIGURE_HA_MAX} are drawn`} note="a choice of the page's axis; the file holds Ha up to 100" />
            <XYPlot ariaLabel="film fluxes J0 (solid) and J delta (dashed) in mol per square meter per second against Ha, for the bulk concentrations of the sweep, with the case of the run"
              xLabel="Ha" yLabel="J / (mol m⁻² s⁻¹)" xlog yZero
              series={[
                ...bulks.flatMap((cb) => [
                  { name: `J_0, c_b = ${sig(cb, 3)} mol/m³`, color: colour(cb), line: sweepFor(shown, cb).map((r): XY => [r.Ha, r.J0]) },
                  { name: `J_δ, c_b = ${sig(cb, 3)} mol/m³`, color: colour(cb), dash: "5 3", line: sweepFor(shown, cb).map((r): XY => [r.Ha, r.J_delta]) },
                ]),
                ...(d ? [
                  { name: "J_0 of the run", color: TEXT, points: [[d.Ha!, d.J0!]] as XY[] },
                  { name: "J_δ of the run", color: TEXT, points: [[d.Ha!, d.J_delta!]] as XY[] },
                ] : []),
              ]} />
            <Stack gap={2} data-film-flip="">
              {bulks.map((cb) => {
                const f = firstNegative(sweepFor(rows, cb));
                return (
                  <Text size="xs" key={cb} c="dimmed">
                    c_b = {sig(cb, 3)} mol/m³: {f ? `J_δ is first negative at the sweep value Ha = ${sig(f.Ha, 4)} (J_δ = ${sig(f.J_delta, 4)} mol/(m² s))` : "J_δ is positive over the whole sweep"}.
                  </Text>
                );
              })}
            </Stack>
            <Text size="sm" fw={600} mt={6}>Enhancement of a film with a zero bulk concentration</Text>
            <OriginMark of="engine" run={live} note="column E_zeroBulk of the sweep file: a at the same Ha, the value of E when c_b = 0" />
            <XYPlot ariaLabel="E at zero bulk concentration against Ha, from the sweep file, with the Ha of the run"
              xLabel="Ha" yLabel="E (c_b = 0)" xlog ylog
              series={[
                { name: "E = a = Ha/tanh Ha (sweep file)", color: TEXT, line: sweepFor(rows, bulks[0]!).map((r): XY => [r.Ha, r.E_zeroBulk]) },
                ...(d ? [{ name: "Ha of the run", color: BLUE, points: [[d.Ha!, d.E_zeroBulk!]] as XY[] }] : []),
              ]} />
          </Box>
        )}
    </Stack>
  );
}

/** The bench: one run of the witness, k' the reader's control. */
export function ReactiveFilmCard(): JSX.Element {
  const declared = declaredInput("kprime");
  const [logK, setLogK] = useState<number>(Math.log10(declared));
  const kprime = Math.abs(logK - Math.log10(declared)) < 1e-9 ? declared : Math.pow(10, logK);
  const changed = kprime !== declared;
  const { result, err, busy } = useMethodRun(
    FILM_WITNESS, kprimeOverrides(changed ? kprime : null), changed ? String(Number(kprime.toPrecision(6))) : "declared", "choupoProps");
  return <ReactiveFilmView run={result} busy={busy} err={err} logK={logK} setLogK={setLogK} kprime={kprime} />;
}
