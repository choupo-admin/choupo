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
  ElectrolyteTemperatureTool -- "Where the temperature dependence of an
  electrolyte model comes from", chapter 4 of the section "Electrolyte
  activity models" (C704).

  THE TASK: show that a model reaches a temperature only as far as its data
  do: the catalogue's temperature records counted from the files, KCl at 40, 60
  and 80 C against Snipes, Manly and Ensor on Pitzer, a pair used
  outside the span its record declares, and gypsum and anhydrite, whose whole
  temperature behaviour is the solids' K(T).

  WHAT IS THE ENGINE'S.  Three `ionActivity` operations for KCl, scored by the
  engine's `gamma_AAD_pct`; one `ionActivity` grid per salt over
  temperature and one single-temperature run for the engine's validity sentence; nine `speciate` operations with `equilibrate { minerals
  ( gypsum anhydrite ); }`.  WHAT IS THE PAGE'S: three declared steps -- a
  per-cent difference of two engine values, the mean relative partial molar
  enthalpy between two temperatures (Problem 1, the integrated relation of
  section 1) and the solubility as the total minus the precipitated amount --
  and the counts of the files of the tree.
  Every panel says which is which.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, SegmentedControl, Select, Stack, Table, Text, Title } from "@mantine/core";

import { useCaseFilesRun } from "../../case/methodRun.js";
import { filesToCaseFiles } from "../../cases/tutorials.js";
import { ink } from "../../theme/inks.js";
import { R_GAS, T_25 } from "../../case/electrolyteModels.js";
import { ES_CASE_NAME, diffPct, type EsRun } from "../../case/electrolyteSection.js";
import { OriginMark } from "./origin.js";
import { TemperatureFigure } from "./ElectrolyteSolubilityFigures.js";
import {
  HEAT, HEAT_CP, SOURCES, SPAN, celsius, deviation, measuredRatio, split, topC, zeroHeatC,
} from "./electrolyteSolubilityFacts.js";
import { Frame } from "./figureMarks.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { ET_LIMITS, ET_OPENING, ET_PROBLEMS, ET_STEPS, type EtProblem } from "./electrolyteTemperatureLesson.js";
import {
  GYPSUM_PROBLEM_T_C, GYPSUM_T_C, GYPSUM_TOTAL, KCL_SOURCE, KCL_TEMPERATURES,
  WINDOW_SALTS, WINDOW_T_C, declaredSpanK, functionWindowK, gypsumCaseFiles, gypsumRow, kclCaseFiles, kclCurve, kclGamma,
  klOpName, pairSpanNote, pitzerPairCounts, slopeMolalityMax, snipesRows, windowCaseFiles, windowGamma, windowPointFiles, type GypsumRow, type WindowSalt,
} from "./electrolyteTemperatureData.js";
import { Legend, Panel, Plot, Status, Wide, fmt, pct, type SeriesStyle } from "./ElectrolyteModelsTool.js";

const GRID = "var(--mantine-color-default-border)";

const PITZER_STYLE = (): SeriesStyle => ({ key: "pitzerHMW", label: "Pitzer", color: ink("info") });

/** The recorded runs a test (or a screenshot) mounts the page with; with them given, none is started. */
export interface EtRuns {
  kcl?: EsRun; gypsum?: EsRun;
  /** Per salt id: the temperature grid. */
  window?: Readonly<Record<string, EsRun>>;
  /** Per `${salt id}|${celsius}`: the single-temperature run. */
  point?: Readonly<Record<string, EsRun>>;
}

/** The molalities the selector offers; the problems use one of the grid's other points. */
export const ET_MOLALITY_CHOICES = ["0.5", "1", "2", "3"] as const;
/** The temperatures the selector offers (every one is a point of the grid). */
export const ET_TEMPERATURE_CHOICES = ["25", "40", "60", "80", "100"] as const;
/** The Celsius temperatures the gypsum figure and table draw; the problem's state is left out of them. */
export const GYPSUM_SHOWN_T_C: readonly number[] = GYPSUM_T_C.filter((t) => t !== GYPSUM_PROBLEM_T_C);

const kelvin = (tc: number): number => tc + 273.15;
const salt = (id: string): WindowSalt => WINDOW_SALTS.find((s) => s.id === id)!;
const pairOf = (s: WindowSalt): string => `${s.cation}-${s.anion}`;
/** Ions per formula unit of CaCl2, the salt of Problem 1. */
const NU_CACL2 = 3;
const f4 = (x: number): string => x.toFixed(4);

/** The statement and the worked solution of a problem, from the engine's runs at its state;
 *  exported so a test holds the numbers. */
export function problemSolution(p: EtProblem, runs: { window: EsRun | null; gypsum: EsRun | null }):
  { statement: string; lines: string[]; error: string } | null {
  if (p.n === 3) {
    const [h, c, z] = [HEAT, HEAT_CP, zeroHeatC], k1 = (v: number): string => v.toFixed(1), minus = (v: number): string => v.toFixed(1).replace("-", "−");
    return {
      statement: `On the set Leal2025 the heat of dissolution at 25 °C is ${h.gypsum.toFixed(3)} kJ/mol for gypsum and ${h.halite.toFixed(3)} kJ/mol for halite, and the heat capacity of the reaction is ${minus(c.gypsum)} and ${minus(c.halite)} J/(mol K). `
        + "At what temperature does the constant of each solid have its maximum? Compare with the runs of the last section, and say why the solubility of gypsum has its maximum somewhat higher.",
      lines: [
        "The constant has its maximum where d ln K / dT = 0, that is where the heat of dissolution passes through zero. With a heat capacity that stays constant, T = T₀ − ΔH°(T₀)/ΔCp°.",
        `Gypsum: 25 + ${(1000 * h.gypsum).toFixed(0)}/${Math.abs(c.gypsum).toFixed(1)} = ${k1(z("gypsum"))} °C. Halite: 25 + ${(1000 * h.halite).toFixed(0)}/${Math.abs(c.halite).toFixed(1)} = ${k1(z("halite"))} °C.`,
        `The runs, on a grid of 5 °C, have the largest constants at ${topC("gypsum", "set", "logK")} and ${topC("halite", "set", "logK")} °C. The record lets the heat capacity of the ions change with temperature, which moves the maximum of halite by a few degrees.`,
        `The solubility is the root of the constant divided by the activity coefficient. The coefficient of gypsum still falls at ${topC("gypsum", "set", "logK")} °C, so the solubility rises a little longer, to ${topC("gypsum", "set", "s")} °C.`,
      ],
      error: "Taking the maximum of the solubility for the temperature at which the heat of dissolution is zero. The two agree only where the activity coefficient stands still.",
    };
  }
  if (p.n === 1)
  {
    const s = salt(p.salt);
    const g = windowGamma(runs.window, p.tc, p.m), g25 = windowGamma(runs.window, 25, p.m);
    const span = declaredSpanK(pairSpanNote(runs.window, pairOf(s)));
    const mSlopes = slopeMolalityMax(pairOf(s));
    if (!Number.isFinite(g) || !Number.isFinite(g25) || !span || mSlopes === null) return null;
    const beyond = kelvin(p.tc) - span[1];
    const ln = Math.log(g / g25), inv = 1 / kelvin(p.tc) - 1 / T_25;
    const L2 = NU_CACL2 * R_GAS * ln / inv;
    return {
      statement: `${s.label} at ${p.m} mol/kg: the engine returns γ± = ${f4(g25)} at 25 °C and ${f4(g)} at ${p.tc} °C, and says `
        + `that the record of the pair declares a span of ${span[0]} to ${span[1]} K. By how much does the coefficient change, `
        + `how far beyond the span does the hot state lie, what mean relative partial molar enthalpy of the salt does the pair of values `
        + `contain, and what does that enthalpy rest on?`,
      lines: [
        `Change: 100 × (${f4(g)} / ${f4(g25)} − 1) = ${diffPct(g, g25).toFixed(1)} %.`,
        `Distance: ${kelvin(p.tc).toFixed(2)} K − ${span[1]} K = ${beyond.toFixed(2)} K beyond the upper end of the span.`,
        `With a mean value of the enthalpy taken out of the integral of the first section, ln(γ±(T)/γ±(T₀)) = (L̄₂/(ν R)) (1/T − 1/T₀). `
          + `Here ln(${f4(g)}/${f4(g25)}) = ${ln.toFixed(4)}, 1/T − 1/T₀ = ${(1e4 * inv).toFixed(3)} × 10⁻⁴ 1/K and ν = ${NU_CACL2}, so `
          + `L̄₂ = ${NU_CACL2} × ${R_GAS.toFixed(3)} × (${ln.toFixed(4)}) / (${(1e4 * inv).toFixed(3)} × 10⁻⁴) = ${(L2 / 1000).toFixed(1)} kJ/mol.`,
        `The enthalpy is positive, so the coefficient falls on heating. It is the enthalpy the record's slopes contain, read back through the engine. `
          + `Those slopes were fitted up to ${mSlopes} mol/kg and inside the span, so at ${p.m} mol/kg and ${p.tc} °C the value is extrapolated on both sides of the window.`,
      ],
      error: "Taking the enthalpy so obtained as a measurement: two values of one model give back what its parameters contain.",
    };
  }
  const r = gypsumRow(runs.gypsum, p.tc), r25 = gypsumRow(runs.gypsum, 25);
  if (!r || !r25) return null;
  const ratio = r.solubility / r25.solubility;
  return {
    statement: `Gypsum and anhydrite are both allowed to precipitate from a solution of ${GYPSUM_TOTAL} mol/kg of calcium and `
      + `of sulfate at ${p.tc} °C. The engine leaves ${r.stable} in the vessel, with ${r.solubility.toFixed(5)} mol/kg dissolved, and `
      + `${r25.solubility.toFixed(5)} mol/kg at 25 °C. Find the ratio, say which solid is stable at each temperature, and say whether the ratio alone gives the sign of the heat of dissolution.`,
    lines: [
      `Ratio: ${r.solubility.toFixed(5)} / ${r25.solubility.toFixed(5)} = ${ratio.toFixed(3)}.`,
      r25.stable === r.stable
        ? `The same solid (${r.stable}) is stable at both temperatures, but the dissolved amount is the analytical molality, which includes the speciation, so it is not K_sp itself.`
        : `The stable solid changes from ${r25.stable} at 25 °C to ${r.stable} at ${p.tc} °C: gypsum and anhydrite are different reactions (the gypsum one carries a_w² in its activity product), so the two solubilities belong to different equilibrium constants.`,
      `d ln K / dT = ΔH° / (R T²) holds for the constant of ONE defined reaction at constant pressure. The ratio of two analytical solubilities, across a change of solid and of speciation, does not give the sign of ΔH°: it is compatible with an exothermic dissolution of anhydrite, not a proof of it. To infer a mean sign, read the anhydrite's own K at two temperatures and take the slope of ln K against 1/T.`,
      `The solubility is the total minus the precipitated amount, the page's arithmetic on the engine's n_gypsum and n_anhydrite.`,
    ],
    error: "Reading the fall of solubility as a property of the activity model: the Ca-SO4 coefficients stay at 25 °C in every run, and the change comes from the constants of the solids and the Debye-Hückel slope.",
  };
}

export function ElectrolyteTemperatureTool({ runs }: { runs?: EtRuns } = {}): JSX.Element {
  const STYLE = PITZER_STYLE();
  const [kclT, setKclT] = useState<string>("80");
  const [saltId, setSaltId] = useState<string>("CaCl2");
  const [tcPick, setTcPick] = useState<string>("60");
  const [mPick, setMPick] = useState<string>("1");
  const s = salt(saltId);
  const tc = Number(tcPick), mSel = Number(mPick);

  //  Seven runs on open; with `runs` given (a recorded fixture) none is started.
  const kclHook = useCaseFilesRun(runs ? null : () => filesToCaseFiles(ES_CASE_NAME, kclCaseFiles()), "ET|kcl", "choupoProps");
  const gypHook = useCaseFilesRun(runs ? null : () => filesToCaseFiles(ES_CASE_NAME, gypsumCaseFiles()), "ET|gypsum", "choupoProps");
  const winHooks = WINDOW_SALTS.map((x) => useCaseFilesRun(
    runs ? null : () => filesToCaseFiles(ES_CASE_NAME, windowCaseFiles(x)), `ET|win|${x.id}`, "choupoProps"));
  const pointHook = useCaseFilesRun(runs ? null : () => filesToCaseFiles(ES_CASE_NAME, windowPointFiles(s, tc)),
    `ET|pt|${s.id}|${tc}`, "choupoProps");
  const kclRun = (runs ? runs.kcl ?? null : kclHook.result) as EsRun | null;
  const gypRun = (runs ? runs.gypsum ?? null : gypHook.result) as EsRun | null;
  const winRunOf = (x: WindowSalt): EsRun | null => (runs ? runs.window?.[x.id] ?? null
    : winHooks[WINDOW_SALTS.indexOf(x)]!.result as EsRun | null);
  const winRun = winRunOf(s);
  const pointRun = (runs ? runs.point?.[`${s.id}|${tc}`] ?? null : pointHook.result) as EsRun | null;

  const counts = pitzerPairCounts();

  // ---- the anchor: AAD at every temperature --------------------------------------------------------
  const kclDiag = (t: number, key: string): number =>
    kclRun?.operationResults?.find((o) => o.name === klOpName(KCL_TEMPERATURES.find((x) => x.celsius === t)!))?.diagnostics[key] ?? NaN;
  const aad = (t: number): number => kclDiag(t, "gamma_AAD_pct");
  const nMeas = (t: number): number => kclDiag(t, "gamma_nMeas");
  const aadPts = KCL_TEMPERATURES.map((t) => [t.celsius, aad(t.celsius)] as [number, number]).filter(([, y]) => Number.isFinite(y));
  const aadFigure = (
    <Panel title="Deviation of the Pitzer record of KCl from measurement against temperature" origin={["engine", "reference"]}
      originNote="each dot is the engine's gamma_AAD_pct of one ionActivity operation scored against the measured rows of its temperature; the line joins the dots">
      <Status busy={kclHook.busy} err={kclHook.err} what="engine run in progress: three ionActivity operations" />
      <Plot aria="mean deviation of Pitzer from measured KCl against temperature" logX={false}
        x0={35} x1={85} y0={0} y1={Math.max(1, ...aadPts.map(([, y]) => y)) * 1.15} xLabel="T, °C" yLabel="mean |Δγ±| / γ±, %"
        lines={[{ style: STYLE, pts: aadPts }]} dots={{ label: "", pts: aadPts }} />
      <Text size="xs" c="dimmed">Parameters fitted at 25 °C. Measured: {KCL_SOURCE}; {fmt(nMeas(40), 0)} molalities at each temperature.</Text>
    </Panel>
  );

  // ---- section 1: no run; the catalogue counts are section 2 -----------------------------------------
  const countRows: { id: string; what: string; n: number }[] = [
    { id: "total", what: "Pitzer pair records in the catalogue", n: counts.total },
    { id: "withT", what: "carry temperature dependence of their own (slopes or a series)", n: counts.withT },
    { id: "slopes", what: "linear slopes in T (tCorrelationForm linearSlopes)", n: counts.slopes },
    { id: "series", what: "a temperature series (tCorrelationForm temperatureSeries)", n: counts.series },
    { id: "printed", what: "the printed Silvester-Pitzer functions (tCorrelationForm silvesterPitzer1977)", n: counts.printed },
    { id: "withSpan", what: "declare the temperature span of their data", n: counts.withSpan },
    { id: "slopesNoSpan", what: "carry linear slopes and declare no span", n: counts.slopesNoSpan },
  ];
  const countTable = (
    <Panel title="What the catalogue declares about temperature" origin="reference"
      originNote="each count is made when the page is built, by reading every file of data/standards/parameters/Pitzer/pairs; none is typed in the page">
      <Wide>
        <Table fz="xs" striped withTableBorder style={{ minWidth: 420 }}>
          <Table.Thead><Table.Tr><Table.Th>records</Table.Th><Table.Th>count</Table.Th><Table.Th>of the catalogue</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {countRows.map((r) => (
              <Table.Tr key={r.id} data-count-row={r.id}>
                <Table.Td>{r.what}</Table.Td><Table.Td>{r.n}</Table.Td>
                <Table.Td>{r.id === "total" ? "—" : pct(100 * r.n / counts.total, 1).replace("+", "")}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Wide>
    </Panel>
  );

  // ---- section 3: the AAD table and the per-point table ---------------------------------------------------
  const kt = KCL_TEMPERATURES.find((x) => String(x.celsius) === kclT)!;
  const measured = snipesRows(kt);
  const curve = kclCurve(kclRun, kt);
  const ys = [...curve.map(([, y]) => y), ...measured.map((r) => r.gamma)];
  const kclPitzerNotes = (kclRun?.advisories ?? []).filter((a) => a.category === "validity" && a.locus.includes("'K-Cl'"));
  const aadTable = (
    <Panel title="Mean deviation from the measured KCl at each temperature" origin={["engine", "reference"]}
      originNote="gamma_AAD_pct is the engine's own diagnostic of each ionActivity operation, scored on the rows of the measured table">
      <Wide>
        <Table fz="xs" striped withTableBorder style={{ minWidth: 300 }}>
          <Table.Thead><Table.Tr>
            <Table.Th>T, °C</Table.Th><Table.Th>rows</Table.Th><Table.Th>Pitzer, %</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {KCL_TEMPERATURES.map((t) => (
              <Table.Tr key={t.celsius} data-aad-row={t.celsius}>
                <Table.Td>{t.celsius}</Table.Td><Table.Td>{fmt(nMeas(t.celsius), 0)}</Table.Td>
                <Table.Td>{fmt(aad(t.celsius), 2)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="sm" data-pitzer-kcl-notes={kclPitzerNotes.length}>
        {kclPitzerNotes.length === 0
          ? "The engine printed no validity sentence for the Pitzer K-Cl record in these runs, at any of the three temperatures."
          : `The engine printed ${kclPitzerNotes.length} validity sentence(s) for the Pitzer K-Cl record in these runs.`}
        {" "}The record carries linear slopes in T and no declared temperature range.
      </Text>
    </Panel>
  );
  const pointTable = (
    <Panel title={`KCl at ${kt.celsius} °C: the measured rows and Pitzer`} origin={["engine", "reference", "page"]}
      originNote="the curve and the gamma values are engine runs; the dots and the measured column are the transcribed table of the tree; each difference is the page's arithmetic, 100 (model / measured − 1)">
      <Box>
        <Text size="xs" mb={2}>temperature of the measured table</Text>
        <SegmentedControl data={KCL_TEMPERATURES.map((t) => ({ value: String(t.celsius), label: `${t.celsius} °C` }))}
          value={kclT} onChange={setKclT} />
      </Box>
      <Plot aria="activity coefficient of KCl against molality at the chosen temperature" logX={false} x0={0.5} x1={4.5}
        y0={Math.min(...ys) - 0.02} y1={Math.max(...ys) + 0.02} xLabel="m, mol/kg" yLabel="γ±"
        lines={[{ style: STYLE, pts: curve }]} dots={{ label: "measured", pts: measured.map((r) => [r.m, r.gamma] as [number, number]) }} />
      <Legend items={[STYLE]} dotLabel="measured" />
      <Wide>
        <Table fz="xs" striped withTableBorder style={{ minWidth: 360 }}>
          <Table.Thead><Table.Tr>
            <Table.Th>m, mol/kg</Table.Th><Table.Th>measured γ±</Table.Th><Table.Th>Pitzer γ± (difference)</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {measured.map((r) => {
              const g = kclGamma(kclRun, kt, r.m);
              return (
                <Table.Tr key={r.m} data-point-row={r.m}>
                  <Table.Td>{r.m}</Table.Td><Table.Td>{fmt(r.gamma, 3)}</Table.Td>
                  <Table.Td>{fmt(g, 4)} ({pct(diffPct(g, r.gamma), 1)})</Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Wide>
    </Panel>
  );

  // ---- section 4: the window ---------------------------------------------------------------------------------
  const winHook = winHooks[WINDOW_SALTS.indexOf(s)]!;
  const span = declaredSpanK(pairSpanNote(winRun, pairOf(s)));
  const fnWindow = functionWindowK(pairOf(s)), mSlopes = slopeMolalityMax(pairOf(s));
  const winPts = WINDOW_T_C.map((c) => [c, windowGamma(winRun, c, mSel)] as [number, number]).filter(([, y]) => Number.isFinite(y));
  const wLo = winPts.length ? Math.min(...winPts.map(([, y]) => y)) : 0, wHi = winPts.length ? Math.max(...winPts.map(([, y]) => y)) : 1;
  const pad = Math.max(0.01, 0.15 * (wHi - wLo));
  const g25 = windowGamma(winRun, 25, mSel);
  const pointNote = pairSpanNote(pointRun, pairOf(s));
  const windowPanel = (
    <Stack gap="sm">
      <Panel title="Salt, temperature and molality of the window figure" origin="assumption"
        originNote="the salt, the temperature of the single run that carries the validity sentence and the molality of the figure are set here; the figure and the table follow them">
        <Box>
          <Text size="xs" mb={2}>salt</Text>
          <SegmentedControl fullWidth data={WINDOW_SALTS.map((x) => ({ value: x.id, label: x.label }))}
            value={saltId} onChange={setSaltId} />
        </Box>
        <Select label="temperature of the run, °C" data={[...ET_TEMPERATURE_CHOICES]} value={tcPick}
          onChange={(v) => { if (v) setTcPick(v); }} allowDeselect={false} style={{ maxWidth: 220 }} />
        <Select label="molality, mol/kg" data={[...ET_MOLALITY_CHOICES]} value={mPick}
          onChange={(v) => { if (v) setMPick(v); }} allowDeselect={false} style={{ maxWidth: 220 }} />
      </Panel>
      <Panel title={`${s.label}: activity coefficient against temperature at ${fmt(mSel, 1)} mol/kg`} origin={["engine", "reference", "page"]}
        originNote="the gamma values and the sentence are engine runs; the limits quoted are lines of the pair record; the change from 25 °C is the page's arithmetic, 100 (γ / γ at 25 °C − 1); the shaded part lies beyond the span the engine states for the record">
      <Status busy={winHook.busy} err={winHook.err} what="engine run in progress: Pitzer over temperature" />
      <Plot aria="activity coefficient of a salt against temperature" logX={false} x0={10} x1={100}
        y0={wLo - pad} y1={wHi + pad} xLabel="T, °C" yLabel="γ±"
        shadeFrom={span ? span[1] - 273.15 : undefined}
        lines={[{ style: STYLE, pts: winPts }]} dots={{ label: "", pts: [] }} />
      <Text size="xs" c="dimmed" data-window-limits="">
        {span ? `Shaded: beyond ${fmt(span[1] - 273.15, 2)} °C, the upper end of the span the engine states for the Pitzer ${pairOf(s)} record.`
          : fnWindow ? `The Pitzer ${pairOf(s)} record carries functions of T fitted from ${fnWindow[0]} to ${fnWindow[1]} K: the whole figure lies inside.`
            : `No span is declared for the Pitzer ${pairOf(s)} record: nothing is shaded and the engine announces nothing.`}
        {mSlopes !== null ? ` The slopes in T of the record were fitted up to ${mSlopes} mol/kg.` : ""}
      </Text>
      <Wide>
        <Table fz="xs" striped withTableBorder style={{ minWidth: 360 }}>
          <Table.Thead><Table.Tr>
            <Table.Th>T, °C</Table.Th><Table.Th>Pitzer γ±</Table.Th><Table.Th>change from 25 °C</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {ET_TEMPERATURE_CHOICES.map((c) => {
              const g = windowGamma(winRun, Number(c), mSel);
              return (
                <Table.Tr key={c} data-window-row={c}>
                  <Table.Td>{c}</Table.Td><Table.Td>{fmt(g, 4)}</Table.Td>
                  <Table.Td>{c === "25" ? "—" : pct(diffPct(g, g25), 1)}</Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Wide>
      <Status busy={pointHook.busy} err={pointHook.err} what="engine run in progress: one ionActivity operation" />
      <Text size="sm" data-span-sentence={pointNote ? "yes" : "no"} style={{ overflowWrap: "anywhere" }}>
        {pointNote
          ? <>The engine, in the run of this salt at {tc} °C: {pointNote}</>
          : <>The engine printed no validity sentence for the Pitzer {pairOf(s)} record in the run at {tc} °C.</>}
      </Text>
      </Panel>
    </Stack>
  );

  // ---- section 5: gypsum and anhydrite -----------------------------------------------------------------------------
  const rows: GypsumRow[] = GYPSUM_SHOWN_T_C.map((c) => gypsumRow(gypRun, c)).filter((r): r is GypsumRow => r !== null);
  const solMax = Math.max(0.02, ...rows.map((r) => r.solubility));
  const caSo4Note = pairSpanNote(gypRun, "Ca-SO4");
  const gypsumPanel = (
    <Panel title="Gypsum and anhydrite from 10 to 150 °C: solubility and stable solid" origin={["engine", "page"]}
      originNote={`two solids are allowed from ${GYPSUM_TOTAL} mol/kg of calcium and sulfate in water; the engine returns n_gypsum, n_anhydrite and the saturation indices; the solubility is the page's arithmetic, the total minus the precipitated amount`}>
      <Status busy={gypHook.busy} err={gypHook.err} what="engine run in progress: nine speciate operations" />
      <Plot aria="solubility of calcium sulfate against temperature" logX={false} x0={0} x1={160} y0={0} y1={solMax * 1.15}
        xLabel="T, °C" yLabel="dissolved CaSO₄, mol/kg"
        lines={[{ style: { key: "sol", label: "solubility", color: ink("info") }, pts: rows.map((r) => [r.celsius, r.solubility] as [number, number]) }]}
        dots={{ label: "gypsum is the stable solid", pts: rows.filter((r) => r.stable === "gypsum").map((r) => [r.celsius, r.solubility] as [number, number]),
          open: rows.filter((r) => r.stable === "anhydrite").map((r) => [r.celsius, r.solubility] as [number, number]) }} />
      <Legend items={[{ key: "sol", label: "solubility", color: ink("info") }]} dotLabel="gypsum is the stable solid" openLabel="anhydrite is the stable solid" />
      <Wide>
        <Table fz="xs" striped withTableBorder style={{ minWidth: 460 }}>
          <Table.Thead><Table.Tr>
            <Table.Th>T, °C</Table.Th><Table.Th>stable solid</Table.Th><Table.Th>dissolved CaSO₄, mol/kg</Table.Th><Table.Th>SI of the other solid</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {rows.map((r) => (
              <Table.Tr key={r.celsius} data-gypsum-row={r.celsius}>
                <Table.Td>{r.celsius}</Table.Td><Table.Td>{r.stable}</Table.Td>
                <Table.Td>{fmt(r.solubility, 5)}</Table.Td><Table.Td>{fmt(r.siOther, 3)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="sm" data-caso4-sentence={caSo4Note ? "yes" : "no"} style={{ overflowWrap: "anywhere" }}>
        {caSo4Note ? <>The engine, in these runs: {caSo4Note}</>
          : "The engine printed no validity sentence for the Pitzer Ca-SO4 record in these runs."}
      </Text>
    </Panel>
  );

  // ---- section 6: gypsum and halite against measurement ----------------------------------------------------------------
  const signed = (v: number): string => `${v > 0 ? "+" : "−"}${Math.abs(v).toFixed(1)} %`;
  const measuredPanel = (
    <Panel title="Gypsum and halite in water: two models and the measurements" origin={["engine", "reference", "page"]}
      originNote={`recorded speciate runs with one solid allowed, on pitzerHMW and extendedUNIQUAC/Leal2025; measured: ${SOURCES.gypsum}; ${SOURCES.halite}; deviations and factors are the page's arithmetic`}>
      <Frame id="solubility-temperature" caption="Points are measured, lines are runs in pure water with nothing fitted here. The axis of halite starts at 6 mol/kg, so its lines look steeper than they are: the whole measured rise is 7 %.">
        <TemperatureFigure />
      </Frame>
      <Wide>
        <Table fz="xs" striped withTableBorder style={{ minWidth: 520 }}>
          <Table.Thead><Table.Tr>
            <Table.Th>from 25 °C to the hot end</Table.Th><Table.Th>from the constant</Table.Th><Table.Th>from the coefficient</Table.Th><Table.Th>solubility</Table.Th><Table.Th>error at the hot end</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {(["gypsum", "halite"] as const).flatMap((solid) => [
              ...(["pitzer", "set"] as const).map((m) => {
                const x = split(solid, m);
                return (
                  <Table.Tr key={solid + m} data-split-row={`${solid}-${m}`}>
                    <Table.Td>{solid}, {m === "pitzer" ? "Pitzer" : "Leal2025"}</Table.Td><Table.Td>× {x.root.toFixed(3)}</Table.Td><Table.Td>× {x.coefficient.toFixed(3)}</Table.Td>
                    <Table.Td>× {x.both.toFixed(3)}</Table.Td><Table.Td>{signed(deviation(SPAN[solid].hot, m))}</Table.Td>
                  </Table.Tr>
                );
              }),
              <Table.Tr key={solid} data-split-row={`${solid}-measured`}>
                <Table.Td fw={700}>{solid}, measured</Table.Td><Table.Td /><Table.Td /><Table.Td fw={700}>× {measuredRatio(solid).toFixed(3)}</Table.Td><Table.Td />
              </Table.Tr>,
            ])}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="xs" c="dimmed">The hot end is {fmt(celsius(SPAN.gypsum.hot.T), 0)} °C for gypsum and {fmt(celsius(SPAN.halite.hot.T), 0)} °C for halite, the last measured rows. The third column is the product of the first two.</Text>
    </Panel>
  );

  // ---- problems ------------------------------------------------------------------------------------------------------
  const problems = (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["engine", "page"]}
        arithmetic="a per-cent difference, a distance in kelvin, a mean enthalpy from two values of gamma and a ratio of two solubilities, evaluated on the engine's values of each statement" />
      {ET_PROBLEMS.map((p) => {
        const sol = problemSolution(p, { window: winRunOf(salt("CaCl2")), gypsum: gypRun });
        return (
          <Box key={p.n} p="xs" data-problem={p.n} style={{ border: `1px solid ${GRID}`, borderRadius: 6 }}>
            <Title order={5}>Problem {p.n}. {p.title}</Title>
            <Text size="sm" mt={4} data-problem-statement="">{sol ? sol.statement : "the engine run has not answered yet"}</Text>
            {sol && (
              <details data-problem-solution="" style={{ marginTop: 6 }}>
                <summary style={{ cursor: "pointer", fontSize: "var(--mantine-font-size-sm)" }}>Worked solution</summary>
                <Stack gap={2} mt={4}>
                  {sol.lines.map((l) => <Text key={l} size="sm">{l}</Text>)}
                  <Text size="sm" c="dimmed">Frequent error. {sol.error}</Text>
                </Stack>
              </details>
            )}
          </Box>
        );
      })}
    </Stack>
  );

  const node = (n: React.ReactNode): Piece => ({ kind: "bench", node: n });
  const blocks: LessonBlock[] = [
    { id: "excess-enthalpy", title: ET_STEPS[0]!.title, pieces: [node(aadFigure), { kind: "step", n: 1 }] },
    { id: "catalogue", title: ET_STEPS[1]!.title, pieces: [{ kind: "step", n: 2 }, node(countTable)] },
    { id: "kcl", title: ET_STEPS[2]!.title, pieces: [{ kind: "step", n: 3 }, node(aadTable), node(pointTable)] },
    { id: "window", title: ET_STEPS[3]!.title, pieces: [{ kind: "step", n: 4 }, node(windowPanel)] },
    { id: "solid", title: ET_STEPS[4]!.title, pieces: [{ kind: "step", n: 5 }, node(gypsumPanel)] },
    { id: "measured-solids", title: ET_STEPS[5]!.title, pieces: [{ kind: "step", n: 6 }, node(measuredPanel)] },
    { id: "problems", title: "Problems", pieces: [node(problems)] },
  ];
  const doc: LessonDoc = {
    form: "handbook", title: "Where the temperature dependence comes from", question: ET_OPENING,
    steps: ET_STEPS, quiz: [], limits: ET_LIMITS, blocks,
  };
  return <LessonDocument tool="electrolyte-temperature" doc={doc} />;
}

export default ElectrolyteTemperatureTool;
