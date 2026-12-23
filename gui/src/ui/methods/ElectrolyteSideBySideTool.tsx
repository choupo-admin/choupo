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
  ElectrolyteSideBySideTool -- "Two models side by side", chapter 5 of the
  section "Electrolyte activity models" (C704).

  THE TASK: read the disagreement of two models as the range of two predictions on a result:
  the table the engine prints for `compareWith bromley;`, the map of the
  difference over molality and temperature, what it is worth in a
  reverse-osmosis vessel, a state where three families answer and none can be
  right, and the selection table.

  WHAT IS THE ENGINE'S.  `speciate` operations with `compareWith bromley;`
  (the three states of the published case and the reader's state); the
  `ionActivity` grid of chapter 4 (Pitzer-HMW and Bromley over molality and
  temperature); Na2SO4 to 6 mol/kg on three families.  WHAT IS RECORDED: the
  two reverse-osmosis twins, read from their published `expected` files.
  WHAT IS THE PAGE'S: a per-cent difference of two engine values, a
  difference of two recoveries in points, a largest molality over a grid.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, SegmentedControl, Select, Stack, Table, Text, Title } from "@mantine/core";

import { useCaseFilesRun } from "../../case/methodRun.js";
import { filesToCaseFiles } from "../../cases/tutorials.js";
import { ink } from "../../theme/inks.js";
import { ES_CASE_NAME, ES_FAMILY_LABEL, diffPct, type EsFamily, type EsRun } from "../../case/electrolyteSection.js";
import { OriginMark } from "./origin.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { SBS_LIMITS, SBS_OPENING, SBS_PROBLEMS, SBS_STEPS, type SbsProblem } from "./electrolyteSideBySideLesson.js";
import {
  BOTH_FAMILIES, BOTH_M, BOTH_T_C, RO_BROMLEY_DIR, RO_ELEMENTS, RO_PITZER_DIR, RO_SHOWN, SBS_CASE_DIR, SBS_SALTS, SBS_USER_OP,
  SELECTION_BANDS, SELECTION_T_C, SHIPPED_STATES, bothGamma, bothWrongCaseFiles, largestWithin, roPoints, roRecovery, sbsRow,
  sbsShippedFiles, sbsUserFiles, type SbsRow, type SbsSalt, type SbsState,
} from "./electrolyteSideBySideData.js";
import { WINDOW_SALTS, pairSpanNote, windowCaseFiles, windowGamma, type WindowSalt } from "./electrolyteTemperatureData.js";
import { Panel, Plot, Status, Wide, fmt, pct, type Line, type SeriesStyle } from "./ElectrolyteModelsTool.js";

const GRID = "var(--mantine-color-default-border)";

/** The recorded runs a test (or a screenshot) mounts the page with; with them given, none is started. */
export interface SbsRuns {
  shipped?: EsRun; both?: EsRun;
  /** Per salt id: the Pitzer / Bromley grid of chapter 4. */
  window?: Readonly<Record<string, EsRun>>;
  /** Per `${salt id}|${m}|${celsius}`: the reader's state. */
  user?: Readonly<Record<string, EsRun>>;
}

/** The molalities and temperatures the selectors offer; the problems use others. */
export const SBS_MOLALITY_CHOICES = ["0.5", "1", "2", "3"] as const;
export const SBS_TEMPERATURE_CHOICES = ["25", "60", "100"] as const;
export const SBS_DEFAULT = { salt: "CaCl2", m: "2", tc: "100" } as const;
export const userKey = (salt: string, m: string | number, tc: string | number): string => `${salt}|${m}|${tc}`;
const MAP_T = [25, 60, 100] as const;
const MAP_STYLE: Record<number, SeriesStyle> = {
  25: { key: "t25", label: "25 °C", color: ink("info") },
  60: { key: "t60", label: "60 °C", color: ink("success"), dash: "10 4" },
  100: { key: "t100", label: "100 °C", color: ink("warning"), dash: "4 3" },
};
const winSalt = (id: string): WindowSalt => WINDOW_SALTS.find((s) => s.id === id)!;
const f4 = (x: number): string => x.toFixed(4);

/** The statement and the worked solution of a problem, from the engine's values at its state;
 *  exported so a test holds the numbers. */
export function problemSolution(p: SbsProblem, runs: { window: EsRun | null }): { statement: string; lines: string[]; error: string } | null {
  if (p.n === 1)
  {
    const P = windowGamma(runs.window, p.tc, "pitzerHMW", p.m), B = windowGamma(runs.window, p.tc, "bromley", p.m);
    if (!Number.isFinite(P) || !Number.isFinite(B)) return null;
    const half = Math.abs(B - P) / 2;
    return {
      statement: `NaCl at ${p.m} mol/kg and ${p.tc} °C: the engine returns γ± = ${f4(P)} under Pitzer-HMW and ${f4(B)} under Bromley. `
        + `Report the activity coefficient with the range the two models give, and say what the range does and does not tell.`,
      lines: [
        `Difference: 100 × (${f4(B)} / ${f4(P)} − 1) = ${diffPct(B, P).toFixed(1)} %.`,
        `Reported: the range of the two predictions, ${f4(Math.min(P, B))} to ${f4(Math.max(P, B))} (the mid-point ${f4((P + B) / 2)} with the half-spread ${f4(half)} is a way to write the range, not an error estimate), or Pitzer-HMW with the relative difference beside it.`,
        `The two predictions span ${f4(Math.min(P, B))} to ${f4(Math.max(P, B))}. At least one of them differs from the true value by ${f4(half)} or more (triangle inequality: max(|a - t|, |b - t|) >= |a - b| / 2). Their spread alone gives neither the error of the midpoint nor a coverage probability, and a common systematic error can leave both wrong while they nearly coincide; both were also fitted to overlapping tables. Check the property against independent data and examine how the model choice affects the design quantity (below).`,
      ],
      error: "Calling the half-difference the error of the answer, or a lower bound on the uncertainty: the true value can lie outside the interval the two models span, or equal one of the two predictions.",
    };
  }
  const e = p.element;
  const rp = roRecovery("pitzer", e), rb = roRecovery("bromley", e);
  if (!Number.isFinite(rp) || !Number.isFinite(rb)) return null;
  const e1 = roPoints(1), e7 = roPoints(7);
  const peak = RO_ELEMENTS.reduce((k, x) => (Math.abs(roPoints(x)) > Math.abs(roPoints(k)) ? x : k), 1);
  return {
    statement: `In the published twins of the reverse-osmosis stage, the cumulative recovery after element ${e} of the vessel is `
      + `${(100 * rp).toFixed(3)} % under Pitzer-HMW and ${(100 * rb).toFixed(3)} % under Bromley. Find the difference in percentage points, `
      + `and say where along the vessel the difference is largest.`,
    lines: [
      `Difference: ${(100 * rb).toFixed(3)} − ${(100 * rp).toFixed(3)} = ${roPoints(e).toFixed(3)} points.`,
      `After element 1 the difference is ${e1.toFixed(3)} points, after the last element ${e7.toFixed(3)}, and its largest magnitude over the seven elements is ${Math.abs(roPoints(peak)).toFixed(3)} points after element ${peak}: it does not grow with the recovery.`,
      `Every one is below a tenth of a point: the unit reads the water activity, and the two families agree on it much better than on the ion coefficients.`,
    ],
    error: "Reading the difference of the activity coefficients (per cent) as the difference of the recovery (points): the unit sees the water activity.",
  };
}

export function ElectrolyteSideBySideTool({ runs }: { runs?: SbsRuns } = {}): JSX.Element {
  const [saltId, setSaltId] = useState<string>(SBS_DEFAULT.salt);
  const [mPick, setMPick] = useState<string>(SBS_DEFAULT.m);
  const [tcPick, setTcPick] = useState<string>(SBS_DEFAULT.tc);
  const salt: SbsSalt = SBS_SALTS.find((s) => s.id === saltId)!;
  const userState: SbsState = { op: SBS_USER_OP, salt, m: Number(mPick), tc: Number(tcPick) };

  const shippedHook = useCaseFilesRun(runs ? null : () => filesToCaseFiles(ES_CASE_NAME, sbsShippedFiles()), "SBS|shipped", "choupoProps");
  const userHook = useCaseFilesRun(runs ? null : () => filesToCaseFiles(ES_CASE_NAME, sbsUserFiles(userState)),
    `SBS|user|${saltId}|${mPick}|${tcPick}`, "choupoProps");
  const bothHook = useCaseFilesRun(runs ? null : () => filesToCaseFiles(ES_CASE_NAME, bothWrongCaseFiles()), "SBS|both", "choupoProps");
  const winHooks = SBS_SALTS.map((x) => useCaseFilesRun(runs ? null : () => filesToCaseFiles(ES_CASE_NAME, windowCaseFiles(winSalt(x.id))),
    `SBS|win|${x.id}`, "choupoProps"));
  const shippedRun = (runs ? runs.shipped ?? null : shippedHook.result) as EsRun | null;
  const userRun = (runs ? runs.user?.[userKey(saltId, mPick, tcPick)] ?? null : userHook.result) as EsRun | null;
  const bothRun = (runs ? runs.both ?? null : bothHook.result) as EsRun | null;
  const winRunOf = (id: string): EsRun | null => (runs ? runs.window?.[id] ?? null
    : winHooks[SBS_SALTS.findIndex((s) => s.id === id)]!.result as EsRun | null);
  const winRun = winRunOf(saltId);

  // ---- section 1: the engine's table -------------------------------------------------------------------------
  const tableRows = (list: readonly SbsState[], run: EsRun | null, attr: string): JSX.Element => (
    <Wide>
      <Table fz="xs" striped withTableBorder style={{ minWidth: 640 }}>
        <Table.Thead><Table.Tr>
          <Table.Th>state</Table.Th><Table.Th>pair</Table.Th><Table.Th>Pitzer γ±</Table.Th><Table.Th>Bromley γ±</Table.Th>
          <Table.Th>difference</Table.Th><Table.Th>Pitzer a_w</Table.Th><Table.Th>Bromley a_w</Table.Th><Table.Th>T sentences</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {list.map((st) => {
            const r: SbsRow | null = sbsRow(run, st.op, st.salt);
            return (
              <Table.Tr key={st.op} {...{ [attr]: st.op }}>
                <Table.Td>{st.salt.label} {st.m} mol/kg, {st.tc} °C</Table.Td>
                <Table.Td>{st.salt.cation}-{st.salt.anion}</Table.Td>
                <Table.Td>{r ? f4(r.gPitzer) : "—"}</Table.Td><Table.Td>{r ? f4(r.gBromley) : "—"}</Table.Td>
                <Table.Td>{r ? pct(r.diffPct, 1) : "—"}</Table.Td>
                <Table.Td>{r ? r.aw.toFixed(5) : "—"}</Table.Td><Table.Td>{r ? r.awBromley.toFixed(5) : "—"}</Table.Td>
                <Table.Td>{r ? fmt(r.tNotes, 0) : "—"}</Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </Table>
    </Wide>
  );
  const shippedPanel = (
    <Panel title="The three states of the published case" origin={["engine", "reference"]}
      originNote={`three speciate operations with compareWith bromley; the rows are the sbs_ diagnostics of the engine, equal to the recorded rows of ${SBS_CASE_DIR}/expected`}>
      <Status busy={shippedHook.busy} err={shippedHook.err} what="engine run in progress: three speciate operations" />
      {tableRows(SHIPPED_STATES, shippedRun, "data-sbs-row")}
    </Panel>
  );
  const userNote = pairSpanNote(userRun, `${salt.cation}-${salt.anion}`);
  const userRowNow = sbsRow(userRun, SBS_USER_OP, salt);
  const userPanel = (
    <Stack gap="sm">
      <Panel title="A state set by the reader" origin="assumption"
        originNote="the salt, the molality and the temperature are set here; the table, the map and the selection follow the salt">
        <Box>
          <Text size="xs" mb={2}>salt</Text>
          <SegmentedControl fullWidth data={SBS_SALTS.map((x) => ({ value: x.id, label: x.label }))} value={saltId} onChange={setSaltId} />
        </Box>
        <Select label="molality, mol/kg" data={[...SBS_MOLALITY_CHOICES]} value={mPick}
          onChange={(v) => { if (v) setMPick(v); }} allowDeselect={false} style={{ maxWidth: 220 }} />
        <Select label="temperature, °C" data={[...SBS_TEMPERATURE_CHOICES]} value={tcPick}
          onChange={(v) => { if (v) setTcPick(v); }} allowDeselect={false} style={{ maxWidth: 220 }} />
      </Panel>
      <Panel title={`${salt.label} at ${mPick} mol/kg and ${tcPick} °C`} origin="engine"
        originNote="one speciate operation with compareWith bromley; every value is the engine's">
        <Status busy={userHook.busy} err={userHook.err} what="engine run in progress: one speciate operation" />
        {tableRows([userState], userRun, "data-user-row")}
        <Text size="sm" data-sbs-sentence={userNote ? "yes" : "no"} style={{ overflowWrap: "anywhere" }}>
          {userNote ? <>The engine, in this run: Pitzer pair {salt.cation}-{salt.anion} {userNote}</>
            : "The engine printed no validity sentence for the Pitzer pair of this state."}
          {userRowNow ? ` The table above counts ${fmt(userRowNow.tNotes, 0)} temperature sentence(s); the sentence itself is in the run log.` : ""}
        </Text>
      </Panel>
    </Stack>
  );

  // ---- section 2: the map ------------------------------------------------------------------------------------------
  const MS = [0.5, 1, 1.5, 2, 2.5, 3];
  const mapPts = (tc: number): [number, number][] => MS.map((m) => [m, diffPct(windowGamma(winRun, tc, "bromley", m), windowGamma(winRun, tc, "pitzerHMW", m))] as [number, number])
    .filter(([, y]) => Number.isFinite(y));
  const allD = MAP_T.flatMap((tc) => mapPts(tc).map(([, y]) => y));
  const mapPanel = (
    <Panel title={`${salt.label}: Bromley from Pitzer-HMW against molality at three temperatures`} origin={["engine", "page"]}
      originNote="both gamma values are engine runs of the ionActivity grid of the chapter on temperature; the difference is the page's arithmetic, 100 (Bromley / Pitzer − 1)">
      <Status busy={winHooks[SBS_SALTS.findIndex((s) => s.id === saltId)]!.busy && !runs} err={null} what="engine run in progress: Pitzer and Bromley over temperature" />
      <Plot aria="difference of Bromley from Pitzer against molality" logX={false} x0={0.5} x1={3}
        y0={Math.min(0, ...allD) - 1} y1={Math.max(0, ...allD) + 1} xLabel="m, mol/kg" yLabel="Bromley from Pitzer, %"
        lines={MAP_T.map((tc): Line => ({ style: MAP_STYLE[tc]!, pts: mapPts(tc) }))} dots={{ label: "", pts: [] }} />
      <Wide>
        <Table fz="xs" striped withTableBorder style={{ minWidth: 420 }}>
          <Table.Thead><Table.Tr><Table.Th>T, °C</Table.Th>{SBS_MOLALITY_CHOICES.map((m) => <Table.Th key={m}>{m} mol/kg</Table.Th>)}</Table.Tr></Table.Thead>
          <Table.Tbody>
            {MAP_T.map((tc) => (
              <Table.Tr key={tc} data-map-row={tc}>
                <Table.Td>{tc}</Table.Td>
                {SBS_MOLALITY_CHOICES.map((m) => (
                  <Table.Td key={m}>{pct(diffPct(windowGamma(winRun, tc, "bromley", Number(m)), windowGamma(winRun, tc, "pitzerHMW", Number(m))), 1)}</Table.Td>
                ))}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Wide>
    </Panel>
  );

  // ---- section 3: the unit ---------------------------------------------------------------------------------------------
  const roPanel = (
    <Panel title="One reverse-osmosis stage under the two families" origin={["reference", "page"]}
      originNote={`RECORDED, not run by the page: the rows kpi RO1 recovery_elem* of the published expected files of ${RO_PITZER_DIR} and ${RO_BROMLEY_DIR}; the difference in points is the page's subtraction`}>
      <Wide>
        <Table fz="xs" striped withTableBorder style={{ minWidth: 460 }}>
          <Table.Thead><Table.Tr>
            <Table.Th>after element</Table.Th><Table.Th>Pitzer-HMW recovery, %</Table.Th><Table.Th>Bromley recovery, %</Table.Th><Table.Th>difference, points</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {RO_SHOWN.map((e) => (
              <Table.Tr key={e} data-ro-row={e}>
                <Table.Td>{e}{e === 7 ? " (the vessel)" : ""}</Table.Td>
                <Table.Td>{(100 * roRecovery("pitzer", e)).toFixed(3)}</Table.Td><Table.Td>{(100 * roRecovery("bromley", e)).toFixed(3)}</Table.Td>
                <Table.Td>{roPoints(e).toFixed(3)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="xs" c="dimmed">The same stage with the two families: the one word of the thermophysical dictionary that names the ionic model is the only difference.</Text>
    </Panel>
  );

  // ---- section 4: both wrong -------------------------------------------------------------------------------------------
  const bothPanel = (
    <Panel title="Sodium sulfate to 6 mol/kg on three families" origin={["engine", "page"]}
      originNote="ionActivity operations, Pitzer-HMW, Bromley and Meissner at 25 and 100 °C; the differences are the page's arithmetic, 100 (family / Pitzer − 1); the salt is above its solubility at the larger molalities">
      <Status busy={bothHook.busy} err={bothHook.err} what="engine run in progress: six ionActivity operations" />
      <Wide>
        <Table fz="xs" striped withTableBorder style={{ minWidth: 560 }}>
          <Table.Thead><Table.Tr>
            <Table.Th>T, °C</Table.Th><Table.Th>m, mol/kg</Table.Th>
            {BOTH_FAMILIES.map((f) => <Table.Th key={f}>{ES_FAMILY_LABEL[f]} γ±{f === "pitzerHMW" ? "" : " (difference)"}</Table.Th>)}
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {BOTH_T_C.flatMap((tc) => BOTH_M.map((m) => {
              const P = bothGamma(bothRun, tc, "pitzerHMW", m);
              return (
                <Table.Tr key={`${tc}-${m}`} data-both-row={`${tc}|${m}`}>
                  <Table.Td>{tc}</Table.Td><Table.Td>{m}</Table.Td>
                  {BOTH_FAMILIES.map((f: EsFamily) => {
                    const g = bothGamma(bothRun, tc, f, m);
                    return <Table.Td key={f}>{f4(g)}{f === "pitzerHMW" ? "" : ` (${pct(diffPct(g, P), 0)})`}</Table.Td>;
                  })}
                </Table.Tr>
              );
            }))}
          </Table.Tbody>
        </Table>
      </Wide>
    </Panel>
  );

  // ---- section 5: selection ---------------------------------------------------------------------------------------------
  const cell = (v: number | null): string => (v === null ? "—" : fmt(v, 1));
  const selectionPanel = (
    <Panel title="The largest molality of the grid within 5 % and within 25 %" origin={["engine", "page"]}
      originNote="generated from the ionActivity grid of Pitzer-HMW and Bromley: the largest molality, from 0.5 to 3 mol/kg, up to which the difference stays within the band at every smaller molality of the grid">
      <Wide>
        <Table fz="xs" striped withTableBorder style={{ minWidth: 460 }}>
          <Table.Thead><Table.Tr>
            <Table.Th>salt</Table.Th><Table.Th>T, °C</Table.Th>{SELECTION_BANDS.map((b) => <Table.Th key={b}>within {b} %, mol/kg</Table.Th>)}
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {SBS_SALTS.flatMap((s) => SELECTION_T_C.map((tc) => (
              <Table.Tr key={`${s.id}-${tc}`} data-selection-row={`${s.id}|${tc}`}>
                <Table.Td>{s.label}</Table.Td><Table.Td>{tc}</Table.Td>
                {SELECTION_BANDS.map((b) => <Table.Td key={b}>{cell(largestWithin(winRunOf(s.id), tc, b))}</Table.Td>)}
              </Table.Tr>
            )))}
          </Table.Tbody>
        </Table>
      </Wide>
    </Panel>
  );

  // ---- problems ---------------------------------------------------------------------------------------------------------
  const problems = (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["engine", "reference", "page"]}
        arithmetic="a per-cent difference of two engine values, a mid-point and half-difference, and a difference of two recorded recoveries in percentage points" />
      {SBS_PROBLEMS.map((p) => {
        const sol = problemSolution(p, { window: winRunOf("NaCl") });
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
    { id: "table", title: SBS_STEPS[0]!.title, pieces: [{ kind: "step", n: 1 }, node(shippedPanel), node(userPanel)] },
    { id: "map", title: SBS_STEPS[1]!.title, pieces: [{ kind: "step", n: 2 }, node(mapPanel)] },
    { id: "unit", title: SBS_STEPS[2]!.title, pieces: [{ kind: "step", n: 3 }, node(roPanel)] },
    { id: "both-wrong", title: SBS_STEPS[3]!.title, pieces: [{ kind: "step", n: 4 }, node(bothPanel)] },
    { id: "selection", title: SBS_STEPS[4]!.title, pieces: [{ kind: "step", n: 5 }, node(selectionPanel)] },
    { id: "problems", title: "Problems", pieces: [node(problems)] },
  ];
  const doc: LessonDoc = {
    form: "handbook", title: "Two models side by side", question: SBS_OPENING,
    steps: SBS_STEPS, quiz: [], limits: SBS_LIMITS, blocks,
  };
  return <LessonDocument tool="electrolyte-side-by-side" doc={doc} />;
}

export default ElectrolyteSideBySideTool;
