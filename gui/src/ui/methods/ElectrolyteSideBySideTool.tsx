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
  ElectrolyteSideBySideTool -- "Pitzer and eNRTL on one solution", the third chapter
  of the section "Electrolyte activity models" (C704; rewritten for C1047).

  THE TASK: see what each electrolyte model is for, what Pitzer and eNRTL give for
  the same salt at 25 C, how far each is from a measured table, where they
  separate, what a refit changes and what it cannot, and what the enthalpy
  still leaves out.

  WHAT IS THE ENGINE'S: four runs of choupoProps in the browser, one per salt,
  each with both models on one grid and both fitted to the measured table.
  WHAT IS READ: the evaluated tables, the weighings of Stokes, the counts and
  the ranges of the records.  WHAT IS THE PAGE'S: relative differences, their
  means and maxima.  One control: the salt.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, SegmentedControl, Stack, Table, Text, Title } from "@mantine/core";

import { useCaseFilesRun } from "../../case/methodRun.js";
import { filesToCaseFiles } from "../../cases/tutorials.js";
import { ES_CASE_NAME, diffPct, type EsRun } from "../../case/electrolyteSection.js";
import type { SaltDef } from "../../case/electrolyteModels.js";
import { OriginMark, type OriginKind } from "./origin.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { SBS_LIMITS, SBS_OPENING, SBS_PROBLEMS, SBS_STEPS, SBS_TITLE, type SbsProblem } from "./electrolyteSideBySideLesson.js";
import {
  FIT_PARAMETERS, LIBR_WINDOW, RECORD_COUNT, SALT_NAME, SBS_SALTS, SHOWN_M, MODEL_LABEL, WEIGHED, WEIGHED_SHOWN, atEnd, enrtlWindow, fitValue,
  heldOutMax, largestInside, lastRow, saltOf, sharedMisses, tableOf, modelDeviation, bothModelsCaseFiles, valueAt, weighedAt, type PairModel,
} from "./electrolyteSideBySideData.js";
import { CoefficientFigure, DeviationFigure, DifferenceFigure, WeighingsFigure } from "./electrolyteSideBySideFigures.js";

const GRID = "var(--mantine-color-default-border)";

/** The recorded runs a test mounts the page with, per salt id; with them given, none is started. */
export type SbsRuns = Readonly<Record<string, EsRun>>;
export const SBS_DEFAULT_SALT = "CaCl2";

/** Fixed decimals with a true minus sign; a dash while the run is on its way. */
export const fx = (v: number | undefined, d: number): string =>
  v === undefined || !Number.isFinite(v) ? "—" : (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d).replace("-", "−");
export const signed = (v: number | undefined, d: number): string => (v !== undefined && Number.isFinite(v) && v >= 0.5 * 10 ** -d ? "+" : "") + fx(v, d);

function Panel({ id, title, origin, note, children }: { id: string; title: string; origin: OriginKind | readonly OriginKind[]; note: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box px="sm" py="sm" data-card={id} style={{ border: `1px solid ${GRID}`, borderRadius: 6, minWidth: 0 }}>
      <Title order={6} mb={4}>{title}</Title>
      <Box mb={8}><OriginMark of={origin} note={note} /></Box>
      <Stack gap={10}>{children}</Stack>
    </Box>
  );
}
function Rows({ id, head, rows, min = 460 }: { id: string; head: readonly React.ReactNode[]; rows: readonly { key: string; cells: readonly React.ReactNode[] }[]; min?: number }): JSX.Element {
  return (
    <Box style={{ overflowX: "auto", maxWidth: "100%" }}>
      <Table fz="xs" striped withTableBorder style={{ minWidth: min }} data-table={id}>
        <Table.Thead><Table.Tr>{head.map((h, i) => <Table.Th key={i}>{h}</Table.Th>)}</Table.Tr></Table.Thead>
        <Table.Tbody>{rows.map((r) => <Table.Tr key={r.key} {...{ [`data-${id}-row`]: r.key }}>{r.cells.map((c, i) => <Table.Td key={i}>{c}</Table.Td>)}</Table.Tr>)}</Table.Tbody>
      </Table>
    </Box>
  );
}

/** The statement and the worked solution of a problem, from the engine's values and the measured rows. */
export function problemSolution(p: SbsProblem, runOf: (id: string) => EsRun | null): { statement: string; lines: string[]; error: string } | null {
  if (p.n === 1)
  {
    const s = saltOf(p.salt), row = tableOf(s).rows.find((r) => r.m === p.m)!, a = valueAt(runOf(p.salt), s, "pitzer", p.m), b = valueAt(runOf(p.salt), s, "enrtl", p.m);
    if (!a || !b) return null;
    const da = diffPct(a.gamma, row.gamma), db = diffPct(b.gamma, row.gamma), sq = (g: number): number => 100 * ((g / row.gamma) ** 2 - 1);
    return {
      statement: `NaCl at ${p.m} mol/kg and 25 °C has a measured γ± of ${fx(row.gamma, 3)}.  Pitzer gives ${fx(a.gamma, 4)} and eNRTL ${fx(b.gamma, 4)}.  A crystallizer compares the activity product (m γ±)² with the solubility constant.  Find the deviation of each model in γ± and in the activity product.`,
      lines: [
        `Pitzer: 100 × (${fx(a.gamma, 4)}/${fx(row.gamma, 3)} − 1) = ${signed(da, 2)} %.  eNRTL: 100 × (${fx(b.gamma, 4)}/${fx(row.gamma, 3)} − 1) = ${signed(db, 2)} %.`,
        `The molality is the same, so the product deviates by 100 × [(γ±/γ± measured)² − 1]: ${signed(sq(a.gamma), 2)} % for Pitzer and ${signed(sq(b.gamma), 2)} % for eNRTL.`,
        "The error about doubles, because the coefficient enters squared.  For a salt with three ions it would enter cubed.",
      ],
      error: "Taking the deviation of γ± as the deviation of the supersaturation.",
    };
  }
  if (p.n === 2)
  {
    const run = runOf(p.salt), a = weighedAt(run, "pitzer", p.m), b = weighedAt(run, "enrtl", p.m), w = WEIGHED.find((r) => r.m === p.m)!;
    if (!a || !b) return null;
    const phi = 2 * w.mRef * w.phiRef / (3 * p.m), win = enrtlWindow(saltOf(p.salt))!;
    return {
      statement: `Stokes found CaCl₂ at ${fx(p.m, 2)} mol/kg in isopiestic balance with NaCl at ${fx(w.mRef, 3)} mol/kg, whose osmotic coefficient is ${fx(w.phiRef, 4)}.  Pitzer gives φ = ${fx(a.phi, 4)} for CaCl₂ and eNRTL ${fx(b.phi, 4)}.  Which model is supported, and why does the other fail here?`,
      lines: [
        `Equal water activity means equal ν m φ: φ = 2 × ${fx(w.mRef, 3)} × ${fx(w.phiRef, 4)} / (3 × ${fx(p.m, 2)}) = ${fx(phi, 4)}.`,
        `Pitzer deviates by ${signed(diffPct(a.phi, phi), 1)} % and eNRTL by ${signed(diffPct(b.phi, phi), 1)} %.  The weighing supports Pitzer.`,
        `The eNRTL record states a range of ${win.lo} to ${win.hi} mol/kg.  The state lies outside it, and the curve of eNRTL is already bending away from the data at the end of the range.`,
      ],
      error: "Averaging the two models.  The measurement lies near one of them, and the mean is worse than the better model.",
    };
  }
  if (p.n === 3)
  {
    const s = saltOf(p.salt), run = runOf(p.salt), v = (t: PairModel, k: string): number => fitValue(run, s, t, k);
    const worst = (t: PairModel): number => Math.max(v(t, "inSample_max_pct"), v(t, "heldOut_max_pct"));
    if (!Number.isFinite(worst("pitzer")) || !Number.isFinite(worst("enrtl"))) return null;
    return {
      statement: `Both models are fitted to the table of KCl, 0.1 to ${fx(lastRow(s), 1)} mol/kg.  The largest deviation is ${fx(v("pitzer", "inSample_max_pct"), 2)} % on the fitted rows and ${fx(v("pitzer", "heldOut_max_pct"), 2)} % on the rows kept aside for Pitzer, and ${fx(v("enrtl", "inSample_max_pct"), 2)} % and ${fx(v("enrtl", "heldOut_max_pct"), 2)} % for eNRTL.  Which fit may be kept for a tolerance of 1 %, and which for 0.3 %?`,
      lines: [
        `The worst row decides: ${fx(worst("pitzer"), 2)} % for Pitzer and ${fx(worst("enrtl"), 2)} % for eNRTL.`,
        "For 1 % both serve, and the choice turns on what comes next: eNRTL if an alcohol will enter the problem, Pitzer if other ions will.",
        "For 0.3 % only Pitzer serves.  The rows kept aside show errors no larger than the fitted ones, so neither curve bends between the points.  They come from the same table and leave the table itself untested.",
      ],
      error: "Judging by the mean deviation.  A tolerance must hold at every molality of the range.",
    };
  }
  return {
    statement: "Choose a model for each task: (a) the first solid that deposits from a softened river water concentrated four times at 25 °C; (b) the solubility of NaCl in water with 20 % ethanol; (c) the vapor pressure over the lithium bromide solution of an absorption chiller.",
    lines: [
      "(a) Pitzer.  Many ions, moderate concentration, 25 °C: the case for which the set of parameters is kept.",
      "(b) eNRTL.  The solvent changes, and the parameters of Pitzer belong to water.  The ethanol enters through the permittivity of the mixture, and the result should be compared with a measured solubility.",
      "(c) Neither.  The engine finds the formulation of lithium bromide in water from the list of components and takes the vapor pressure from it.  The run stops at a state outside its range of temperature and concentration.",
    ],
    error: "Choosing the model with the smallest deviation in a table of single salts at 25 °C.  The task decides first: which ions, which solvent, which temperature.",
  };
}

export function ElectrolyteSideBySideTool({ runs }: { runs?: SbsRuns } = {}): JSX.Element {
  const [saltId, setSaltId] = useState<string>(SBS_DEFAULT_SALT);
  const hooks = SBS_SALTS.map((s) => useCaseFilesRun(runs ? null : () => filesToCaseFiles(ES_CASE_NAME, bothModelsCaseFiles(s)), `SBS|${s.id}`, "choupoProps"));
  const runOf = (id: string): EsRun | null => (runs ? runs[id] ?? null : hooks[SBS_SALTS.findIndex((s) => s.id === id)]!.result as EsRun | null);
  const err = runs ? null : hooks.map((h) => h.err).find((e) => e) ?? null, busy = !runs && hooks.some((h) => h.busy);
  const salt: SaltDef = saltOf(saltId), run = runOf(saltId), name = SALT_NAME[saltId]!, table = tableOf(salt);
  const status = err ? <Text size="sm" c="red" data-run-error="">The engine run stopped: {err}</Text> : busy ? <Text size="sm" c="dimmed">The engine is running the four salts.</Text> : null;

  const rolesCard = (
    <Panel id="roles" title="The electrolyte models of the engine" origin="reference" note="the counts are those of data/standards, generated with the catalogue; the ranges are those the records declare, and that of Pitzer is the project's rule of use">
      <Rows id="role" min={620} head={["model", "work", "records in the catalogue", "limits"]} rows={[
        { key: "pitzer", cells: ["Pitzer, with Davies for dilute waters", "speciation, scaling and osmotic pressure of waters", `${RECORD_COUNT.pitzer} pairs of ions`, "water only, to about 6 mol/kg; near 25 °C unless the pair carries temperature terms"] },
        { key: "enrtl", cells: ["eNRTL", "mixed solvents; amine solutions that absorb CO₂", `${RECORD_COUNT.enrtl} salts in water; sets for monoethanolamine`, "single salts at 25 °C; water and one second solvent"] },
        { key: "edwards", cells: ["Edwards-Pitzer", "NH₃, CO₂ and H₂S dissolved in water, with their ions", "ions and neutral molecules of these three gases", "water only"] },
        { key: "libr", cells: ["formulation of LiBr-water", "the solution of an absorption chiller", "one, found from the list of components", `${fx(LIBR_WINDOW.tMin, 0)} to ${fx(LIBR_WINDOW.tMax, 0)} K, to ${fx(100 * LIBR_WINDOW.wMax, 0)} % LiBr by mass; the run stops outside`] },
        { key: "naoh", cells: ["formulation of NaOH-water", "caustic soda, very concentrated", "one, named by the case", "to 80 % NaOH by mass, less below 150 °C"] },
      ]} />
    </Panel>
  );

  const saltCard = (
    <Panel id="salt" title={`${name} at 25 °C under both models`} origin={["engine", "reference", "page", "assumption"]}
      note={`ionActivity (Pitzer) and electrolyteActivity (eNRTL), run in the browser; measured: ${table.source.split(",")[0]}, ${table.location}; the deviations are the page's; the salt is set here`}>
      <SegmentedControl fullWidth aria-label="salt" data={SBS_SALTS.map((s) => ({ value: s.id, label: SALT_NAME[s.id]! }))} value={saltId} onChange={setSaltId} />
      {status}
      <CoefficientFigure run={run} salt={salt} />
      <Rows id="value" min={600} head={["m, mol/kg", "γ± measured", "Pitzer", "eNRTL", "φ measured", "Pitzer", "eNRTL"]} rows={SHOWN_M[salt.id].map((m) => {
        const r = table.rows.find((x) => x.m === m)!, a = valueAt(run, salt, "pitzer", m), b = valueAt(run, salt, "enrtl", m), d = salt.id === "NaCl" || salt.id === "KCl" ? 3 : 4;
        return { key: String(m), cells: [String(m), fx(r.gamma, d), fx(a?.gamma, 4), fx(b?.gamma, 4), fx(r.phi, d), fx(a?.phi, 4), fx(b?.phi, 4)] };
      })} />
      <DeviationFigure run={run} salt={salt} />
    </Panel>
  );
  const aadCard = (
    <Panel id="aad" title="Average absolute deviation of the four salts" origin={["engine", "reference", "page"]}
      note="over every row of each measured table; the engine prints the same means for Pitzer">
      <Rows id="aad" min={560} head={["salt", "rows", "range, mol/kg", "γ±: Pitzer, %", "γ±: eNRTL, %", "φ: Pitzer, %", "φ: eNRTL, %"]} rows={SBS_SALTS.map((s) => {
        const t = tableOf(s), d = (k: PairModel, w: "gamma" | "phi"): string => fx(modelDeviation(runOf(s.id), s, k, w)?.aadPct, 2);
        return { key: s.id, cells: [SALT_NAME[s.id], t.rows.length, `${t.rows[0]!.m} to ${lastRow(s)}`, d("pitzer", "gamma"), d("enrtl", "gamma"), d("pitzer", "phi"), d("enrtl", "phi")] };
      })} />
    </Panel>
  );

  const partCard = (
    <Panel id="difference" title="Difference of the two models" origin={["engine", "page", "reference"]} note="the difference is the page's, from the two engine curves of each salt; the range is the one the eNRTL record declares">
      {status}
      <DifferenceFigure runOf={runOf} />
      <Rows id="difference" min={560} head={["salt", "last measured row, mol/kg", "range on the eNRTL record, mol/kg", "largest difference up to that row, %", "at, mol/kg", "difference at 6 mol/kg, %"]} rows={SBS_SALTS.map((s) => {
        const w = enrtlWindow(s), big = largestInside(runOf(s.id), s);
        return { key: s.id, cells: [SALT_NAME[s.id], lastRow(s), w ? `${w.lo} to ${w.hi}` : "left open", signed(big?.pct, 1), fx(big?.m, 2), signed(atEnd(runOf(s.id), s), 1)] };
      })} />
    </Panel>
  );
  const cacl2 = runOf("CaCl2");
  const weighCard = (
    <Panel id="weighings" title="Calcium chloride beyond the record" origin={["engine", "reference", "page"]} note="both models at the weighed molalities; measured: Stokes (1945), as tabulated by Staples and Nuttall (1977)">
      <WeighingsFigure run={cacl2} />
      <Rows id="weighed" min={480} head={["m, mol/kg", "φ from the weighing", "Pitzer", "deviation, %", "eNRTL", "deviation, %"]} rows={WEIGHED_SHOWN.map((m) => {
        const w = WEIGHED.find((r) => r.m === m)!, phi = 2 * w.mRef * w.phiRef / (3 * m), a = weighedAt(cacl2, "pitzer", m)?.phi, b = weighedAt(cacl2, "enrtl", m)?.phi;
        return { key: String(m), cells: [fx(m, 3), fx(phi, 4), fx(a, 4), signed(a === undefined ? NaN : diffPct(a, phi), 1), fx(b, 4), signed(b === undefined ? NaN : diffPct(b, phi), 1)] };
      })} />
    </Panel>
  );
  const misses = SBS_SALTS.flatMap((s) => sharedMisses(runOf(s.id), s).map((r) => ({ s, ...r })));
  const missCard = (
    <Panel id="misses" title="Rows that both models miss together" origin={["engine", "reference", "page"]} note="the measured rows of the four salts where each model deviates, on the same side, by more than the two differ">
      <Rows id="miss" head={["salt", "m, mol/kg", "Pitzer, %", "eNRTL, %", "difference of the two, %"]} rows={misses.map((r) => ({ key: `${r.s.id}|${r.m}`, cells: [SALT_NAME[r.s.id], r.m, signed(r.pitzer, 2), signed(r.enrtl, 2), signed(r.difference, 2)] }))} />
      <Text size="sm">The deviations of KCl are close to the last digit of its table.  Those of CaCl₂ at 1.5 mol/kg are well above it: the two models agree there better than either agrees with the measurement.</Text>
    </Panel>
  );

  const refit = (t: PairModel): { key: string; cells: React.ReactNode[] }[] => {
    const v = (k: string): number => fitValue(run, salt, t, k);
    return [
      { key: `${t}-record`, cells: [`${MODEL_LABEL[t]}, catalogue record`, fx(modelDeviation(run, salt, t, "gamma", true)?.aadPct, 2), fx(modelDeviation(run, salt, t, "phi", true)?.aadPct, 2), fx(heldOutMax(run, salt, t), 2)] },
      { key: `${t}-refit`, cells: [`${MODEL_LABEL[t]}, fitted here`, fx(v("heldOut_gamma_AAD_pct"), 2), fx(v("heldOut_phi_AAD_pct"), 2), fx(v("heldOut_max_pct"), 2)] },
    ];
  };
  const parameters = (t: PairModel): string => FIT_PARAMETERS[t].map((p) => `${p.label} = ${fx(fitValue(run, salt, t, p.key), p.digits)}`).join(", ");
  const sameRecord = salt.id === "CaCl2" || salt.id === "Na2SO4";
  const refitCard = (
    <Panel id="refit" title={`${name}: both models fitted to the measured table`} origin={["engine", "reference", "page"]}
      note="electrolyteFit for each model, run in the browser on the same table; the errors of the fits are the engine's, those of the catalogue records the page's, on the same rows; the salt is the one chosen above">
      {status}
      <Rows id="refit" min={520} head={["on the rows kept aside", "mean deviation of γ±, %", "mean deviation of φ, %", "largest, %"]} rows={[...refit("pitzer"), ...refit("enrtl")]} />
      <Text size="sm" data-fit-parameters="">Each fit used {fx(fitValue(run, salt, "pitzer", "nFit"), 0)} rows and kept {fx(fitValue(run, salt, "pitzer", "nHeldOut"), 0)} aside.  Pitzer: {parameters("pitzer")}.  eNRTL: {parameters("enrtl")}.</Text>
      {sameRecord && <Text size="sm">The two eNRTL lines are equal because the catalogue record of {name} came from this same fit.  That is a check of the bookkeeping and adds no evidence.</Text>}
    </Panel>
  );

  const problems = (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["engine", "reference", "page"]} note="values of the runs above and measured rows; each solution shows its arithmetic" />
      {SBS_PROBLEMS.map((p) => {
        const sol = problemSolution(p, runOf);
        return (
          <Box key={p.n} p="xs" data-problem={p.n} style={{ border: `1px solid ${GRID}`, borderRadius: 6 }}>
            <Title order={5}>Problem {p.n}. {p.title}</Title>
            <Text size="sm" mt={4} data-problem-statement="">{sol ? sol.statement : "The engine is running."}</Text>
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
  const section = (id: string, n: number, ...cards: React.ReactNode[]): LessonBlock => ({ id, title: SBS_STEPS[n - 1]!.title, pieces: [{ kind: "step", n }, ...cards.map(node)] });
  const blocks: LessonBlock[] = [
    section("roles", 1, rolesCard),
    section("one-salt", 2, saltCard, aadCard),
    section("part", 3, partCard, weighCard, missCard),
    section("refit", 4, refitCard),
    section("enthalpy", 5),
    { id: "problems", title: "Problems", pieces: [node(problems)] },
  ];
  const doc: LessonDoc = {
    form: "handbook",
    title: SBS_TITLE, question: SBS_OPENING, steps: SBS_STEPS, quiz: [], limits: SBS_LIMITS, blocks,
  };
  return <LessonDocument tool="electrolyte-side-by-side" doc={doc} />;
}

export default ElectrolyteSideBySideTool;
