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
  and 80 C against Snipes, Manly and Ensor for the three families, a pair used
  outside the span its record declares, and gypsum and anhydrite, whose whole
  temperature behaviour is the solids' K(T).

  WHAT IS THE ENGINE'S.  Nine `ionActivity` operations for KCl, scored by the
  engine's `gamma_AAD_pct`; one `ionActivity` grid per salt (Pitzer and
  Bromley over temperature) and one single-temperature run for the engine's
  validity sentence; nine `speciate` operations with `equilibrate { minerals
  ( gypsum anhydrite ); }`.  WHAT IS THE PAGE'S: two declared steps -- a
  per-cent difference of two engine values and the solubility as the total
  minus the precipitated amount -- and the counts of the files of the tree.
  Every panel says which is which.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Group, SegmentedControl, Select, Stack, Table, Text, Title } from "@mantine/core";

import { useCaseFilesRun } from "../../case/methodRun.js";
import { filesToCaseFiles } from "../../cases/tutorials.js";
import { ink } from "../../theme/inks.js";
import {
  ES_CASE_NAME, ES_FAMILY_LABEL, diffPct, type EsFamily, type EsRun,
} from "../../case/electrolyteSection.js";
import { OriginMark } from "./origin.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { ET_LIMITS, ET_OPENING, ET_PROBLEMS, ET_STEPS, type EtProblem } from "./electrolyteTemperatureLesson.js";
import {
  FAMILIES, GYPSUM_PROBLEM_T_C, GYPSUM_T_C, GYPSUM_TOTAL, KCL_CASE_DIR, KCL_SOURCE, KCL_TEMPERATURES,
  WINDOW_SALTS, WINDOW_T_C, declaredSpanK, gypsumCaseFiles, gypsumRow, kclCaseFiles, klOpName, pairSpanNote,
  pitzerPairCounts, snipesRows, windowCaseFiles, windowGamma, windowPointFiles, type GypsumRow, type WindowSalt,
} from "./electrolyteTemperatureData.js";
import { Legend, Panel, Plot, Status, Wide, fmt, pct, type Line, type SeriesStyle } from "./ElectrolyteModelsTool.js";

const GRID = "var(--mantine-color-default-border)";

const FAMILY_STYLE = (): Record<EsFamily, SeriesStyle> => ({
  pitzerHMW: { key: "pitzerHMW", label: "Pitzer-HMW", color: ink("info") },
  bromley: { key: "bromley", label: "Bromley", color: ink("success"), dash: "10 4" },
  meissner: { key: "meissner", label: "Meissner", color: ink("warning"), dash: "4 3" },
});

/** A legend of lines only (the shared Legend always draws a dot entry for measured points). */
function LineLegend({ items }: { items: SeriesStyle[] }): JSX.Element {
  return (
    <Group gap={14} wrap="wrap">
      {items.map((x) => (
        <Text key={x.key} size="xs"><Text span c={x.color} fw={700}>{x.dash ? "╌╌" : "——"}</Text> {x.label}</Text>
      ))}
    </Group>
  );
}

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
const f4 = (x: number): string => x.toFixed(4);

/** The statement and the worked solution of a problem, from the engine's runs at its state;
 *  exported so a test holds the numbers. */
export function problemSolution(p: EtProblem, runs: { window: EsRun | null; gypsum: EsRun | null }):
  { statement: string; lines: string[]; error: string } | null {
  if (p.n === 1)
  {
    const s = salt(p.salt);
    const P = windowGamma(runs.window, p.tc, "pitzerHMW", p.m), B = windowGamma(runs.window, p.tc, "bromley", p.m);
    const span = declaredSpanK(pairSpanNote(runs.window, pairOf(s)));
    if (!Number.isFinite(P) || !Number.isFinite(B) || !span) return null;
    const beyond = kelvin(p.tc) - span[1];
    return {
      statement: `${s.label} at ${p.m} mol/kg and ${p.tc} °C: the engine returns γ± = ${f4(P)} under Pitzer-HMW and ${f4(B)} `
        + `under Bromley, and says that the Pitzer record of the pair declares a span of ${span[0]} to ${span[1]} K. By how much `
        + `do the two families differ, how far beyond the span does the run lie, and can the tree say which is right?`,
      lines: [
        `Difference: 100 × (${f4(B)} / ${f4(P)} − 1) = ${diffPct(B, P).toFixed(1)} %.`,
        `Distance: ${kelvin(p.tc).toFixed(2)} K − ${span[1]} K = ${beyond.toFixed(2)} K beyond the upper end of the span.`,
        `The tree holds no measured activity coefficient of ${s.label} at this temperature, so neither family is judged: `
          + `at least one of the two differs from the truth by half the difference or more, but the range gives neither the error of the midpoint nor a coverage.`,
      ],
      error: "Taking the family with the span announcement as the less accurate one: the announcement says that the data end, not which side is right.",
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
  const STYLE = FAMILY_STYLE();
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

  // ---- the anchor: AAD of every family at every temperature ---------------------------------------
  const aad = (t: number, f: EsFamily): number => {
    const kt = KCL_TEMPERATURES.find((x) => x.celsius === t)!;
    const v = kclRun?.operationResults?.find((o) => o.name === klOpName(kt, f))?.diagnostics.gamma_AAD_pct;
    return v === undefined ? NaN : v;
  };
  const nMeas = (t: number): number => {
    const kt = KCL_TEMPERATURES.find((x) => x.celsius === t)!;
    const v = kclRun?.operationResults?.find((o) => o.name === klOpName(kt, "pitzerHMW"))?.diagnostics.gamma_nMeas;
    return v === undefined ? NaN : v;
  };
  const aadAll = KCL_TEMPERATURES.flatMap((t) => FAMILIES.map((f) => aad(t.celsius, f))).filter(Number.isFinite);
  const aadMax = Math.max(1, ...aadAll);
  const aadFigure = (
    <Panel title="Deviation from measured KCl against temperature, three families" origin={["engine", "reference"]}
      originNote="each point is the engine's gamma_AAD_pct of one ionActivity operation scored against the three measured rows of its temperature">
      <Status busy={kclHook.busy} err={kclHook.err} what="engine run in progress: nine ionActivity operations" />
      <Plot aria="mean deviation of three families from measured KCl against temperature" logX={false}
        x0={35} x1={85} y0={0} y1={aadMax * 1.15} xLabel="T, °C" yLabel="mean |Δγ±| / γ±, %"
        lines={FAMILIES.map((f): Line => ({ style: STYLE[f], pts: KCL_TEMPERATURES.map((t) => [t.celsius, aad(t.celsius, f)] as [number, number]).filter(([, y]) => Number.isFinite(y)) }))}
        dots={{ label: "", pts: [] }} />
      <LineLegend items={FAMILIES.map((f) => STYLE[f])} />
      <Text size="xs" c="dimmed">Measured: {KCL_SOURCE}; {Number.isFinite(nMeas(40)) ? fmt(nMeas(40), 0) : "—"} molalities at each temperature.</Text>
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
  const gammaAt = (f: EsFamily, m: number): number => {
    const files = kclRun?.csvFiles ?? {};
    const key = Object.keys(files).find((k) => k === `${klOpName(kt, f)}.csv` || k.endsWith(`/${klOpName(kt, f)}.csv`));
    if (!key) return NaN;
    const lines = files[key]!.trim().split(/\r?\n/);
    const head = lines[0]!.split(",").map((h) => h.trim());
    for (const line of lines.slice(1))
    {
      const v = line.split(",").map(Number);
      if (Math.abs(v[head.indexOf("m")]! - m) < 1e-9) return v[head.indexOf("gamma_pm")]!;
    }
    return NaN;
  };
  const kclPitzerNotes = (kclRun?.advisories ?? []).filter((a) => a.category === "validity" && a.locus.includes("'K-Cl'"));
  const aadTable = (
    <Panel title="Mean deviation from the measured KCl at each temperature" origin={["engine", "reference"]}
      originNote="gamma_AAD_pct is the engine's own diagnostic of each ionActivity operation, scored on the rows of the measured table">
      <Wide>
        <Table fz="xs" striped withTableBorder style={{ minWidth: 460 }}>
          <Table.Thead><Table.Tr>
            <Table.Th>T, °C</Table.Th><Table.Th>rows</Table.Th>
            {FAMILIES.map((f) => <Table.Th key={f}>{ES_FAMILY_LABEL[f]}, %</Table.Th>)}
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {KCL_TEMPERATURES.map((t) => (
              <Table.Tr key={t.celsius} data-aad-row={t.celsius}>
                <Table.Td>{t.celsius}</Table.Td><Table.Td>{fmt(nMeas(t.celsius), 0)}</Table.Td>
                {FAMILIES.map((f) => <Table.Td key={f}>{fmt(aad(t.celsius, f), 2)}</Table.Td>)}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="sm" data-pitzer-kcl-notes={kclPitzerNotes.length}>
        {kclPitzerNotes.length === 0
          ? "The engine printed no validity sentence for the Pitzer K-Cl record in these runs, at any of the three temperatures."
          : `The engine printed ${kclPitzerNotes.length} validity sentence(s) for the Pitzer K-Cl record in these runs.`}
        {" "}The record carries {counts.slopes === 0 ? "no" : "linear"} slopes in T and no declared temperature range.
      </Text>
    </Panel>
  );
  const pointTable = (
    <Panel title={`KCl at ${kt.celsius} °C: the measured rows and the three families`} origin={["engine", "reference", "page"]}
      originNote="gamma values are engine runs; the measured column is the transcribed table of the tree; each difference is the page's arithmetic, 100 (model / measured − 1)">
      <Box>
        <Text size="xs" mb={2}>temperature of the measured table</Text>
        <SegmentedControl data={KCL_TEMPERATURES.map((t) => ({ value: String(t.celsius), label: `${t.celsius} °C` }))}
          value={kclT} onChange={setKclT} />
      </Box>
      <Wide>
        <Table fz="xs" striped withTableBorder style={{ minWidth: 560 }}>
          <Table.Thead><Table.Tr>
            <Table.Th>m, mol/kg</Table.Th><Table.Th>measured γ±</Table.Th>
            {FAMILIES.map((f) => <Table.Th key={f}>{ES_FAMILY_LABEL[f]} γ± (difference)</Table.Th>)}
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {measured.map((r) => (
              <Table.Tr key={r.m} data-point-row={r.m}>
                <Table.Td>{r.m}</Table.Td><Table.Td>{fmt(r.gamma, 3)}</Table.Td>
                {FAMILIES.map((f) => {
                  const g = gammaAt(f, r.m);
                  return <Table.Td key={f}>{fmt(g, 4)} ({pct(diffPct(g, r.gamma), 1)})</Table.Td>;
                })}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="xs" c="dimmed">The measured rows are those of {KCL_CASE_DIR}, the table the engine scores against.</Text>
    </Panel>
  );

  // ---- section 4: the window ---------------------------------------------------------------------------------
  const winHook = winHooks[WINDOW_SALTS.indexOf(s)]!;
  const spanNote = pairSpanNote(winRun, pairOf(s));
  const span = declaredSpanK(spanNote);
  const diffAt = (c: number): number => diffPct(windowGamma(winRun, c, "bromley", mSel), windowGamma(winRun, c, "pitzerHMW", mSel));
  const diffs = WINDOW_T_C.map((c) => diffAt(c));
  const finite = diffs.filter(Number.isFinite);
  const dMin = Math.min(0, ...finite), dMax = Math.max(0, ...finite);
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
      <Panel title={`${s.label}: Bromley from Pitzer-HMW against temperature at ${fmt(mSel, 1)} mol/kg`} origin={["engine", "page"]}
        originNote="both gamma values are engine runs; the difference is the page's arithmetic, 100 (Bromley / Pitzer − 1); the shaded part lies beyond the span the engine states for the Pitzer record of the pair">
      <Status busy={winHook.busy} err={winHook.err} what="engine run in progress: Pitzer and Bromley over temperature" />
      <Plot aria="difference of Bromley from Pitzer against temperature" logX={false} x0={10} x1={100}
        y0={dMin - 1} y1={dMax + 1} xLabel="T, °C" yLabel="Bromley from Pitzer, %"
        shadeFrom={span ? span[1] - 273.15 : undefined}
        lines={[{ style: STYLE.bromley, pts: WINDOW_T_C.map((c, i) => [c, diffs[i]!] as [number, number]).filter(([, y]) => Number.isFinite(y)) }]}
        dots={{ label: "", pts: [] }} />
      <Text size="xs" c="dimmed">
        {span ? `Shaded: beyond ${fmt(span[1] - 273.15, 2)} °C, the upper end of the span the engine states for the Pitzer ${pairOf(s)} record.`
          : `No span is declared for the Pitzer ${pairOf(s)} record: nothing is shaded and the engine announces nothing.`}
      </Text>
      <Wide>
        <Table fz="xs" striped withTableBorder style={{ minWidth: 460 }}>
          <Table.Thead><Table.Tr>
            <Table.Th>T, °C</Table.Th><Table.Th>Pitzer-HMW γ±</Table.Th><Table.Th>Bromley γ±</Table.Th><Table.Th>Bromley from Pitzer</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {ET_TEMPERATURE_CHOICES.map((c) => (
              <Table.Tr key={c} data-window-row={c}>
                <Table.Td>{c}</Table.Td>
                <Table.Td>{fmt(windowGamma(winRun, Number(c), "pitzerHMW", mSel), 4)}</Table.Td>
                <Table.Td>{fmt(windowGamma(winRun, Number(c), "bromley", mSel), 4)}</Table.Td>
                <Table.Td>{pct(diffAt(Number(c)), 1)}</Table.Td>
              </Table.Tr>
            ))}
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

  // ---- problems ------------------------------------------------------------------------------------------------------
  const problems = (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["engine", "page"]}
        arithmetic="a per-cent difference, a distance in kelvin and a ratio of two solubilities, evaluated on the engine's values of each statement" />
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
    { id: "problems", title: "Problems", pieces: [node(problems)] },
  ];
  const doc: LessonDoc = {
    form: "handbook", title: "Where the temperature dependence comes from", question: ET_OPENING,
    steps: ET_STEPS, quiz: [], limits: ET_LIMITS, blocks,
  };
  return <LessonDocument tool="electrolyte-temperature" doc={doc} />;
}

export default ElectrolyteTemperatureTool;
