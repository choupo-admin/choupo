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
  OperatorPanelsTool -- the operator-panels chapter (registry id
  "operator-panels"), a handbook chapter with a live engine (C535,
  docs/design/c535-handbook-chapter.md): a process publishes dozens of
  variables; which are put in front of the operator, in what form, and with
  which alarms.  LessonDocument draws the chapter; the prose is
  operatorPanelsLesson.ts's.

  WHO COMPUTES WHAT (the origin marks say the same):

    * the RUN and every FACT about a panel are the ENGINE's: the page writes
      a choupoBatch case (the shipped edbatch01 rig, at most one declared
      value changed, its own system/panelDict) and reads the trajectory and
      the result's `panel` block (adapters/panelPayload).  An answer whose
      panel or first instant does not match what was asked is not drawn.
    * the DRAWINGS of the worked panel and of the four display forms are the
      PAGE's illustrations, lesson-local: they place published values on a
      scale and colour an element only where the engine's alarm interval
      says it is in alarm.  This is not the panel workspace of the design
      record (slices S2-S4, not built), and it draws only the lesson's own
      six elements.
    * the alarm onsets per window of section 6 are the PAGE's count over the
      engine's intervals, against an ADJUSTABLE ASSUMPTION of the page.

  Record: docs/design/operator-panels-good-practice.md.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  Alert, Badge, Box, Group, Loader, SegmentedControl, Slider, Stack, Switch, Table, Text, Title,
} from "@mantine/core";

import { useCaseFilesRun, type MethodRunState } from "../../case/methodRun.js";
import { filesToCaseFiles, tutorialByName } from "../../cases/tutorials.js";
import {
  DEFECTS, PANEL_CASE_NAME, PANEL_VARIANTS, PANEL_WITNESS, RIG, alarmOnsets, answerMatches,
  basePanel, defectPanel, growthStages, inAlarmAt, maxOnsetsInWindow, naivePanel, panelCaseFiles,
  variantById, type PanelSpec, type PanelVariantId,
} from "../../case/operatorPanels.js";
import type { PanelElementReport, PanelReport } from "../../adapters/panelPayload.js";
import { KnobNumber, PanelNote } from "./knobPanel.js";
import { OriginMark, type EngineRun, type OriginKind } from "./origin.js";
import { PANEL_LIMITS, PANEL_OPENING, PANEL_QUIZ, PANEL_STEPS } from "./operatorPanelsLesson.js";
import { DelayFigure, FloodFigure } from "./OperatorPanelsFigures.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
//  The drawing primitives are SHARED with the Panel workspace (ui/panelWidgets.tsx):
//  one bar with its limits, one trend, one lamp, one alarm colour.
import { ALARM, GRID, Lamp, MiniTrend, ScaleBar, sig } from "../panelWidgets.js";

// ---- page chrome ------------------------------------------------------------------

function Panel({ title, origin, originNote, children }: {
  title: string; origin: OriginKind | readonly OriginKind[]; originNote?: string; children: ReactNode;
}): JSX.Element {
  return (
    <Box px="sm" py="sm" data-lesson-panel={title} style={{ border: `1px solid ${GRID}`, borderRadius: 6, minWidth: 0 }}>
      <Text size="xs" c="dimmed" fw={700} tt="uppercase" mb={4}>{title}</Text>
      <Box mb={8}><OriginMark of={origin} note={originNote} /></Box>
      <Stack gap={10}>{children}</Stack>
    </Box>
  );
}

function Wide({ children }: { children: ReactNode }): JSX.Element {
  return <Box style={{ overflowX: "auto", maxWidth: "100%" }}>{children}</Box>;
}

function RunState({ run, matches, what }: { run: MethodRunState; matches: boolean; what: string }): JSX.Element | null {
  if (run.err) return <Alert color="red" title="The engine did not answer">{run.err}</Alert>;
  if (run.busy) return <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">choupoBatch is running {what}…</Text></Group>;
  if (run.result && !matches)
    return <Text size="xs" c="dimmed">The last answer belongs to another setting and is not drawn; the run of this setting is awaited.</Text>;
  return null;
}

// ---- one run of the rig with one panel -----------------------------------------

interface Answer { run: MethodRunState; report: PanelReport | null; traj: { t: number[]; vars: { [k: string]: number[] } } | null }

function useRigRun(panel: PanelSpec | null, variantId: PanelVariantId, key: string): Answer {
  const variant = variantById(variantId);
  const raw = tutorialByName(PANEL_WITNESS)?.files.rawFiles ?? null;
  const build = panel && raw
    ? () => filesToCaseFiles(PANEL_CASE_NAME, panelCaseFiles(raw, variant, panel))
    : null;
  const run = useCaseFilesRun(build, `${key}|${variantId}`, "choupoBatch");
  const ok = panel !== null && answerMatches(run.result?.panel, run.result?.trajectory, panel, variant);
  return {
    run,
    report: ok ? run.result!.panel! : null,
    traj: ok ? run.result!.trajectory! : null,
  };
}

// ---- the worked panel, drawn (lesson-local, its six elements only) ---------------

function series(traj: Answer["traj"], col: string): number[] | undefined {
  return traj?.vars[col];
}

function valueAt(traj: Answer["traj"], col: string, i: number): number | undefined {
  return series(traj, col)?.[i];
}

const rng = (e: PanelElementReport): [number, number] => [e.rangeMin ?? 0, e.rangeMax ?? 1];

function WorkedPanel({ report, traj, i }: { report: PanelReport; traj: NonNullable<Answer["traj"]>; i: number }): JSX.Element {
  const t = traj.t[i] ?? 0;
  const el = (name: string): PanelElementReport | undefined => report.elements.find((e) => e.name === name);
  const cell = (e: PanelElementReport | undefined, body: ReactNode, wide = false): JSX.Element | null => {
    if (!e) return null;
    const alarm = inAlarmAt(e, t);
    return (
      <Box key={e.name} p={8} style={{
        border: `${alarm ? 2 : 1}px solid ${alarm ? ALARM : GRID}`, borderRadius: 4, minWidth: 0,
        gridColumn: wide ? "1 / -1" : undefined,
      }}>
        <Group justify="space-between" gap={4} wrap="nowrap">
          <Text size="xs" fw={600} style={{ minWidth: 0 }}>{e.text.title ?? e.name}</Text>
          {alarm && <Badge size="xs" color="red" variant="filled" style={{ flexShrink: 0 }}>ALARM</Badge>}
        </Group>
        {e.published ? body : <Text size="sm" c="dimmed">not published</Text>}
      </Box>
    );
  };
  const trend = (e: PanelElementReport | undefined, unit: string): ReactNode => {
    if (!e) return null;
    const y = series(traj, e.column) ?? [];
    const yr = e.referenceColumn ? series(traj, e.referenceColumn) : undefined;
    return (
      <>
        <Text size="lg" fw={600} ff="monospace">{sig(y[i])} <Text span size="xs" c="dimmed" style={{ fontFamily: "var(--mantine-font-family)" }}>{unit}</Text></Text>
        <MiniTrend t={traj.t} y={y} yRef={yr} range={rng(e)} limit={e.limitHigh} cursor={t}
          alarmOn={inAlarmAt(e, t)} aria={`${e.name} trend`} />
      </>
    );
  };
  const d = el("diluate"), dm = el("demineralisation"), v = el("voltage"), ol = el("overLimiting"),
    cd = el("currentDensity"), tp = el("temperature");
  return (
    <Box style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))" }}>
      {cell(d, trend(d, "S/m"), true)}
      {cell(dm, trend(dm, "of the salt removed (dotted: Faraday's line)"), true)}
      {cell(v, trend(v, "V"))}
      {cell(ol, <Box mt={6}><Lamp alarmOn={ol ? inAlarmAt(ol, t) : undefined}
        normal={ol?.text.wordNormal ?? "NORMAL"} high={ol?.text.wordHigh ?? "HIGH"} /></Box>)}
      {cell(cd, cd && <>
        <Text size="lg" fw={600} ff="monospace">{sig(valueAt(traj, cd.column, i))} <Text span size="xs" c="dimmed" style={{ fontFamily: "var(--mantine-font-family)" }}>A/m2</Text></Text>
        <ScaleBar value={valueAt(traj, cd.column, i) ?? 0} range={rng(cd)} limit={cd.limitHigh}
          alarmOn={inAlarmAt(cd, t)} aria="current density on its scale" />
      </>)}
      {cell(tp, tp && <Text size="lg" fw={600} ff="monospace">{sig((valueAt(traj, tp.column, i) ?? NaN) - 273.15)} <Text span size="xs" c="dimmed" style={{ fontFamily: "var(--mantine-font-family)" }}>°C</Text></Text>)}
    </Box>
  );
}

/** Everything the engine published, at the cursor: one cell per column. */
function Wall({ traj, i }: { traj: NonNullable<Answer["traj"]>; i: number }): JSX.Element {
  const cols = Object.keys(traj.vars);
  return (
    <Box style={{ display: "grid", gap: 4, gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))" }}
      aria-label="every published series at the cursor">
      {cols.map((c) => (
        <Box key={c} px={6} py={2} style={{ border: `1px solid ${GRID}`, borderRadius: 3, minWidth: 0 }}>
          <Text size="10px" c="dimmed" style={{ overflowWrap: "anywhere" }}>{c}</Text>
          <Text size="xs" ff="monospace">{sig(traj.vars[c]![i], 6)}</Text>
        </Box>
      ))}
    </Box>
  );
}

function TimeCursor({ traj, i, setI }: { traj: NonNullable<Answer["traj"]>; i: number; setI: (n: number) => void }): JSX.Element {
  const n = traj.t.length;
  return (
    <Box>
      <Text size="xs" c="dimmed">Time cursor: t = {sig(traj.t[Math.min(i, n - 1)], 5)} s of {sig(traj.t[n - 1], 5)} s (written instant {Math.min(i, n - 1) + 1} of {n})</Text>
      <Slider min={0} max={n - 1} step={1} value={Math.min(i, n - 1)} onChange={setI} label={null} aria-label="time cursor" />
    </Box>
  );
}

// ---- the engine's facts, as the engine wrote them ----------------------------------

function FactsList({ report }: { report: PanelReport }): JSX.Element {
  const s = report.summary;
  // The engine's alarmsActive fact: `first` is when ANY alarm first became
  // active; the summary's alarmsMaxAt is when the MAXIMUM was first reached,
  // which can be the last written instant -- never shown as "first at".
  const firstActive = report.facts.find((f) => f.kind === "alarmsActive")?.numbers["first"];
  return (
    <Stack gap={6}>
      <Text size="sm">
        {s?.elements ?? report.elements.length} element(s), {s?.alarms ?? 0} alarm(s) declared;
        at most {s?.alarmsMax ?? 0} active at once
        {s?.alarmsMax
          ? ` (${firstActive !== undefined ? `the first alarm active at t = ${sig(firstActive)} s; ` : ""}that maximum first reached at t = ${sig(s.alarmsMaxAt)} s)`
          : ""}.
      </Text>
      {report.facts.filter((f) => f.kind !== "alarmsActive").length === 0
        && <Text size="sm" c="dimmed">No element-level fact: no limit is crossed, no element is constant, nothing is unpublished.</Text>}
      {report.facts.filter((f) => f.kind !== "alarmsActive").map((f) => (
        <Group key={f.id} gap={6} align="flex-start" wrap="nowrap">
          <Badge size="xs" variant="light" color="gray" tt="none" style={{ flexShrink: 0 }}>{f.kind}</Badge>
          <Text size="xs" style={{ overflowWrap: "anywhere", minWidth: 0 }}>{f.explanation}</Text>
        </Group>
      ))}
      {report.messages.map((m) => (
        <Text key={m.id} size="xs" c="dimmed">
          message <Text span ff="monospace" size="xs">{m.name}</Text>: {m.fired ? `would be sent at t = ${sig(m.t)} s` : "never sent in this run"} — “{m.text}”
        </Text>
      ))}
    </Stack>
  );
}

// ---- the page ------------------------------------------------------------------------

const CARD = { border: `1px solid ${GRID}`, borderRadius: 6 } as const;

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

const mark = (arithmetic: string, run: EngineRun, assumed?: string): JSX.Element => (
  <Group gap={6} wrap="wrap">
    <OriginMark of="engine" run={run} />
    <OriginMark of="page" arithmetic={arithmetic} />
    {assumed !== undefined && <OriginMark of="assumption" assumed={assumed} />}
  </Group>
);

const pending = (
  <Text size="xs" c="dimmed" data-example-pending="">
    The numbers of this example are read from the engine&apos;s run and appear when it has finished.
  </Text>
);

/** What the operator asks, what answers it, which element shows it (step 2). */
const MAPPING: readonly { task: string; info: string; element: string }[] = [
  { task: "Is the batch normal?", info: "whether the current is past the limiting current", element: "lamp: Limiting current (word + shape)" },
  { task: "Is the stack inside its rating?", info: "current density against the record's 200 A/m2", element: "bar: Current density, limit marked" },
  { task: "How far has the batch got?", info: "the diluate conductivity, the product", element: "trend: Diluate conductivity" },
  { task: "Where is it heading?", info: "the demineralisation against Faraday's straight line", element: "trend: actual against ideal" },
  { task: "Why is it doing that?", info: "the free electrical variable at constant current", element: "trend: Stack voltage" },
  { task: "Is the rig safe for the membranes?", info: "temperature against the record's ceiling", element: "number: Rig temperature" },
];

/** Why each published series that the panel does NOT show is left off. */
const LEFT_OFF: { [suffix: string]: string } = {
  "n_water": "a tank inventory in kmol: the operator reads the product by its conductivity",
  "n_Na": "an ion inventory: the conductivity already says it in the unit the operator measures",
  "n_Cl": "as n_Na",
  "I_A": "constant at constant current: it is the set point, not a measurement that moves",
  "i_lim_A_per_m2": "folded into the lamp, which shows i over i_lim; the limit alone asks no question",
  "i_over_ilim": "shown as the lamp, as a word rather than a number",
  "xi_eff": "a model quantity no instrument at the rig measures",
  "E_mem_pair_V": "a membrane potential: diagnosis, not operation",
  "R_pair_ohm": "a resistance: the voltage trend already shows it changing",
  "P_electric_kW": "an energy figure for the campaign report, not for the rig",
  "W_electric_kJ": "as P_electric_kW",
  "kappa_conc_S_per_m": "the concentrate is not the product; a detail-level quantity",
  "m_dil_Na": "a molality: the conductivity shows the same thing to the operator",
  "m_dil_Cl": "as m_dil_Na",
  "m_conc_Na": "the concentrate's molality: detail level",
  "m_conc_Cl": "as m_conc_Na",
  "n_conc_water": "a concentrate inventory: detail level",
  "n_conc_Na": "as n_conc_water",
  "n_conc_Cl": "as n_conc_water",
  "deminIdeal": "shown, as the reference line on the demineralisation trend",
};


export function OperatorPanelsTool(): JSX.Element {
  const [variant, setVariant] = useState<PanelVariantId>("base");
  const [cursor, setCursor] = useState(32);
  const [level, setLevel] = useState<"overview" | "unit" | "detail">("overview");
  const [limit, setLimit] = useState(1);
  const [limitTouched, setLimitTouched] = useState(false);
  const [rate, setRate] = useState(2);
  const [stageId, setStageId] = useState("g1");
  const [auditOn, setAuditOn] = useState(false);

  // ---- the main run: the worked panel on the chosen disturbance
  const base = useMemo(() => basePanel(), []);
  const main = useRigRun(base, variant, "main");
  const v = variantById(variant);
  const ci = main.traj ? Math.min(cursor, main.traj.t.length - 1) : 0;
  const tNow = main.traj?.t[ci] ?? 0;

  // ---- section 5: the moved limit (run only once the limit control moves)
  const limitPanel = useMemo(() => basePanel(limit), [limit]);
  const lim = useRigRun(limitTouched ? limitPanel : null, variant, `limit${limit}`);

  // ---- section 6: the naive panel on the selected disturbance
  const naive = useMemo(() => naivePanel(), []);
  const nv = useRigRun(naive, variant, "naive");

  // ---- section 7: the growth stages, on the rectifier-set-too-high disturbance
  const stages = useMemo(() => growthStages(), []);
  const stage = stages.find((g) => g.id === stageId) ?? stages[0]!;
  const sg = useRigRun(stage.panel, "highCurrent", `stage${stage.id}`);

  // ---- section 8: the exercise panel (engine run on request)
  const defect = useMemo(() => defectPanel(), []);
  const au = useRigRun(auditOn ? defect : null, "base", "audit");

  const ol = main.report?.elements.find((e) => e.name === "overLimiting");
  const olLim = lim.report?.elements.find((e) => e.name === "overLimiting");
  const factsFor = (r: PanelReport | null, name: string): string[] =>
    r ? r.facts.filter((f) => f.element === name).map((f) => f.kind) : [];

  const nCols = main.traj ? Object.keys(main.traj.vars).length : 0;
  const nInst = main.traj?.t.length ?? 0;
  const shown = new Set((main.report?.elements ?? []).flatMap((e) => [e.column, e.referenceColumn ?? ""]));
  shown.delete("");

  const mainEngine: EngineRun = {
    mode: "live", case: PANEL_WITNESS, busy: main.run.busy,
    responds: ["disturbance", "time cursor"], runKey: `${variant}|${ci}`,
  };
  const limEngine: EngineRun = {
    mode: "live", case: PANEL_WITNESS, busy: lim.run.busy,
    responds: ["limit of the lamp", "disturbance"], runKey: `${variant}|${limit}`,
  };
  const naiveEngine: EngineRun = {
    mode: "live", case: PANEL_WITNESS, busy: nv.run.busy,
    responds: ["disturbance"], runKey: variant,
  };
  const stageEngine: EngineRun = {
    mode: "live", case: PANEL_WITNESS, busy: sg.run.busy,
    responds: ["growth stage"], runKey: stage.id,
  };
  const auditEngine: EngineRun = {
    mode: "live", case: PANEL_WITNESS, busy: au.run.busy, responds: ["exercise panel"], runKey: String(auditOn),
  };

  const variantPicker = (
    <Box>
      <Text size="xs" c="dimmed" mb={2}>Disturbance (a second run of the case with one declared value changed)</Text>
      <SegmentedControl size="xs" fullWidth orientation="vertical" value={variant}
        onChange={(x) => setVariant(x as PanelVariantId)}
        data={PANEL_VARIANTS.map((p) => ({ value: p.id, label: p.label }))}
        style={{ maxWidth: 360 }} />
    </Box>
  );

  const waiting = (r: Answer, what: string): JSX.Element | null =>
    <RunState run={r.run} matches={r.report !== null} what={what} />;

  // ---- the figure: the same run, two ways ------------------------------------------
  const figure = (
    <Panel title="The same run, two ways" origin={["engine", "page"]}
      originNote="the run and the alarm intervals: choupoBatch on edbatch01_constant_current; the drawing: this chapter">
      {variantPicker}
      <Text size="sm">{v.story}</Text>
      {waiting(main, "the rig")}
      {main.traj && main.report && (
        <>
          <TimeCursor traj={main.traj} i={ci} setI={setCursor} />
          <Box style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
            <Box style={{ minWidth: 0 }}>
              <Text size="sm" fw={600}>Everything the engine publishes: {nCols} series × {nInst} instants = {nCols * nInst} numbers</Text>
              <Box mt={6}><Wall traj={main.traj} i={ci} /></Box>
            </Box>
            <Box style={{ minWidth: 0 }}>
              <Text size="sm" fw={600}>The panel: {main.report.elements.length} elements</Text>
              <Box mt={6}><WorkedPanel report={main.report} traj={main.traj} i={ci} /></Box>
            </Box>
          </Box>
          <Text size="sm" data-run-reading="">Reading of this run: {v.answer}</Text>
          <OriginMark of="page" arithmetic="the reading is written from the engine's runs of the four disturbances" />
        </>
      )}
    </Panel>
  );

  const example1 = (
    <Example n={1} title="Table size and panel size on the selected run">
      {main.traj && main.report ? (
        <>
          <Text size="sm">
            The run publishes {nCols} series at {nInst} written instants, {nCols * nInst} numbers.  At one instant
            {" "}{nCols} values are published, and the panel draws {main.report.elements.length} elements that read
            {" "}{shown.size} of the series: a reduction of the values at an instant by the factor{" "}
            {sig(nCols / main.report.elements.length, 3)}.
          </Text>
          {mark("N series, M instants and E elements are counted; the factor is N/E", mainEngine)}
        </>
      ) : pending}
    </Example>
  );

  const left = main.traj ? Object.keys(main.traj.vars).filter((c) => !shown.has(c)) : [];
  const example2 = (
    <Example n={2} title="Published series that no element reads">
      {main.traj ? (
        <>
          <Text size="sm">{left.length} of the {nCols} published series are left off the panel, each for the reason recorded in the list.</Text>
          <Stack gap={2}>
            {left.map((c) => {
              const key = c.startsWith(`${RIG}.`) ? c.slice(RIG.length + 1) : c;
              return (
                <Text key={c} size="xs" style={{ overflowWrap: "anywhere" }}>
                  <Text span ff="monospace" size="xs">{c}</Text> — {LEFT_OFF[key] ?? <Text span c="dimmed" size="xs">no reason recorded</Text>}
                </Text>
              );
            })}
          </Stack>
          {mark("the series are counted against the columns the elements read; the reasons are this chapter's", mainEngine)}
        </>
      ) : pending}
    </Example>
  );
  const mapping = (
    <Panel title="Task, minimum information, element" origin="page" originNote="this chapter's design reasoning for this rig">
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" style={{ minWidth: 520 }}>
          <Table.Thead><Table.Tr><Table.Th>the operator asks</Table.Th><Table.Th>the least that answers it</Table.Th><Table.Th>element</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {MAPPING.map((m) => (
              <Table.Tr key={m.task}><Table.Td>{m.task}</Table.Td><Table.Td>{m.info}</Table.Td><Table.Td>{m.element}</Table.Td></Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Wide>
    </Panel>
  );

  // ---- section 3: one value, four forms ------------------------------------------------
  const forms = (
    <Panel title="One value, four forms: i over i_lim at the cursor" origin={["engine", "page"]}
      originNote="the value and whether it is in alarm: the engine; the four drawings: this chapter">
      {main.traj && ol ? (() => {
        const y = series(main.traj, ol.column) ?? [];
        const a = inAlarmAt(ol, tNow);
        return (
          <>
            <TimeCursor traj={main.traj} i={ci} setI={setCursor} />
            <Box style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))" }}>
              <Box p={8} style={{ border: `1px solid ${GRID}`, borderRadius: 4 }}>
                <Text size="xs" c="dimmed">1 · a bare number</Text>
                <Text size="xl" ff="monospace" fw={600}>{sig(y[ci], 3)}</Text>
                <PanelNote>the limit must be known to judge the value</PanelNote>
              </Box>
              <Box p={8} style={{ border: `1px solid ${GRID}`, borderRadius: 4 }}>
                <Text size="xs" c="dimmed">2 · on its scale, limit marked</Text>
                <Text size="sm" ff="monospace">{sig(y[ci], 3)} <Text span size="xs" c="dimmed" style={{ fontFamily: "var(--mantine-font-family)" }}>of 0 to {sig(ol.rangeMax)}, limit {sig(ol.limitHigh)}</Text></Text>
                <ScaleBar value={y[ci] ?? 0} range={rng(ol)} limit={ol.limitHigh} alarmOn={a} aria="i over i_lim on its scale" />
                <PanelNote>the distance to the limit</PanelNote>
              </Box>
              <Box p={8} style={{ border: `1px solid ${GRID}`, borderRadius: 4 }}>
                <Text size="xs" c="dimmed">3 · a trend</Text>
                <MiniTrend t={main.traj.t} y={y} range={rng(ol)} limit={ol.limitHigh} cursor={tNow} alarmOn={a} height={70} aria="i over i_lim trend" />
                <PanelNote>the direction</PanelNote>
              </Box>
              <Box p={8} style={{ border: `1px solid ${GRID}`, borderRadius: 4 }}>
                <Text size="xs" c="dimmed">4 · a lamp</Text>
                <Box my={6}><Lamp alarmOn={a} normal={ol.text.wordNormal ?? "NORMAL"} high={ol.text.wordHigh ?? "HIGH"} /></Box>
                <PanelNote>whether the value is normal, in a word and a shape</PanelNote>
              </Box>
            </Box>
            <Text size="xs" c="dimmed">
              Grey while normal; the one colour appears where the engine&apos;s alarm interval for this element
              ({(ol.intervals ?? []).map(([a0, b0]) => `${sig(a0)}–${sig(b0)} s`).join(", ") || "none in this run"}) covers the cursor,
              and the word and the triangle carry the same meaning without the colour.
            </Text>
          </>
        );
      })() : waiting(main, "the rig")}
    </Panel>
  );

  const example3 = (
    <Example n={3} title="Closest approach of the limiting-current ratio on the selected run">
      {ol && ol.limitHigh !== undefined && ol.max !== undefined && ol.rangeMin !== undefined && ol.rangeMax !== undefined ? (
        <>
          <Text size="sm">
            High limit {sig(ol.limitHigh)}, largest written value {sig(ol.max, 4)}, scale {sig(ol.rangeMin)} to {sig(ol.rangeMax)}:
            {" "}d = ({sig(ol.limitHigh)} − {sig(ol.max, 4)}) / ({sig(ol.rangeMax)} − {sig(ol.rangeMin)})
            {" "}= {sig((ol.limitHigh - ol.max) / (ol.rangeMax - ol.rangeMin), 4)}.  The engine reports
            {" "}closestApproachFraction {sig(ol.closestApproachFraction, 4)}
            {(ol.closestApproachFraction ?? 0) < 0 ? ", negative: the limit is crossed." : ", positive: the limit is not reached."}
          </Text>
          {mark("d is formed from the engine's largest value, limit and scale", mainEngine)}
        </>
      ) : pending}
    </Example>
  );

  // ---- section 4: levels --------------------------------------------------------------
  const levels = (
    <Panel title="Three levels of one plant" origin={["engine", "page"]} originNote="alarm state: the engine's intervals; the levels: this chapter's drawing">
      <SegmentedControl size="xs" value={level} onChange={(x) => setLevel(x as typeof level)}
        data={[{ value: "overview", label: "Overview" }, { value: "unit", label: "Unit" }, { value: "detail", label: "Detail" }]} />
      {main.traj && main.report && (() => {
        const active = main.report.elements.filter((e) => inAlarmAt(e, tNow)).length;
        if (level === "overview")
          return (
            <Wide>
              <Table withTableBorder fz="sm" style={{ minWidth: 300 }}>
                <Table.Thead><Table.Tr><Table.Th>unit</Table.Th><Table.Th>state at t = {sig(tNow)} s</Table.Th><Table.Th>active alarms</Table.Th></Table.Tr></Table.Thead>
                <Table.Tbody><Table.Tr>
                  <Table.Td>{RIG} (batch electrodialysis)</Table.Td>
                  <Table.Td><Text span fw={active ? 700 : 400} c={active ? "red.8" : "dimmed"}>{active ? "▲ ABNORMAL" : "○ NORMAL"}</Text></Table.Td>
                  <Table.Td>{active}</Table.Td>
                </Table.Tr></Table.Tbody>
              </Table>
            </Wide>
          );
        if (level === "unit") return <WorkedPanel report={main.report} traj={main.traj} i={ci} />;
        return <Wall traj={main.traj} i={ci} />;
      })()}
      <PanelNote>The plant has one unit here, so the overview has one line; a plant of twenty units has twenty, each a word.</PanelNote>
    </Panel>
  );
  const alarmed = (main.report?.elements ?? []).filter((e) => e.intervals !== undefined);
  const activeNames = alarmed.filter((e) => inAlarmAt(e, tNow)).map((e) => e.name);
  const example4 = (
    <Example n={4} title="Alarms active at the time cursor">
      {main.report ? (
        <>
          <Text size="sm">
            At t = {sig(tNow)} s, {activeNames.length} of the {alarmed.length} alarmed elements are in alarm
            {activeNames.length ? `: ${activeNames.join(", ")}` : ""}.  The overview shows the count and a word; the unit level shows the elements.
          </Text>
          {mark("an element is in alarm when the cursor lies inside one of the engine's alarm intervals", mainEngine)}
        </>
      ) : pending}
    </Example>
  );

  // ---- section 5: the moved limit ------------------------------------------------------
  const limitCard = (
    <Panel title="Limit of the limiting-current alarm" origin="engine"
      originNote="each value is a re-run of the case with the changed panelDict; the facts are the panel block's">
      <Box maw={420}>
        <Text size="xs" c="dimmed">High limit on i over i_lim (declared 1; the scale is 0 to 2.5)</Text>
        <Slider min={0.25} max={3} step={0.25} value={limit} label={(x) => x.toFixed(2)}
          onChange={(x) => { setLimit(x); setLimitTouched(true); }} aria-label="over-limiting limit" />
      </Box>
      <PanelNote>The disturbance is the one selected in the first figure: {v.label.toLowerCase()}.</PanelNote>
      {limitTouched && waiting(lim, "the rig with the moved limit")}
    </Panel>
  );
  const factRow = (label: string, e: PanelElementReport | undefined, r: PanelReport | null): JSX.Element | null =>
    e ? (
      <Table.Tr key={label}>
        <Table.Td>{label}</Table.Td>
        <Table.Td>{sig(e.limitHigh)}</Table.Td>
        <Table.Td>{sig(e.violated)} of {sig(e.n)}</Table.Td>
        <Table.Td>{e.intervals?.[0] ? `${sig(e.intervals[0][0])} s` : "none"}</Table.Td>
        <Table.Td>{sig(e.closestApproachFraction, 3)}</Table.Td>
        <Table.Td>{factsFor(r, "overLimiting").join(", ")}</Table.Td>
      </Table.Tr>
    ) : null;
  const example5 = (
    <Example n={5} title="Violated instants and alarm onset against the limit of the lamp">
      {ol ? (
        <>
          <Wide>
            <Table withTableBorder withColumnBorders fz="xs" style={{ minWidth: 520 }}>
              <Table.Thead><Table.Tr>
                <Table.Th>run</Table.Th><Table.Th>high limit</Table.Th><Table.Th>violated instants</Table.Th>
                <Table.Th>first alarm</Table.Th><Table.Th>closest approach</Table.Th><Table.Th>facts</Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                {factRow("declared limit", ol, main.report)}
                {limitTouched && lim.report && olLim ? factRow("moved limit", olLim, lim.report) : null}
              </Table.Tbody>
            </Table>
          </Wide>
          <Text size="xs" c="dimmed">
            alwaysViolated: the alarm sounds from the first written instant and is acknowledged without being read;
            neverApproached: the run did not exercise the limit; limitOutsideRange: the limit lies off its own scale
            and cannot be seen.  Whether the limit or the run is at fault is a judgement the engine leaves open.
          </Text>
          {mark("the table lists the engine's panel facts of each run", limitTouched ? limEngine : mainEngine)}
        </>
      ) : pending}
    </Example>
  );

  // ---- section 6: alarm rate ---------------------------------------------------------------
  const nOnsets = nv.report ? alarmOnsets(nv.report) : [];
  const wOnsets = main.report ? alarmOnsets(main.report) : [];
  const nWorst = maxOnsetsInWindow(nOnsets, 600);
  const wWorst = maxOnsetsInWindow(wOnsets, 600);
  const rateCard = (
    <Panel title="Alarm onsets against an assumed handling rate" origin={["engine", "page", "assumption"]}
      originNote="the alarm intervals: the engine; the onsets per ten minutes: this chapter's count; the handling rate: an assumption of this chapter">
      <Box maw={300}>
        <KnobNumber label="Alarms one person acts on per 10 minutes (assumed)"
          value={rate} min={1} max={20} step={1} onChange={setRate} />
      </Box>
      <PanelNote>The disturbance is the one selected in the first figure: {v.label.toLowerCase()}.</PanelNote>
      {waiting(nv, "the naive panel")}
    </Panel>
  );
  const example6 = (
    <Example n={6} title="Alarm onsets in the worst 600 s window, naive panel and worked panel">
      {nv.report && main.report ? (
        <>
          <Wide>
            <Table withTableBorder withColumnBorders fz="xs" style={{ minWidth: 420 }}>
              <Table.Thead><Table.Tr>
                <Table.Th>panel</Table.Th><Table.Th>alarms declared</Table.Th><Table.Th>onsets</Table.Th>
                <Table.Th>N_w, w = 600 s</Table.Th><Table.Th>against the assumed rate {rate}</Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                {([
                  ["naive panel", naive.elements.filter((e) => e.alarm).length, nOnsets.length, nWorst],
                  ["worked panel", base.elements.filter((e) => e.alarm).length, wOnsets.length, wWorst],
                ] as const).map(([name, nA, nO, w]) => (
                  <Table.Tr key={name}><Table.Td>{name}</Table.Td><Table.Td>{nA}</Table.Td><Table.Td>{nO}</Table.Td>
                    <Table.Td>{w}</Table.Td><Table.Td>{w > rate ? "exceeded: the alarm that matters is one of several that start together" : "within the rate"}</Table.Td></Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Wide>
          {mark("the onsets are the starts of the engine's alarm intervals; N_w is counted by the chapter", naiveEngine,
            "the handling rate of one person is an adjustable assumption of this chapter")}
        </>
      ) : pending}
    </Example>
  );

  const flood = nv.report && main.report && main.traj ? (
    <FloodFigure naive={nv.report} worked={main.report} tEnd={main.traj.t[main.traj.t.length - 1]!} window={600} story={v.label}
      mark={mark("the window that holds the most onsets is found by the chapter", naiveEngine)} />
  ) : pending;

  // ---- section 7: growth -------------------------------------------------------------------
  const growthCard = (
    <Panel title="Three stages of one panel, on the rectifier-set-too-high run" origin={["engine", "page"]}
      originNote="the facts and the counts: the engine; why each stage was added: this chapter">
      <SegmentedControl size="xs" fullWidth orientation="vertical" value={stage.id} onChange={setStageId}
        data={stages.map((g) => ({ value: g.id, label: g.label }))} style={{ maxWidth: 360 }}
        aria-label="growth stage" />
      <Text size="sm">{stage.why}</Text>
      {waiting(sg, "the panel of this stage")}
      {sg.report && <FactsList report={sg.report} />}
    </Panel>
  );
  const example7 = (
    <Example n={7} title="Elements and alarms of each stage">
      <Wide>
        <Table withTableBorder fz="xs" style={{ minWidth: 300 }}>
          <Table.Thead><Table.Tr><Table.Th>stage</Table.Th><Table.Th>elements</Table.Th><Table.Th>alarms</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {stages.map((g) => (
              <Table.Tr key={g.id}><Table.Td>{g.label}</Table.Td>
                <Table.Td>{g.panel.elements.length}</Table.Td>
                <Table.Td>{g.panel.elements.filter((e) => e.alarm).length}</Table.Td></Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Wide>
      {sg.report?.summary && (
        <Text size="sm">
          The selected stage ({stage.label}) is reported by the engine with
          {" "}{sg.report.summary.elements} element(s) and {sg.report.summary.alarms} alarm(s), the counts the chapter wrote into its panelDict.
        </Text>
      )}
      {mark("the table counts the elements and alarms the chapter wrote into each panel; the run reports the same counts", stageEngine)}
    </Example>
  );

  // ---- section 8: the audit -----------------------------------------------------------------
  const auditCard = (
    <Panel title="The exercise panel and its planted defects" origin={["engine", "page"]}
      originNote="which defects the engine reports: the panel block; the defect list: this chapter">
      <Switch size="xs" checked={auditOn} onChange={(e) => setAuditOn(e.currentTarget.checked)}
        label="Engine run of the exercise panel" />
      {auditOn && waiting(au, "the exercise panel")}
      {auditOn && au.report && <FactsList report={au.report} />}
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" style={{ minWidth: 560 }}>
          <Table.Thead><Table.Tr><Table.Th>defect</Table.Th><Table.Th>element</Table.Th><Table.Th>seen by</Table.Th><Table.Th>why</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {DEFECTS.map((d) => {
              const reported = d.fact && auditOn && au.report
                ? au.report.facts.some((f) => f.kind === d.fact) : null;
              return (
                <Table.Tr key={d.id}>
                  <Table.Td>{d.title}</Table.Td>
                  <Table.Td><Text span ff="monospace" size="xs">{d.where}</Text></Table.Td>
                  <Table.Td>{d.fact
                    ? <>the engine: <Text span ff="monospace" size="xs">{d.fact}</Text>{reported === null ? " (reported when the engine run is on)" : reported ? " — reported in this run" : " — absent from this run"}</>
                    : "a person only"}</Table.Td>
                  <Table.Td>{d.explanation}</Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Wide>
      <OriginMark of="engine" run={auditEngine} />
    </Panel>
  );

  // ---- the chapter: one section per quantity or method -------------------------------------
  const bench = (node: ReactNode): Piece => ({ kind: "bench", node });
  const titleOf = (n: number): string => PANEL_STEPS.find((s) => s.n === n)!.title;
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: titleOf(n), pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "published-quantities", title: titleOf(1), pieces: [bench(figure), { kind: "step", n: 1 }, bench(example1)] },
    section("operator-tasks", 2, bench(mapping), bench(example2)),
    section("display-of-a-value", 3, bench(forms), bench(example3)),
    section("display-levels", 4, bench(levels), bench(example4)),
    section("alarm-limits", 5, bench(<DelayFigure mark={<OriginMark of="page" arithmetic="the rule of this section applied to a curve drawn for the scheme" />} />), bench(limitCard), bench(example5)),
    section("alarm-rate", 6, bench(rateCard), bench(flood), bench(example6)),
    section("panel-growth", 7, bench(growthCard), bench(example7)),
    section("panel-audit", 8, bench(auditCard)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Operator panels and alarms",
    question: PANEL_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {main.traj && main.report
            ? <>The selected run of the rig publishes {nCols} series at {nInst} written instants; the panel draws
              {" "}{main.report.elements.length} elements, with {main.report.summary?.alarms ?? 0} alarms declared.</>
            : <>The size of the published table and of the panel appears when the engine has run the rig.</>}
        </Text>
        <OriginMark of="engine" run={mainEngine} />
      </Group>
    ),
    steps: PANEL_STEPS, quiz: PANEL_QUIZ, limits: PANEL_LIMITS,
    blocks,
  };
  return <LessonDocument tool="operator-panels" doc={doc} />;
}
