/*---------------------------------------------------------------------------*       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \|//      H eat-transfer | https://choupo.org
     \\|///     O perations    |
      \|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  ElectrolyteEngineeringTool -- "Engineering family of electrolyte activity
  models", chapter 2 of the section "Electrolyte activity models" (C704).

  THE TASK: for a salt, state what Bromley (one parameter per salt) and
  Meissner (one reduced curve per salt) give for the mean activity
  coefficient beside Pitzer, how far each is from the evaluated table of the
  tree at 25 C, and where the three part.

  WHAT IS THE ENGINE'S.  One `ionActivity` run per salt, three operations
  (pitzerHMW, bromley, meissner) on a grid of 0.1 mol/kg to 6 mol/kg, each
  scored against the salt's table by the engine (gamma_AAD_pct); the notes of
  the run (B, q, the ionic-strength class) are read from its structured
  result.  WHAT IS THE PAGE'S: three declared steps, each a definition -- the
  reduced coefficient Gamma = gamma^(1/|z+ z-|), a per-cent difference of
  two engine values, a maximum over the grid -- and nothing else.  Every
  panel says which is which.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { Box, SegmentedControl, Select, Stack, Table, Text, Title } from "@mantine/core";

import { useCaseFilesRun } from "../../case/methodRun.js";
import { filesToCaseFiles } from "../../cases/tutorials.js";
import { ink } from "../../theme/inks.js";
import { EM_SALTS, ionicStrength, type SaltDef } from "../../case/electrolyteModels.js";
import {
  ES_CASE_NAME, ES_FAMILIES, ES_FAMILY_LABEL, ES_M_MAX, ES_T_25, diffPct, ionActivityCaseFiles, meissnerImax,
  meissnerQ, pairNote, pointAt, readCurve, readDiagnostic, reducedGamma, type EsFamily, type EsPoint, type EsRun,
} from "../../case/electrolyteSection.js";
import { measuredTable, scoreDataset } from "./electrolyteModelsData.js";
import { OriginMark } from "./origin.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { EE_LIMITS, EE_OPENING, EE_PROBLEMS, EE_STEPS, type EeProblem } from "./electrolyteEngineeringLesson.js";
import {
  Legend, Panel, Plot, Status, Wide, fmt, pct, tableCite, type Line, type SeriesStyle,
} from "./ElectrolyteModelsTool.js";

const GRID = "var(--mantine-color-default-border)";
const SALT_SHORT: Record<string, string> = { NaCl: "NaCl", KCl: "KCl", CaCl2: "CaCl₂", Na2SO4: "Na₂SO₄" };

const styles = (): Record<EsFamily, SeriesStyle> => ({
  pitzerHMW: { key: "pitzerHMW", label: "Pitzer", color: ink("info") },
  bromley: { key: "bromley", label: "Bromley", color: ink("success"), dash: "10 4" },
  meissner: { key: "meissner", label: "Meissner", color: ink("warning"), dash: "4 3" },
});

/** The molalities the selector offers and the rows of the band table: the states of the problems lie outside both. */
export const MOLALITY_CHOICES = ["0.5", "1", "2", "3", "4", "5", "6"] as const;
export const BAND_GRID = [1, 2, 3, 6] as const;

type FamilyChoice = "both" | "bromley" | "meissner";
const shown = (c: FamilyChoice): EsFamily[] => c === "both" ? ["bromley", "meissner"] : [c];

/** The statement and the worked solution of a problem, from the engine's values at its state;
 *  exported so a test holds the numbers. */
export function problemSolution(p: EeProblem, run: EsRun | null):
  { statement: string; lines: string[]; error: string } | null {
  const s = EM_SALTS.find((x) => x.id === p.salt)!;
  const v = ES_FAMILIES.map((f) => pointAt(readCurve(run, s, f), p.m)?.gamma);
  if (v.some((x) => x === undefined)) return null;
  const [P, Bm, M] = v as [number, number, number];
  const f4 = (x: number): string => x.toFixed(4);
  const I = ionicStrength(s, p.m);
  const zz = s.zc * s.za;
  if (p.n === 1)
    return {
      statement: `${s.label} at ${p.m} mol/kg and 25 °C: the engine returns γ± = ${f4(P)} under Pitzer, ${f4(Bm)} under `
        + `Bromley and ${f4(M)} under Meissner. State the difference of each engineering family from Pitzer, in per cent, `
        + `and say whether the table of the tree can arbitrate.`,
      lines: [
        `Bromley: 100 × (${f4(Bm)} / ${f4(P)} − 1) = ${diffPct(Bm, P).toFixed(1)} %.`,
        `Meissner: 100 × (${f4(M)} / ${f4(P)} − 1) = ${diffPct(M, P).toFixed(1)} %.`,
        `The evaluated table of ${s.id} ends at ${measuredTable(s).rows[measuredTable(s).rows.length - 1]!.m} mol/kg, `
          + `below ${p.m} mol/kg: nothing in the tree measures the salt here, so neither family is judged right; `
          + `the spread is an error bar on the answer, and a lower bound on it.`,
      ],
      error: "Calling the family with the larger difference the wrong one: the reference is another model, not a measurement.",
    };
  return {
    statement: `${s.label} at ${p.m} mol/kg and 25 °C: γ± = ${f4(P)} under Pitzer, ${f4(Bm)} under Bromley and ${f4(M)} `
      + `under Meissner. Find the ionic strength and the reduced coefficient Γ of each family.`,
    lines: [
      `I = ½ (${s.nuC} × ${p.m} × ${s.zc}² + ${s.nuA} × ${p.m} × ${s.za}²) = ${I.toFixed(2)} mol/kg.`,
      `z₊z₋ = ${zz}, so Γ = γ±^(1/${zz}): Pitzer ${reducedGamma(P, s).toFixed(4)}, Bromley ${reducedGamma(Bm, s).toFixed(4)}, `
        + `Meissner ${reducedGamma(M, s).toFixed(4)}.`,
      `The spread of Γ is ${(100 * (Math.max(...[P, Bm, M].map((g) => reducedGamma(g, s)))
        / Math.min(...[P, Bm, M].map((g) => reducedGamma(g, s))) - 1)).toFixed(1)} % against `
        + `${(100 * (Math.max(P, Bm, M) / Math.min(P, Bm, M) - 1)).toFixed(1)} % in γ±: the reduction by the charge product compresses the scale.`,
    ],
    error: "Using the molality in place of the ionic strength, or the charge of one ion in place of the product z₊z₋.",
  };
}

export function ElectrolyteEngineeringTool({ runs }: { runs?: Readonly<Record<string, EsRun>> } = {}): JSX.Element {
  const STYLE = styles();
  const [saltId, setSaltId] = useState<string>(EM_SALTS[2]!.id);
  const [choice, setChoice] = useState<FamilyChoice>("both");
  const [mPick, setMPick] = useState<string>("3");
  const s: SaltDef = EM_SALTS.find((x) => x.id === saltId)!;

  //  One run per salt, started on open; with `runs` given (a recorded fixture) none is started.
  const hooks = EM_SALTS.map((x) => useCaseFilesRun(
    runs ? null : () => filesToCaseFiles(ES_CASE_NAME, ionActivityCaseFiles(x, ES_T_25, scoreDataset(x))),
    `ES|${x.id}`, "choupoProps"));
  const runOf = (x: SaltDef): EsRun | null => runs ? runs[x.id] ?? null
    : (hooks[EM_SALTS.indexOf(x)]!.result as EsRun | null);
  const run = runOf(s);
  const hook = hooks[EM_SALTS.indexOf(s)]!;

  const table = useMemo(() => measuredTable(s), [s]);
  const mTable = table.rows[table.rows.length - 1]!.m;
  const curves = useMemo(() => Object.fromEntries(ES_FAMILIES.map((f) => [f, readCurve(run, s, f)])) as Record<EsFamily, EsPoint[]>,
    [run, s]);
  const mSel = Number(mPick);
  const at = (f: EsFamily): EsPoint | null => pointAt(curves[f], mSel);
  const drawn: EsFamily[] = ["pitzerHMW", ...shown(choice)];
  const asLine = (f: EsFamily, w: (p: EsPoint) => number, x: (p: EsPoint) => number): Line =>
    ({ style: STYLE[f], pts: curves[f].map((p) => [x(p), w(p)]) });
  const allG = ES_FAMILIES.flatMap((f) => curves[f].map((p) => p.gamma));
  const gMax = Math.max(1.05, ...allG.filter((g) => g < 3));
  const gMin = Math.min(1, ...allG);
  const allR = ES_FAMILIES.flatMap((f) => curves[f].map((p) => reducedGamma(p.gamma, s)));
  const measured: [number, number][] = table.rows.map((r) => [r.m, r.gamma]);
  const bNote = pairNote(run, "bromley", s), qNote = pairNote(run, "meissner", s);
  const Imax = meissnerImax(run, s);

  const bench = (
    <Stack gap="sm" data-card="bench">
      <Panel title="Salt, family and molality" origin="assumption"
        originNote="the salt, the families drawn and the molality of the tables are set here; every figure and table follows them">
        <Box>
          <Text size="xs" mb={2}>salt</Text>
          <SegmentedControl fullWidth data={EM_SALTS.map((x) => ({ value: x.id, label: SALT_SHORT[x.id] ?? x.id }))}
            value={saltId} onChange={setSaltId} />
        </Box>
        <Box>
          <Text size="xs" mb={2}>engineering family drawn beside Pitzer</Text>
          <SegmentedControl fullWidth data={[{ value: "both", label: "both" }, { value: "bromley", label: "Bromley" },
            { value: "meissner", label: "Meissner" }]} value={choice} onChange={(v) => setChoice(v as FamilyChoice)} />
        </Box>
        <Select label="molality of the tables, mol/kg" data={[...MOLALITY_CHOICES]} value={mPick}
          onChange={(v) => { if (v) setMPick(v); }} allowDeselect={false} style={{ maxWidth: 220 }} />
        <Text size="sm">
          {s.label}: {s.nuC} {s.cation} and {s.nuA} {s.anion} per formula unit, so I = {fmt(ionicStrength(s, 1), 0)} m.
          Measured table: {table.rows.length} rows to {fmt(mTable, 2)} mol/kg; the shaded part of the figure lies beyond it.
        </Text>
      </Panel>
      <Panel title="Mean activity coefficient: three engine families against the evaluated table"
        origin={["engine", "reference"]}
        originNote="each curve is an ionActivity operation of choupoProps at 25 °C; the dots are the evaluated table of the tree">
        <Status busy={hook.busy} err={hook.err} what="engine run in progress: three ionActivity operations" />
        <Plot aria="mean activity coefficient of three families" logX={false} x0={0} x1={ES_M_MAX}
          y0={Math.max(0, gMin * 0.8)} y1={gMax * 1.1} shadeFrom={mTable}
          xLabel="m, mol/kg" yLabel="γ±"
          lines={[...drawn].reverse().map((f) => asLine(f, (p) => p.gamma, (p) => p.m))}
          dots={{ label: "measured", pts: measured }} />
        <Legend items={drawn.map((f) => STYLE[f])} dotLabel={`measured: ${tableCite(table)}`} />
        <Text size="xs" c="dimmed" style={{ overflowWrap: "anywhere" }}>
          Engine notes of this run. Bromley: {bNote ? bNote.message : "—"}. Meissner: {qNote ? qNote.message : "—"}.
        </Text>
      </Panel>
    </Stack>
  );

  // ---- section 1: the three values at the chosen molality -----------------------------------
  const pP = at("pitzerHMW");
  const valuesTable = (
    <Panel title={`Mean activity coefficient of ${s.label} at ${fmt(mSel, 1)} mol/kg`} origin={["engine", "page"]}
      originNote="the three values are engine runs; the difference from Pitzer is the page's arithmetic, 100 (x / Pitzer − 1)">
      <Wide>
        <Table fz="xs" striped withTableBorder style={{ minWidth: 420 }}>
          <Table.Thead><Table.Tr>
            <Table.Th>family</Table.Th><Table.Th>γ±</Table.Th><Table.Th>difference from Pitzer</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {ES_FAMILIES.map((f) => {
              const p = at(f);
              return (
                <Table.Tr key={f}>
                  <Table.Td><Text span size="xs" fw={700} c={STYLE[f].color}>{ES_FAMILY_LABEL[f]}</Text></Table.Td>
                  <Table.Td>{p ? fmt(p.gamma, 4) : "—"}</Table.Td>
                  <Table.Td>{p && pP && f !== "pitzerHMW" ? pct(diffPct(p.gamma, pP.gamma), 1) : "—"}</Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Wide>
    </Panel>
  );

  // ---- section 2: the reduced scale ----------------------------------------------------------
  const reducedFig = (
    <Panel title="Reduced activity coefficient against the ionic strength" origin={["engine", "page", "reference"]}
      originNote="γ± is the engine's; Γ = γ±^(1/(z₊z₋)) is the definition of the page; the dots are the evaluated table reduced the same way">
      <Plot aria="reduced activity coefficient" logX={false} x0={0} x1={ionicStrength(s, ES_M_MAX)}
        shadeFrom={ionicStrength(s, mTable)}
        y0={Math.max(0, Math.min(1, ...allR) * 0.8)}
        y1={Math.min(2.5, Math.max(1.05, ...allR) * 1.1)}
        xLabel="I, mol/kg" yLabel="Γ"
        lines={[...drawn].reverse().map((f) => asLine(f, (p) => reducedGamma(p.gamma, s), (p) => ionicStrength(s, p.m)))}
        dots={{ label: "measured", pts: table.rows.map((r) => [ionicStrength(s, r.m), reducedGamma(r.gamma, s)] as [number, number]) }} />
      <Legend items={drawn.map((f) => STYLE[f])} dotLabel={`measured: ${tableCite(table)}`} />
      <Text size="sm">
        Meissner's q for this pair, as the engine states it: {Number.isFinite(meissnerQ(run, s)) ? fmt(meissnerQ(run, s), 3) : "—"}.
      </Text>
    </Panel>
  );

  // ---- section 3: the AAD of every salt --------------------------------------------------------
  const aadTable = (
    <Panel title="Mean absolute deviation from the evaluated table, per salt" origin={["engine", "reference"]}
      originNote="gamma_AAD_pct is the engine's own diagnostic of each ionActivity operation scored against the table of the tree">
      <Wide>
        <Table fz="xs" striped withTableBorder style={{ minWidth: 520 }}>
          <Table.Thead><Table.Tr>
            <Table.Th>salt</Table.Th><Table.Th>rows</Table.Th><Table.Th>scored on</Table.Th>
            {ES_FAMILIES.map((f) => <Table.Th key={f}>{ES_FAMILY_LABEL[f]}, %</Table.Th>)}
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {EM_SALTS.map((x) => {
              const r = runOf(x);
              return (
                <Table.Tr key={x.id} data-aad-row={x.id}>
                  <Table.Td>{SALT_SHORT[x.id] ?? x.id}</Table.Td>
                  <Table.Td>{fmt(readDiagnostic(r, x, "bromley", "gamma_nMeas"), 0)}</Table.Td>
                  <Table.Td>{scoreDataset(x).source}</Table.Td>
                  {ES_FAMILIES.map((f) => <Table.Td key={f}>{fmt(readDiagnostic(r, x, f, "gamma_AAD_pct"), 2)}</Table.Td>)}
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="xs" c="dimmed">
        Every family was run at exactly the molalities of the rows named in the last column, the rows the published
        cases score against; the dots of the figure are the curated table of the tree, a different list of rows, and
        carry no deviation of their own. Each value scores the quality of a fit to data of the same salt at 25 °C,
        not a prediction.
      </Text>
    </Panel>
  );

  // ---- section 4: the band ------------------------------------------------------------------------
  const grid = BAND_GRID;
  const bandTable = (
    <Panel title={`Where the families part: ${s.label}`} origin={["engine", "page"]}
      originNote="values are engine runs; each difference is the page's arithmetic, 100 (x / Pitzer − 1)">
      <Wide>
        <Table fz="xs" striped withTableBorder style={{ minWidth: 520 }}>
          <Table.Thead><Table.Tr>
            <Table.Th>m, mol/kg</Table.Th><Table.Th>I, mol/kg</Table.Th>
            <Table.Th>Bromley from Pitzer</Table.Th><Table.Th>Meissner from Pitzer</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {grid.map((m) => {
              const P = pointAt(curves.pitzerHMW, m), Bm = pointAt(curves.bromley, m), M = pointAt(curves.meissner, m);
              return (
                <Table.Tr key={m} data-band-row={m}>
                  <Table.Td>{m}{m > mTable ? " (beyond the table)" : ""}</Table.Td>
                  <Table.Td>{fmt(ionicStrength(s, m), 1)}</Table.Td>
                  <Table.Td>{P && Bm ? pct(diffPct(Bm.gamma, P.gamma), 1) : "—"}</Table.Td>
                  <Table.Td>{P && M ? pct(diffPct(M.gamma, P.gamma), 1) : "—"}</Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="sm">
        {Number.isFinite(Imax)
          ? `The engine warns that the ionic strength of this run exceeds the maximum-I class of Meissner's curve for this pair, ${Imax} mol/kg: an extrapolation.`
          : "The engine printed no extrapolation note for Meissner's curve on this pair."}
        {" "}Past the last row of the table, {fmt(mTable, 2)} mol/kg, the figure is shaded.
      </Text>
    </Panel>
  );

  // ---- section 5: the self-tests (fixed states, independent of the salt chosen) ----------------
  const selfTests: { f: EsFamily; name: string; what: string }[] = [
    { f: "bromley", name: "dev_bromley_eq4", what: "γ± against equation (4)" },
    { f: "bromley", name: "dev_bromley_eq5", what: "φ against equation (5)" },
    { f: "bromley", name: "dev_bromley_gibbsDuhem", what: "Gibbs-Duhem by finite difference" },
    { f: "meissner", name: "dev_meissner_split", what: "per-ion split against the reduced curve" },
    { f: "meissner", name: "dev_meissner_gibbsDuhem", what: "Gibbs-Duhem by finite difference" },
  ];
  const selfTable = (
    <Panel title="The engine's self-test on NaCl, CaCl₂ and Na₂SO₄" origin="engine"
      originNote="Bromley::verify and Meissner::verify run on those three salts at fixed ionic strengths in every run, whatever the salt chosen above; each deviation is a diagnostic read from the structured result">
      <Wide>
        <Table fz="xs" striped withTableBorder style={{ minWidth: 420 }}>
          <Table.Thead><Table.Tr><Table.Th>family</Table.Th><Table.Th>diagnostic</Table.Th><Table.Th>checks</Table.Th><Table.Th>deviation</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {selfTests.map((t) => (
              <Table.Tr key={t.name} data-selftest={t.name}>
                <Table.Td>{ES_FAMILY_LABEL[t.f]}</Table.Td>
                <Table.Td><Text span size="xs" ff="monospace">{t.name}</Text></Table.Td>
                <Table.Td>{t.what}</Table.Td>
                <Table.Td>{(() => { const v = readDiagnostic(run, s, t.f, t.name); return Number.isFinite(v) ? v.toExponential(2) : "—"; })()}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Wide>
    </Panel>
  );

  // ---- problems -------------------------------------------------------------------------------------------
  const problems = (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["engine", "page"]}
        arithmetic="a per-cent difference, the ionic strength and Γ = γ±^(1/(z₊z₋)), evaluated on the engine's values of each statement" />
      {EE_PROBLEMS.map((p) => {
        const sol = problemSolution(p, runOf(EM_SALTS.find((x) => x.id === p.salt)!));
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
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: EE_STEPS.find((x) => x.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    { id: "one-parameter", title: EE_STEPS[0]!.title, pieces: [node(bench), { kind: "step", n: 1 }, node(valuesTable)] },
    section("reduced", 2, node(reducedFig)),
    section("tables", 3, node(aadTable)),
    section("band", 4, node(bandTable)),
    section("self-tests", 5, node(selfTable)),
    { id: "problems", title: "Problems", pieces: [node(problems)] },
  ];
  const doc: LessonDoc = {
    form: "handbook", title: "Engineering family of electrolyte activity models", question: EE_OPENING,
    steps: EE_STEPS, quiz: [], limits: EE_LIMITS, blocks,
  };
  return <LessonDocument tool="electrolyte-engineering" doc={doc} />;
}

export default ElectrolyteEngineeringTool;
