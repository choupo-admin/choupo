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
  ReboilerCondenserChoiceTool -- the chapter "Choose the reboiler and the condenser"
  (tool id `reboiler-condenser-choice`; BACKLOG C588), in the handbook form
  (lessonDocument.tsx).  Slices K1 (steps 1 to 7, the reboiler) and K2 (steps 8 and 9, the condenser, the decision tables, the quiz and the problems).

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Every number is a golden row of the
  witness cases or a recorded native run of them with one key changed (both read by
  reboilerCondenserChoiceFacts.ts); each row says which, and the page's own arithmetic is
  ratios and a sum.  ONE EXCEPTION: the live card of step 6 runs the two witness cases in the
  browser with the heating utility and the column pressure written from the controls, and shows
  what the engine printed, the sentence of a reboiler it stopped on included.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Group, SegmentedControl, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun, type DictOverride } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";
import { KnobSlider, type PanelKnob } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import { PointChart } from "./recordedCharts.js";
import { RC_LIMITS, RC_OPENING, RC_PROBLEMS, RC_QUIZ, RC_STEPS } from "./reboilerCondenserChoiceLesson.js";
import {
  COOLANT, HEATING_WORDS, KNOB_DEFAULTS, SUBCOOLER, crossingSentence, pairBill, singleBill, subcoolShare, zoneRows, RC, caseName, condenserDecisionRows, condenserStopSentence, condenserWarnings, extrapolatedCost, kettleBasisSentence,
  noWeepPressureRange, problemSolutions, reboilerDecisionRows, type DecisionRow, readLive,
  stopSentence, reboilerDutyNote, scanRows, stepRows, type HeatingWord, type LiveRead, type Row,
} from "./reboilerCondenserChoiceFacts.js";

export const RC_THEORY_LABEL = "sec:reboiler-condenser-choice";

const sig = (v: number | null): string => (typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(5))) : "—");
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const MONO = { fontFamily: "monospace", whiteSpace: "pre-wrap", overflowWrap: "anywhere" } as const;

const TITLES: Record<number, string> = {
  1: "The duties and the temperatures the column hands over", 2: "The temperature differences of the two exchangers",
  3: "The kettle and its limits", 4: "The thermosiphon's loop", 5: "The two routes on one duty",
  6: "The same duty under less and more temperature difference", 7: "The two routes under vacuum",
  8: "The condenser variants", 9: "The decision tables",
};

function NumberCard({ n, extra }: { n: number; extra?: React.ReactNode }): JSX.Element {
  const rows: Row[] = stepRows(n);
  return (
    <Box p="xs" style={CARD} data-card={`step${n}`}>
      <Title order={5}>{TITLES[n]}</Title>
      <OriginMark of="engine" run={{ mode: "recorded", case: RC.kettle, commit: "goldens of column32, column32b and column17, and recorded native runs of them" }}
        note="the rows marked engine are stored results of the case named in the last column, or a recorded native run of it with one key changed" />
      <OriginMark of="page" arithmetic="a ratio of two engine rows, the sum of six pressure terms, a difference of two temperatures" note="the rows marked page are the page's arithmetic" />
      {rows.length > 0 && (
        <Box style={SCROLL}>
          <Table withTableBorder withColumnBorders fz="xs" data-table={`step${n}`}>
            <Table.Thead><Table.Tr><Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>unit</Table.Th><Table.Th>origin</Table.Th><Table.Th>case</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              {rows.map((r, i) => (
                <Table.Tr key={i} data-number-of={r.by}>
                  <Table.Td>{r.what}</Table.Td><Table.Td style={{ textAlign: "right" }}>{sig(r.value)}</Table.Td>
                  <Table.Td>{r.unit}</Table.Td><Table.Td>{r.by}</Table.Td><Table.Td>{r.of}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Box>
      )}
      {extra}
    </Box>
  );
}

const sentence = (key: string, label: string, text: string | null): JSX.Element => (
  <Box mt="xs" data-sentence={key}>
    <Text size="xs" c="dimmed">{label}</Text>
    <Text size="xs" style={MONO}>{text ?? "—"}</Text>
  </Box>
);

// ---- step 6: the recorded scan and the live card --------------------------------------------

function ScanTable(): JSX.Element {
  const rows = scanRows();
  const cost = extrapolatedCost();
  return (
    <Box mt="xs" style={SCROLL} data-scan="">
      <OriginMark of="engine" run={{ mode: "recorded", case: RC.kettle, commit: "recorded native runs V1, base, V2, V3 of column32 and column32b" }}
        note="one key changed from the shipped case in each row; the columns that follow are the engine's, and a stopped reboiler shows the sentence the engine printed" />
      <Table withTableBorder withColumnBorders fz="xs">
        <Table.Thead><Table.Tr><Table.Th>run</Table.Th><Table.Th>duty (kW)</Table.Th><Table.Th>log-mean difference (K)</Table.Th><Table.Th>trays that weep</Table.Th><Table.Th>kettle area (m²)</Table.Th><Table.Th>kettle: flux over critical flux</Table.Th><Table.Th>thermosiphon area (m²)</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody>
          {rows.map((r) => (
            <Table.Tr key={r.id} data-scan-row={r.id}>
              <Table.Td>{r.label}</Table.Td><Table.Td>{sig(r.duty)}</Table.Td><Table.Td>{sig(r.LMTD)}</Table.Td><Table.Td>{sig(r.weeping)}</Table.Td>
              <Table.Td>{r.kSentence ? "not sized" : sig(r.kA)}</Table.Td><Table.Td>{sig(r.kFlux)}</Table.Td>
              <Table.Td>{r.tSentence ? "not sized" : sig(r.tA)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      <Box mt="xs" data-extra="area-chart">
        <PointChart id="area-vs-lmtd" xLog yLog gapWord="not sized" xLabel="log-mean temperature difference, K" yLabel="reboiler area, m²"
          ariaLabel="Reboiler area against the log-mean temperature difference for the kettle and the thermosiphon, on logarithmic axes; a reboiler the engine did not size is an open marker on the bottom axis"
          series={[
            { id: "kettle", label: "kettle", marker: "circle", line: true, points: rows.filter((r) => r.LMTD !== null).map((r) => ({ x: r.LMTD!, y: r.kSentence ? null : r.kA })) },
            { id: "thermosiphon", label: "thermosiphon", marker: "square", line: true, points: rows.filter((r) => r.LMTD !== null).map((r) => ({ x: r.LMTD!, y: r.tSentence ? null : r.tA })) },
          ]} />
        <Text size="xs" c="dimmed">The points of the table above, one per run; the engine's sentence for each open marker follows.</Text>
      </Box>
      {rows.filter((r) => r.tSentence || r.kSentence).map((r) => (
        <Box key={r.id} mt={4} data-stop={r.id}>
          <Text size="xs" c="dimmed">{r.label}: the engine's sentence for the reboiler it did not size:</Text>
          <Text size="xs" style={MONO}>{r.tSentence ?? r.kSentence}</Text>
        </Box>
      ))}
      <Box mt="xs" data-extrapolated="">
        <Text size="xs" c="dimmed">The engine's warning beside the kettle's bare-module cost on medium-pressure steam ({sig(cost.bare)} EUR):</Text>
        <Text size="xs" style={MONO}>{cost.warning ?? "—"}</Text>
      </Box>
    </Box>
  );
}

/** The knobs of the live card.  The pressure range is the one MEASURED natively in which no tray weeps
 *  (bin/curate/c588_reboiler_runs.py, pressureScan): 1 tray weeps from the next point of the scan on. */
export const REBOILER_KNOBS: readonly (PanelKnob & { def: number })[] = [
  { id: "P", label: "column pressure", min: 0.3, max: 1.2, step: 0.1, unit: "bar", def: 1.01325,
    why: "the range in which no tray of the column weeps; the engine's own pressure scan" },
];

/** The two overrides of one live setting: ONE `P` in system/flowsheetDict (unit bar), and the reboiler's heating
 *  utility, the SECOND `utility` word of system/postDict (the first is the condenser's coolant). */
export function liveOverrides(P: number, utility: HeatingWord): DictOverride[] {
  return [
    { file: "system/flowsheetDict", key: "P", value: P, unit: "bar" },
    { file: "system/postDict", key: "utility", word: utility, occurrence: 2 },
  ];
}

function LiveItem({ title, read, busy }: { title: string; read: LiveRead | null; busy: boolean }): JSX.Element {
  const r = read?.reboiler;
  return (
    <Box p="xs" style={CARD} data-live-item={title}>
      <Text size="sm" fw={600}>{title}</Text>
      {!read ? <Text size="xs" c="dimmed">{busy ? "running the engine" : "no result yet"}</Text>
        : r!.sized ? (
          <Text size="xs" data-live-sized="">area {sig(r!.A)} m², {sig(r!.nTubes)} tubes, U {sig(r!.U)} W/(m² K), log-mean difference {sig(r!.LMTD)} K, flux over critical flux {sig(r!.fluxOverCHF)}; trays that weep: {sig(read.weeping)}</Text>
        ) : (
          <Box data-live-stopped="">
            <Text size="xs" c="dimmed">The engine did not size this reboiler.  Its sentence:</Text>
            <Text size="xs" style={MONO}>{r!.sentence ?? "—"}</Text>
          </Box>
        )}
    </Box>
  );
}

export interface LiveRuns { K?: RunResult | null; T?: RunResult | null }
function LiveCard({ results }: { results?: LiveRuns }): JSX.Element {
  const injected = results !== undefined;
  const [P, setP] = useState<number>(KNOB_DEFAULTS.P);
  const [word, setWord] = useState<HeatingWord>(KNOB_DEFAULTS.utility);
  const key = JSON.stringify({ P, word });
  const ov = liveOverrides(P, word);
  const k = useMethodRun(injected ? null : caseName("K"), ov, key, "choupoSolve");
  const t = useMethodRun(injected ? null : caseName("T"), ov, key, "choupoSolve");
  const readK = readLive(injected ? results?.K ?? null : k.result, injected ? null : k.log);
  const readT = readLive(injected ? results?.T ?? null : t.result, injected ? null : t.log);
  const range = noWeepPressureRange();
  return (
    <Box p="xs" mt="xs" style={CARD} data-card="live">
      <Title order={5}>Move one knob and read the engine</Title>
      <OriginMark of="engine" run={{ mode: "live", case: RC.kettle, busy: k.busy || t.busy, runKey: key, responds: ["column pressure", "heating utility"] }}
        note="both witness cases run in this browser with the two settings written into their dictionaries; the numbers below are what the engine printed" />
      <OriginMark of="assumption" set={["the column pressure", "the heating utility of the reboiler"]} />
      <KnobSlider knob={REBOILER_KNOBS[0]!} value={P} onChange={setP} showWhy />
      <Text size="xs" c="dimmed" data-live-range="">
        The range stops where the column's own tray check begins to report weeping: the measured scan weeps first at {sig(range.firstWeep)} bar.
      </Text>
      <SegmentedControl size="xs" mt="xs" value={word} onChange={(v) => setWord(v as HeatingWord)} data={HEATING_WORDS.map((w) => ({ value: w, label: { steamLP: "low-pressure steam", steamMP: "medium-pressure steam", steamHP: "high-pressure steam" }[w] }))} data-live-utility="" />
      <Stack gap="xs" mt="xs">
        <LiveItem title="kettle (column32)" read={readK} busy={k.busy} />
        <LiveItem title="thermosiphon (column32b)" read={readT} busy={t.busy} />
      </Stack>
      <Group gap={6} mt="xs"><Text size="xs" c="dimmed">Duty of the column at this pressure: {sig(readK?.duty ?? null)} kW</Text></Group>
    </Box>
  );
}

// ---- steps 8 and 9 --------------------------------------------------------------------------------

const warnings = (name: string, label: string): JSX.Element => (
  <Box mt="xs" data-warnings={name}>
    <Text size="xs" c="dimmed">{label}</Text>
    {condenserWarnings(name).map((w) => <Text key={w} size="xs" style={MONO}>{w}</Text>)}
  </Box>
);

function DecisionTable({ title, rows, ids, leftHead, rightHead }: { title: string; rows: DecisionRow[]; ids: string; leftHead: string; rightHead: string }): JSX.Element {
  return (
    <Box mt="xs" style={SCROLL} data-decision={ids}>
      <Text size="sm" fw={600}>{title}</Text>
      <OriginMark of="engine" run={{ mode: "recorded", case: RC.kettle, commit: "goldens and recorded native runs, each row names its run" }}
        note="every row of the table is an engine number or the engine's own sentence; a rule of practice enters a row only with a source that was read" />
      <Table withTableBorder withColumnBorders fz="xs">
        <Table.Thead><Table.Tr><Table.Th>criterion</Table.Th><Table.Th>{leftHead}</Table.Th><Table.Th>{rightHead}</Table.Th><Table.Th>source</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody>
          {rows.filter((r) => r.resolves()).map((r) => (
            <Table.Tr key={r.criterion} data-decision-row={r.criterion}>
              <Table.Td>{r.criterion}</Table.Td><Table.Td>{r.left}</Table.Td><Table.Td>{r.right}</Table.Td><Table.Td>{r.source}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Box>
  );
}

/** A condenser that must also cool: two exchangers beside one (column47, recorded runs). */
export function SubcoolerCard(): JSX.Element {
  const rows = [...zoneRows("Z0"), ...zoneRows("Z1")];
  return (
    <Box mt="sm" data-card="subcooler">
      <Title order={6}>A condensate that must be cold: two exchangers in series</Title>
      <OriginMark of={["engine", "page"]} run={{ mode: "recorded", case: RC.subcooler, commit: "recorded native runs" }} note="the two columns marked by hand are worked out on this page" />
      <Text size="sm">
        A decanter separates the two liquids of a wet solvent at {(SUBCOOLER.Z0.decanterT_K - 273.15).toFixed(0)} °C.  The overhead must condense and then cool by {(rows[1]!.Tin - rows[1]!.Tout).toFixed(1)} K.
        Cooling water arrives at 25 °C and cannot finish that, so a second exchanger on chilled water does.  Choupo splits the duty of the column between the two by enthalpy: {(100 * subcoolShare()).toFixed(1)} % of it is cooling.
      </Text>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="subcooler">
          <Table.Thead><Table.Tr><Table.Th>exchanger</Table.Th><Table.Th>coolant</Table.Th><Table.Th>duty, kW</Table.Th><Table.Th>process side, K</Table.Th><Table.Th>log-mean difference, K</Table.Th><Table.Th>by hand, K</Table.Th>
            <Table.Th>area, m²</Table.Th><Table.Th>bill, EUR/h</Table.Th><Table.Th>by hand, EUR/h</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{rows.map((r) => (
            <Table.Tr key={r.id} data-zone={r.id}><Table.Td>{r.what}</Table.Td><Table.Td>{r.utility}</Table.Td><Table.Td>{sig(r.duty)}</Table.Td><Table.Td>{r.Tin.toFixed(2)} to {r.Tout.toFixed(2)}</Table.Td>
              <Table.Td>{sig(r.LMTD)}</Table.Td><Table.Td>{sig(r.LMTDbyHand)}</Table.Td><Table.Td>{sig(r.area)}</Table.Td><Table.Td>{sig(r.eur)}</Table.Td><Table.Td>{sig(r.eurByHand)}</Table.Td></Table.Tr>
          ))}</Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">
        The pair costs {sig(pairBill())} EUR/h and the single exchanger {sig(singleBill())} EUR/h.  By hand the bill is the duty in kW times 0.0036 GJ per kWh times the price of the coolant: {COOLANT.coolingWater.cost} EUR/GJ for cooling water and {COOLANT.chilledWater.cost} for chilled water.
        The area of the single exchanger is no saving: its design treats all the duty as condensation, whose film is better than that of a liquid that cools.
      </Text>
      <Text size="sm">The liquids of this case come from a group-contribution estimate, and no measurement is compared.</Text>
      {sentence("subcool-cross", "The subcooler on cooling water, the run does not size it:", crossingSentence())}
    </Box>
  );
}

const outsideTheRoute = (
  <Stack gap={2} mt="xs" data-outside-route="">
    <Text size="xs">Outside the engine's design route (Theory Guide, {RC_THEORY_LABEL}, and the thermosiphon section it points to): a horizontal thermosiphon, a pumped (forced-circulation) loop, and the wavy or turbulent condensing film.</Text>
  </Stack>
);

function Problems(): JSX.Element {
  const sol = problemSolutions();
  return (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["page", "assumption"]} assumed={<>the rows of the shipped cases and of the recorded runs; no property is looked up</>}
        arithmetic="the arithmetic of the steps above, evaluated on the rows of the cases"
        note="the problems are on rows of the chapter; their solutions are the page's arithmetic" />
      {RC_PROBLEMS.map((p) => (
        <Box key={p.n} p="xs" style={CARD} data-problem={p.n}>
          <Title order={5}>Problem {p.n}. {p.title}</Title>
          <Text size="sm" mt={4} data-problem-statement="">{p.statement}</Text>
          <details data-problem-solution="" style={{ marginTop: 6 }}>
            <summary style={{ cursor: "pointer", fontSize: "var(--mantine-font-size-sm)" }}>Worked solution</summary>
            <Stack gap={2} mt={4}>
              {sol[p.n]!.lines.map((l) => <Text key={l} size="sm">{l}</Text>)}
              <Text size="sm" c="dimmed">Where it goes wrong. {sol[p.n]!.error}</Text>
            </Stack>
          </details>
        </Box>
      ))}
    </Stack>
  );
}

// ---- the sections of the chapter, as data -----------------------------------------------------

/** The sections of the chapter, as data; exported so a test reads the table of contents. */
export function reboilerBlocks(live?: LiveRuns): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const extras: Record<number, React.ReactNode> = {
    1: sentence("duty-note", "The engine's own note on the reboiler duty (an advisory of the run):", reboilerDutyNote()),
    3: (
      <>
        {sentence("cooper-1", "Cooper's law named alone, the engine stops (the run stops, no number is produced):", stopSentence("CO1", "K", "reboiler"))}
        {sentence("cooper-2", "With the pressure factor deleted, it stops again:", stopSentence("CO2", "K", "reboiler"))}
      </>
    ),
    4: sentence("return-line", "A return line narrower than the loop can carry, the engine stops:", stopSentence("V6", "T", "reboiler")),
    5: sentence("basis", "The engine's own sentence on the kettle's shell and what is costed:", kettleBasisSentence()),
    6: <><ScanTable /><LiveCard results={live} /></>,
    8: (
      <>
        {sentence("condenser-c4", "Condensation inside horizontal tubes, the engine stops:", condenserStopSentence("C4"))}
        {warnings("base", "The engine's warning on the shipped condenser:")}
        {warnings("C2", "The engine's warnings with the vapor on the shell of vertical tubes:")}
        <SubcoolerCard />
      </>
    ),
    9: (
      <>
        <DecisionTable title="Reboiler" rows={reboilerDecisionRows()} ids="reboiler" leftHead="kettle" rightHead="vertical thermosiphon" />
        <DecisionTable title="Condenser" rows={condenserDecisionRows()} ids="condenser" leftHead="result" rightHead="second result" />
        {outsideTheRoute}
      </>
    ),
  };
  return RC_STEPS.map((s) => ({
    id: `step${s.n}`, title: s.title,
    pieces: [{ kind: "step", n: s.n } as Piece, bench(<NumberCard n={s.n} extra={extras[s.n]} />)],
  })).concat([{ id: "problems", title: "Open problems with worked solutions", pieces: [bench(<Problems />)] }]);
}

export function ReboilerCondenserChoiceTool({ live }: { live?: LiveRuns } = {}): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: "Choose the reboiler and the condenser",
    question: RC_OPENING,
    steps: RC_STEPS,
    quiz: RC_QUIZ,
    limits: RC_LIMITS,
    blocks: reboilerBlocks(live),
  };
  return <LessonDocument tool="reboiler-condenser-choice" doc={doc} />;
}

export default ReboilerCondenserChoiceTool;
