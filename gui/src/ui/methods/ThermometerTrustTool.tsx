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
  "Thermometer validation and the temperature scale" (tool `thermometer-trust`),
  the second chapter on temperature: the constant-volume gas thermometer solved
  by the engine, the realisation of ITS-90, and the circularity of validating
  a measurement.  The sections' text is in thermometerTrustLesson.ts; this file
  holds the figure, the examples and the helpers the tests read.

  Every compressibility factor is an engine run of
  `props/thermo/temperature01_gas_thermometer` in the browser; the pressure
  control rewrites the case's own scan bound and the engine re-answers.  No
  physics is evaluated here: the extrapolation is a least-squares line through
  the engine's rows, and the fixed-point table is declared and marked so.

  Exports read elsewhere: TEMPERATURE_WITNESS, the declared fixed points, the
  four circles and the readers of the scan (tests/thermometerTrustTool.test.ts),
  and the quiz and step lists (tests/lessonQuiz.test.ts).  T_SUBJECT_K, the
  temperature the scan is run at, is imported from the chapter "Temperature":
  one home for the number.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Alert, Box, Group, Loader, Slider, Stack, Table, Text, Title }
  from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import { KnobField, KnobNumber } from "./knobPanel.js";
import { Tex } from "./lessonStep.js";
import { T_HOT_K, T_SILVER_K, T_SUBJECT_K } from "./WhatIsTemperatureTool.js";
import { OriginMark, type EngineRun } from "./origin.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  THERMOMETER_LIMITS, THERMOMETER_OPENING, THERMOMETER_QUIZ, THERMOMETER_STEPS,
} from "./thermometerTrustLesson.js";

export { THERMOMETER_QUIZ, THERMOMETER_STEPS } from "./thermometerTrustLesson.js";

const INK = "var(--mantine-color-dimmed)";
const TEXT = "var(--mantine-color-text)";
const GRID = "var(--mantine-color-default-border)";
const ACCENT = "var(--mantine-primary-color-filled)";
const CARD = { border: `1px solid ${GRID}`, borderRadius: 6 } as const;

/** The bundled tutorial this chapter runs in the browser. */
export const TEMPERATURE_WITNESS = "props/thermo/temperature01_gas_thermometer";
const PROPS_DICT = "system/propsDict";

/** ITS-90's own defining fixed points ABOVE the triple point of water --
 *  DECLARED, not computed here, and marked as such wherever they are shown.
 *
 *  Provenance: these are the values of the International Temperature Scale of
 *  1990 as it is universally quoted (Preston-Thomas, Metrologia 27 (1990)
 *  3-10, plus its erratum).  This repository has NOT read them back against
 *  the BIPM text, and the chapter says so. */
export const ITS90_ABOVE_WATER: readonly { what: string; T: number }[] = [
  { what: "gallium (melting)",   T: 302.9146 },
  { what: "indium (freezing)",   T: 429.7485 },
  { what: "tin (freezing)",      T: 505.078 },
  { what: "zinc (freezing)",     T: 692.677 },
  { what: "aluminium (freezing)", T: 933.473 },
  { what: "silver (freezing)",   T: 1234.93 },
  { what: "gold (freezing)",     T: 1337.33 },
  { what: "copper (freezing)",   T: 1357.77 },
];

/** The HIGHEST defining fixed point ITS-90 has.  Above it the scale is
 *  realised by radiation thermometry referred back to silver, gold or
 *  copper, which states where a calibration is traced to and not, by itself,
 *  how uncertain it is. */
export const ITS90_TOP_K = 1357.77;

/** The platinum resistance thermometer's defining interval [K]: the triple
 *  point of equilibrium hydrogen, and the freezing point of silver (the upper
 *  bound is T_SILVER_K, imported from the chapter "Temperature"). */
export const SPRT_LO_K = 13.8033;

/** Normal boiling point of liquid hydrogen as the chapter quotes it [K]. */
export const T_LH2_K = 20.39;

/** Platinum's melting point, as it is usually quoted.  It is NOT an ITS-90
 *  fixed point: it is a measurement made ON the scale, in the extrapolated
 *  radiation region. */
export const T_PT_MELT_C = 1768.3;
export const T_PT_MELT_K = T_PT_MELT_C + 273.15;

/** Where a temperature lies against the platinum resistance thermometer's interval. */
export function prtRange(T: number): "below" | "inside" | "above" {
  if (T < SPRT_LO_K) return "below";
  if (T > T_SILVER_K) return "above";
  return "inside";
}

/** Chang's four historical episodes are four CIRCLES: in each, what would
 *  justify a measurement is what the measurement was for.  Each carries the
 *  escape that was actually found. */
export const CHANG_CIRCLES: readonly {
  ch: number; title: string; circle: string; escape: string;
}[] = [
  {
    ch: 1,
    title: "Keeping the fixed points fixed",
    circle: "A thermometer is graduated between two phenomena assumed to happen always at the "
      + "same temperature.  How that was judged before any trusted thermometer existed is the "
      + "circle, and water does not cooperate: it superheats, it bumps, and its boiling "
      + "temperature moves with the vessel, the dissolved air and the pressure.  Cavendish, "
      + "around 1780: “The excess of the heat of water above the boiling point is influenced "
      + "by a great variety of circumstances.”",
    escape: "A self-improving spiral of quantification: bodily sensation first, then an ordinal "
      + "thermoscope that ranks without numbering, then a cardinal thermometer.  Each stage is "
      + "built with the previous one and ends up better than it.",
  },
  {
    ch: 2,
    title: "Spirit, air and quicksilver",
    circle: "The two-point method assumes the fluid expands uniformly with temperature.  Testing "
      + "that requires volume plotted against temperature, and temperature is unavailable until "
      + "the thermometer under test is trusted.  Chang calls this the problem of nomic "
      + "measurement and holds it general: the quantity X is wanted, only Y is observed, a law "
      + "X = f(Y) is needed, and f cannot be tested without knowing X.  Mercury, alcohol and "
      + "air thermometers disagreed, and at most one of them could be right.",
    escape: "Regnault's comparability: a real physical property has one value in a given "
      + "situation (the principle of single value), so an instrument that disagrees with itself, "
      + "or with others of its own kind, is wrong, and that is known without knowing which one "
      + "is right.  It tests thermometers while assuming nothing about the nature of heat.",
  },
  {
    ch: 3,
    title: "To go beyond",
    circle: "Extending the scale past where it was built makes the instrument itself fail: "
      + "mercury freezes, glass softens, the thermometer melts in the kiln.  The new domain has "
      + "no standard against which a new method could be checked.  Wedgwood the potter measured "
      + "his kilns by the shrinkage of clay, and clay contracts with heat, so the scale ran "
      + "backwards.",
    escape: "Convergence.  The concept in the new domain is partly built by several independent "
      + "methods being made to agree there: a standard assembled out of agreement, in place of "
      + "one method validated against a standard.",
  },
  {
    ch: 4,
    title: "Theory, measurement, and absolute temperature",
    circle: "Thomson (Kelvin) built a temperature that refers to no substance whatsoever.  "
      + "Connecting that abstraction to any actual apparatus needs a theory, and testing the "
      + "theory needs temperature measurements, which need the connection.",
    escape: "Iteration on an admitted guess: the unjustified hypothesis is assumed provisionally, "
      + "used, and the results correct the assumption it started from.  Peirce's observation, "
      + "which Chang quotes: reasoning “not only corrects its conclusions, it even corrects "
      + "its premisses.”",
  },
];

/** The book, cited once, in one place. */
export const CHANG_CITATION =
  "Hasok Chang, Inventing Temperature: Measurement and Scientific Progress "
  + "(Oxford University Press, 2004; Oxford Studies in the Philosophy of "
  + "Science)";

/** One row of the scan the engine writes. */
export interface ZRow { P: number; Z: number }

/** Read the engine's own CSV.  Header equality, not a prefix test: a drifted
 *  header must refuse rather than be read positionally and mis-columned. */
export function readZScan(csv: string): ZRow[] {
  const lines = csv.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const head = lines[0]!.split(",").map((s) => s.trim());
  const iP = head.indexOf("P"), iZ = head.indexOf("Z");
  if (iP < 0 || iZ < 0) return [];
  const out: ZRow[] = [];
  for (let i = 1; i < lines.length; ++i) {
    const c = lines[i]!.split(",");
    const P = Number(c[iP]), Z = Number(c[iZ]);
    if (Number.isFinite(P) && Number.isFinite(Z)) out.push({ P, Z });
  }
  return out;
}

/** The worst departure from ideality on a scan, as a percentage.  Derived from
 *  the engine's own rows and never from a formula here. */
export function worstDeparturePct(rows: readonly ZRow[]): number | null {
  let worst = 0, seen = false;
  for (const r of rows) {
    const d = Math.abs(r.Z - 1) * 100;
    if (d > worst) worst = d;
    seen = true;
  }
  return seen ? worst : null;
}

/** The same departure in kelvin: what the idealised gas thermometer would
 *  misread by.  The reading is Z.T, so the error is (Z - 1).T on a number the
 *  engine already published.  Signed: above the Boyle temperature Z > 1 and
 *  the reading is high, below it Z < 1 and the reading is low. */
export function worstReadingErrorK(
  rows: readonly ZRow[], T_true: number,
): number | null {
  let worst = 0, seen = false;
  for (const r of rows) {
    const e = (r.Z - 1) * T_true;
    if (Math.abs(e) > Math.abs(worst)) worst = e;
    seen = true;
  }
  return seen ? worst : null;
}

/** The line fitted to the engine's rows of Z against P by least squares, and
 *  its intercept at P = 0 read as a temperature: the extrapolated reading of
 *  an idealised gas thermometer that took the readings y_i = Z_i T.  Null
 *  for fewer than two rows or a scan at a single pressure. */
export function zeroPressureReading(
  rows: readonly ZRow[], T: number,
): { T_fit: number; slope_K_per_Pa: number; Z0: number } | null {
  const n = rows.length;
  if (n < 2) return null;
  const Pm = rows.reduce((s, r) => s + r.P, 0) / n;
  const Ym = rows.reduce((s, r) => s + r.Z * T, 0) / n;
  let sxy = 0, sxx = 0;
  for (const r of rows) {
    sxy += (r.P - Pm) * (r.Z * T - Ym);
    sxx += (r.P - Pm) * (r.P - Pm);
  }
  if (!(sxx > 0)) return null;
  const m = sxy / sxx;
  const T_fit = Ym - m * Pm;
  return { T_fit, slope_K_per_Pa: m, Z0: T_fit / T };
}

/** Readings of instruments that share a calibration reference.  Returns the
 *  readings, their spread and the offset of their mean from the true value. */
export function sharedReference(
  T: number, e: number, own: readonly number[],
): { readings: number[]; spread: number; meanOffset: number } {
  const readings = own.map((x) => T + e + x);
  const spread = readings.length === 0 ? 0 : Math.max(...readings) - Math.min(...readings);
  const mean = readings.length === 0 ? T : readings.reduce((s, r) => s + r, 0) / readings.length;
  return { readings, spread, meanOffset: mean - T };
}

const fx = (v: number | null | undefined, d: number): string =>
  v !== null && v !== undefined && Number.isFinite(v) ? v.toFixed(d) : "…";

// ---- the plot ---------------------------------------------------------------

const PW = 640, PH = 300, ML = 62, MR = 18, MT = 16, MB = 44;

function ZPlot({ rows, fit }: { rows: readonly ZRow[]; fit: { Z0: number; slope: number } | null }): JSX.Element {
  if (rows.length < 2) {
    return (
      <svg viewBox={`0 0 ${PW} ${PH}`} width="100%" role="img"
        aria-label="compressibility factor against pressure, not yet solved">
        <text x={PW / 2} y={PH / 2} textAnchor="middle" fontSize={12} fill={INK}>
          solving…
        </text>
      </svg>
    );
  }
  const pMax = Math.max(...rows.map((r) => r.P));
  const zFit = fit ? [fit.Z0, fit.Z0 + fit.slope * pMax] : [];
  const zLo = Math.min(1, ...rows.map((r) => r.Z), ...zFit);
  const zHi = Math.max(1, ...rows.map((r) => r.Z), ...zFit);
  const pad = Math.max(1e-4, (zHi - zLo) * 0.18);
  const y0 = zLo - pad, y1 = zHi + pad;
  const X = (p: number) => ML + (p / pMax) * (PW - ML - MR);
  const Y = (z: number) => MT + (1 - (z - y0) / (y1 - y0)) * (PH - MT - MB);
  const path = rows.map((r, i) => `${i ? "L" : "M"}${X(r.P)},${Y(r.Z)}`).join(" ");

  return (
    <svg viewBox={`0 0 ${PW} ${PH}`} width="100%" role="img" data-z-plot=""
      aria-label={"Compressibility factor Z of nitrogen against pressure at "
        + T_SUBJECT_K + " kelvin, computed by the engine; the dashed line marks "
        + "Z = 1, the ideal gas, which the curve approaches only as the "
        + "pressure goes to zero; the dotted line is the least-squares line through "
        + "the points, extrapolated to zero pressure"}>
      <line x1={ML} y1={Y(1)} x2={PW - MR} y2={Y(1)} stroke={GRID}
        strokeWidth={1.4} strokeDasharray="5 4" />
      <text x={PW - MR} y={Y(1) - 6} textAnchor="end" fontSize={10} fill={INK}>
        Z = 1, the ideal gas
      </text>
      {fit && (
        <line x1={X(0)} y1={Y(fit.Z0)} x2={X(pMax)} y2={Y(fit.Z0 + fit.slope * pMax)}
          stroke={INK} strokeWidth={1.4} strokeDasharray="2 3" />
      )}
      <path d={path} fill="none" stroke={ACCENT} strokeWidth={2} />
      <circle cx={X(rows[0]!.P)} cy={Y(rows[0]!.Z)} r={3.5} fill={ACCENT} />
      <line x1={ML} y1={MT} x2={ML} y2={PH - MB} stroke={TEXT} strokeWidth={1} />
      <line x1={ML} y1={PH - MB} x2={PW - MR} y2={PH - MB} stroke={TEXT}
        strokeWidth={1} />
      <text x={ML} y={PH - MB + 16} textAnchor="middle" fontSize={10} fill={INK}>0</text>
      <text x={PW - MR} y={PH - MB + 16} textAnchor="end" fontSize={10} fill={INK}>
        {(pMax / 1e6).toFixed(2)} MPa
      </text>
      <text x={(ML + PW - MR) / 2} y={PH - 8} textAnchor="middle" fontSize={11}
        fill={TEXT}>pressure of the reading, P</text>
      <text x={16} y={(MT + PH - MB) / 2} fontSize={11} fill={TEXT}
        transform={`rotate(-90 16 ${(MT + PH - MB) / 2})`}
        textAnchor="middle">Z = Pv / RT</text>
      <text x={ML - 6} y={Y(zHi) + 4} textAnchor="end" fontSize={10} fill={INK}>
        {zHi.toFixed(4)}
      </text>
    </svg>
  );
}

function M({ t }: { t: string }): JSX.Element {
  return <Tex src={t} mode="inline" />;
}

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

function Fixed(): JSX.Element {
  return (
    <Box style={{ overflowX: "auto" }} data-fixed-points="">
      <OriginMark of="reference"
        note="ITS-90's defining fixed points above the triple point of water, as the scale's text is universally quoted (Preston-Thomas, Metrologia 27 (1990) 3–10); declared, not read back here against the BIPM text" />
      <Table withTableBorder withColumnBorders fz="xs">
        <Table.Thead><Table.Tr>
          <Table.Th>T, K</Table.Th><Table.Th>fixed point</Table.Th><Table.Th>t, °C</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {ITS90_ABOVE_WATER.map((f) => (
            <Table.Tr key={f.what}>
              <Table.Td>{f.T.toFixed(4)}</Table.Td>
              <Table.Td>{f.what}</Table.Td>
              <Table.Td>{(f.T - 273.15).toFixed(2)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Box>
  );
}

function Circles(): JSX.Element {
  return (
    <Stack gap={8} data-chang-circles="">
      <OriginMark of="reference"
        note={`${CHANG_CITATION}; the circles and escapes are Chang's, compressed`} />
      {CHANG_CIRCLES.map((c) => (
        <Box key={c.ch} px="sm" py={8} style={{ borderLeft: `3px solid ${ACCENT}` }}>
          <Text size="sm" fw={700}>Circle {c.ch}. {c.title}</Text>
          <Text size="sm" mt={4}>{c.circle}</Text>
          <Text size="sm" mt={6}>Escape: {c.escape}</Text>
        </Box>
      ))}
    </Stack>
  );
}

// ---- the chapter --------------------------------------------------------------

export function ThermometerTrustTool(): JSX.Element {
  const [pMaxMPa, setPMaxMPa] = useState(5);
  const [eRef, setERef] = useState(0.4);      // K, common calibration error
  const [e1, setE1] = useState(0.01);         // K, individual error of sensor 1
  const [e2, setE2] = useState(-0.01);        // K, individual error of sensor 2

  //  `occurrence` IS 1-BASED (methodRun's `locate`).
  const overrides = useMemo(() => [{
    file: PROPS_DICT, key: "to", value: pMaxMPa * 1e6,
    occurrence: 1,
  }], [pMaxMPa]);

  const run = useMethodRun(TEMPERATURE_WITNESS, overrides,
    String(pMaxMPa), "choupoProps");
  const rows = useMemo(
    () => readZScan(run.result?.csvFiles?.["gasThermometer.csv"] ?? ""),
    [run.result]);
  const worst = worstDeparturePct(rows);
  const errK = worstReadingErrorK(rows, T_SUBJECT_K);
  const fit = zeroPressureReading(rows, T_SUBJECT_K);
  const last = rows.length > 0 ? rows[rows.length - 1]! : null;
  const live: EngineRun = { mode: "live", case: TEMPERATURE_WITNESS, busy: run.busy, runKey: String(pMaxMPa) };
  const num = (v: number, fallback: number) => (Number.isFinite(v) ? v : fallback);

  const figure = (
    <Box data-z-bench="">
      <Text size="sm" data-chart-caption="">
        Compressibility factor of nitrogen at {T_SUBJECT_K} K against pressure, from the engine.
        Dashed: Z = 1.  Dotted: least-squares line through the points, extrapolated to P = 0.
      </Text>
      <KnobField label="upper pressure of the scan">
        <Group gap={10} wrap="nowrap" align="center">
          <Slider flex={1} min={0.1} max={20} step={0.1} value={pMaxMPa}
            onChange={setPMaxMPa}
            label={(v) => `${v.toFixed(1)} MPa`} />
          {run.busy && <Loader size="xs" />}
        </Group>
      </KnobField>
      <ZPlot rows={rows} fit={fit ? { Z0: fit.Z0, slope: fit.slope_K_per_Pa / T_SUBJECT_K } : null} />
      <OriginMark of={["engine", "page"]} run={live}
        note={`${rows.length} points of the scan of ${TEMPERATURE_WITNESS} (choupoProps); the dotted line is the least-squares fit of this chapter`} />
      {run.err && (
        <Alert color="red" variant="light" title="Engine run error">
          <Text size="xs">{run.err}</Text>
        </Alert>
      )}
    </Box>
  );

  const example1 = (
    <Example n={1} title="Error of the idealised reading at the top of the scan">
      <OriginMark of={["engine", "page"]} run={live}
        arithmetic="ΔT = (Z − 1)·T over the rows of the scan; the largest in magnitude is shown"
        note="Z from the engine at the case's temperature; the product with T is the chapter's" />
      {worst !== null && errK !== null && last !== null ? (
        <Text size="sm" data-reading-result="">
          At T = {T_SUBJECT_K} K the scan ends at P = {fx(last.P / 1e6, 2)} MPa with
          Z = {fx(last.Z, 5)}.  The largest departure of the scan from the ideal gas is
          {" "}{fx(worst, 3)} % of Z, and an idealised thermometer reading Pv/R there would give
          T_reading = Z·T = {fx(T_SUBJECT_K + errK, 2)} K, an error of {errK > 0 ? "+" : ""}{fx(errK, 2)} K.
          The error is positive where Z &gt; 1 and negative where Z &lt; 1, and it tends to
          zero with the pressure.
        </Text>
      ) : (
        <Text size="sm" c="dimmed" data-reading-result="">The engine's scan is being solved.</Text>
      )}
    </Example>
  );

  const example2 = (
    <Example n={2} title="Reading extrapolated to zero pressure">
      <OriginMark of={["engine", "page"]} run={live}
        arithmetic="least-squares line y = Z·T against P through the rows; T_fit = intercept at P = 0"
        note="the rows are the engine's; the fit is the chapter's arithmetic" />
      {fit !== null ? (
        <Text size="sm" data-fit-result="">
          The line fitted to the {rows.length} readings y = Z·T has slope
          {" "}{fx(fit.slope_K_per_Pa * 1e6, 3)} K/MPa and intercept T_fit = {fx(fit.T_fit, 4)} K at
          P = 0, against the case's T = {T_SUBJECT_K} K: a difference of
          {" "}{fx((fit.T_fit - T_SUBJECT_K) * 1000, 1)} mK.  The scan reaches
          {" "}{last !== null ? fx(last.P / 1e6, 2) : "…"} MPa, where Z is curved, and the
          intercept moves away from T as the upper pressure rises.
        </Text>
      ) : (
        <Text size="sm" c="dimmed" data-fit-result="">The engine's scan is being solved.</Text>
      )}
    </Example>
  );

  const hot = (name: string, T: number, src: string) => ({ name, T, src });
  const temps = [
    hot("normal boiling point of liquid hydrogen", T_LH2_K, "quoted in the section"),
    hot("temperature of the scan above", T_SUBJECT_K, "chapter “Temperature”"),
    hot("silver freezing point", T_SILVER_K, "upper bound of the interval"),
    hot("furnace reading of the chapter “Temperature”", T_HOT_K, "chapter “Temperature”"),
    hot("melting point of platinum, as quoted", T_PT_MELT_K, "1768.3 °C"),
  ];
  const where = { below: "below the interval", inside: "inside the interval", above: "above the interval" } as const;
  const example3 = (
    <Example n={3} title="Position of process temperatures against the platinum resistance interval">
      <OriginMark of={["page", "reference", "assumption"]}
        arithmetic={`interval ${SPRT_LO_K} K to ${T_SILVER_K} K; each temperature is compared with the two bounds`}
        note="declared bounds of ITS-90; the temperatures are those named in the table" />
      <Table withTableBorder withColumnBorders fz="xs" data-prt-range="">
        <Table.Thead><Table.Tr>
          <Table.Th>temperature</Table.Th><Table.Th>T, K</Table.Th><Table.Th>against {SPRT_LO_K} K to {T_SILVER_K} K</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {temps.map((t) => (
            <Table.Tr key={t.name}>
              <Table.Td>{t.name}</Table.Td><Table.Td>{fx(t.T, 2)}</Table.Td><Table.Td>{where[prtRange(t.T)]}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Example>
  );

  const example4 = (
    <Example n={4} title="Distance of the platinum melting point above the highest fixed point">
      <OriginMark of={["page", "reference"]}
        arithmetic="T = 1768.3 + 273.15 K; T − T_Cu"
        note="the quoted melting point and the copper point, both declared, not computed" />
      <Text size="sm" data-pt-result="">
        The quoted {T_PT_MELT_C} °C is {fx(T_PT_MELT_K, 2)} K.  The copper point is
        {" "}{ITS90_TOP_K} K, so the quoted melting point lies {fx(T_PT_MELT_K - ITS90_TOP_K, 2)} K
        above the highest defining fixed point, in the region the scale realises by radiation
        thermometry.  No uncertainty is attached to the figure here.
      </Text>
    </Example>
  );

  const sr = sharedReference(T_SUBJECT_K, eRef, [e1, e2]);
  const example5 = (
    <Example n={5} title="Two instruments with a common calibration error">
      <OriginMark of={["page", "assumption"]}
        arithmetic="T_i = T + e + ε_i;  s = max T_i − min T_i;  mean offset = mean(T_i) − T"
        assumed="the common error of the reference and the individual errors of the two instruments"
        note="arithmetic on assumed errors, at the case's temperature" />
      <Group gap={8} wrap="wrap" align="flex-end">
        <KnobNumber label="common reference error e (K)" value={eRef} step={0.05} decimals={3} onChange={(v) => setERef(num(v, eRef))} />
        <KnobNumber label="individual error of instrument 1 (K)" value={e1} step={0.005} decimals={3} onChange={(v) => setE1(num(v, e1))} />
        <KnobNumber label="individual error of instrument 2 (K)" value={e2} step={0.005} decimals={3} onChange={(v) => setE2(num(v, e2))} />
      </Group>
      <Text size="sm" data-shared-result="">
        At T = {T_SUBJECT_K} K the instruments read {fx(sr.readings[0], 3)} K and
        {" "}{fx(sr.readings[1], 3)} K.  Their spread is s = {fx(sr.spread, 3)} K, which the
        comparison sees.  The mean of the readings is {fx(sr.meanOffset, 3)} K from the true value,
        which the spread does not show: the common error e = {fx(eRef, 3)} K moves both readings
        equally.  Agreement states consistency; a comparison that does not share the reference is
        needed to expose e.
      </Text>
    </Example>
  );

  // ---- the sections ---------------------------------------------------------
  const bench = (node: ReactNode): Piece => ({ kind: "bench", node });
  const title = (n: number): string => THERMOMETER_STEPS.find((s) => s.n === n)!.title;
  const blocks: LessonBlock[] = [
    { id: "gas-thermometer", title: title(1),
      pieces: [bench(figure), { kind: "step", n: 1 }, bench(example1)] },
    { id: "extrapolation", title: title(2), pieces: [{ kind: "step", n: 2 }, bench(example2)] },
    { id: "its90", title: title(3), pieces: [{ kind: "step", n: 3 }, bench(<Fixed />)] },
    { id: "prt-range", title: title(4), pieces: [{ kind: "step", n: 4 }, bench(example3)] },
    { id: "above-copper", title: title(5), pieces: [{ kind: "step", n: 5 }, bench(example4)] },
    { id: "comparability", title: title(6), pieces: [{ kind: "step", n: 6 }, bench(example5)] },
    { id: "circularity", title: title(7), pieces: [{ kind: "step", n: 7 }, bench(<Circles />)] },
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Thermometer validation and the temperature scale",
    question: THERMOMETER_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {last !== null
            ? <>Nitrogen at {T_SUBJECT_K} K, scan to {fx(last.P / 1e6, 1)} MPa: Z = {fx(last.Z, 5)} at the upper end,
              <M t="T_{\mathrm{reading}} = Z\,T" /> = {fx(last.Z * T_SUBJECT_K, 2)} K.</>
            : <>Nitrogen at {T_SUBJECT_K} K: the engine's scan is being solved.</>}
        </Text>
        <OriginMark of={["engine", "page"]} run={live} />
      </Group>
    ),
    steps: THERMOMETER_STEPS,
    quiz: THERMOMETER_QUIZ,
    limits: THERMOMETER_LIMITS,
    blocks,
  };
  return <LessonDocument tool="thermometer-trust" doc={doc} />;
}

export default ThermometerTrustTool;
