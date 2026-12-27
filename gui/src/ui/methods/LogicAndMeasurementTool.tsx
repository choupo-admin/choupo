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


/*---------------------------------------------------------------------------*\
  LogicAndMeasurementTool -- the chapter "What a run proves and what it assumes"
  (tool id `logic-and-measurement`, BACKLOG C656), in the handbook form.

  Every exhibit is a card with its TAG (proves / assumes / hand check / measures,
  rule L-1 of the design).  The verdicts are read from files, never typed (L-2);
  the efficiency slider is the steam-cycle chapter's knob (L-3), run live; the
  stop at an efficiency above one is a recorded run behind a button, never a
  slider position.  The band of an assumption is always two numbers from two runs
  (L-4) and a broken band is shown with the same closure beside it (L-5).
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Button, Group, Loader, Slider, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { KNOBS, knobOverrides } from "./rankineCycleFacts.js";
import {
  CASES, ETA_CASE, ETA_GUESS, EXHIBIT_TAGS, TABLE, TAG_WORDS, agreementSpreadPct, anchoredCases, ceilingWork, etaRows,
  guessShortfallPct, handAnchors, hxRatios, hxRows, lawOf, lawRowsOf, modelRows, pairRows, plantAnchors, productChangePct,
  relPct, scaleChangePct, turbineRefusal, wilsonRefusal, workAtEta, RANKINE_WITNESS,
  daviesAdvisory, daviesRows, eosMolarMass, eosReference, eosRows, eosSpread, hamerWu, problemSolutions,
  type AnchorLine, type ExhibitId, type LawRow, type RecordedRun,
} from "./logicAndMeasurementFacts.js";
import { LOGIC_LIMITS, LOGIC_OPENING, LOGIC_STEPS } from "./logicAndMeasurementLesson.js";
import { LOGIC_PROBLEMS, LOGIC_QUIZ } from "./logicAndMeasurementQuiz.js";

export const LOGIC_THEORY_LABEL = "sec:logic-and-measurement";
const RECORDED_AT = "ebedb2d7ea";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "\u2014";
export const g3 = sig(3), g4 = sig(4), g6 = sig(6);
/** A difference in per cent, two significant figures, with its sign. */
const pct2 = (v: number | null): string => (v === null ? "\u2014" : `${v < 0 ? "\u2212" : "+"}${sig(2)(Math.abs(v))} %`);
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const rec = (c: string): EngineRun => ({ mode: "recorded", case: c, commit: RECORDED_AT });
const live = (c: string, busy: boolean, key: string): EngineRun => ({ mode: "live", case: c, busy, runKey: key });

function Frame({ id, tag, title, run, arithmetic, children }: {
  id: ExhibitId | string; tag: ExhibitId | null; title: string; run: EngineRun; arithmetic?: string; children: React.ReactNode;
}): JSX.Element {
  const t = tag ? EXHIBIT_TAGS[tag] : null;
  return (
    <Box p="xs" style={CARD} data-card={id} data-tag={t ?? undefined}>
      <Group gap={8} wrap="wrap" align="baseline">
        <Title order={5}>{title}</Title>
        {t && <Text size="xs" fw={700} data-tag-word={t} title={TAG_WORDS[t]}>[{t}]</Text>}
      </Group>
      <OriginMark of="engine" run={run} note="the rows marked engine are verdicts and numbers the engine wrote, read from its files or from the stored results of the case" />
      {arithmetic && <OriginMark of="page" arithmetic={arithmetic} note="every ratio, shortfall and slope marked page is the page's arithmetic on engine numbers" />}
      <Box style={SCROLL}>{children}</Box>
    </Box>
  );
}

function LawTable({ rows, id }: { rows: readonly LawRow[]; id: string }): JSX.Element {
  return (
    <Table withTableBorder withColumnBorders fz="xs" data-table={id}>
      <Table.Thead><Table.Tr>
        <Table.Th>law</Table.Th><Table.Th>severity</Table.Th><Table.Th>verdict</Table.Th><Table.Th>value</Table.Th>
        <Table.Th>band</Table.Th><Table.Th>reason</Table.Th><Table.Th>scope</Table.Th>
      </Table.Tr></Table.Thead>
      <Table.Tbody>
        {rows.map((r) => (
          <Table.Tr key={r.law} data-law={r.law} data-verdict={r.verdict} data-number-of="engine">
            <Table.Td>{r.law}</Table.Td><Table.Td>{r.severity}</Table.Td><Table.Td fw={700}>{r.verdict}</Table.Td>
            <Table.Td>{r.value || "\u2014"}</Table.Td><Table.Td>{r.band || "\u2014"}</Table.Td>
            <Table.Td>{r.reason || "\u2014"}</Table.Td><Table.Td>{r.scope || "\u2014"}</Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  );
}

const SIMPLE = (head: string[], id: string, rows: { key: string; cells: (string | JSX.Element)[]; by?: string }[]): JSX.Element => (
  <Table withTableBorder withColumnBorders fz="xs" data-table={id}>
    <Table.Thead><Table.Tr>{head.map((h) => <Table.Th key={h}>{h}</Table.Th>)}</Table.Tr></Table.Thead>
    <Table.Tbody>{rows.map((r) => (
      <Table.Tr key={r.key} data-number-of={r.by}>{r.cells.map((c, i) => <Table.Td key={i} style={i > 0 ? { textAlign: "right" } : undefined}>{c}</Table.Td>)}</Table.Tr>
    ))}</Table.Tbody>
  </Table>
);

// ---- step 1 ------------------------------------------------------------------------------------------

export function LawsCard(): JSX.Element {
  const rows = TABLE.runs.rankine.laws;
  return (
    <Frame id="laws" tag="laws" title="Example 1. The laws file of a steam cycle (recorded run)" run={rec(CASES.rankine)}>
      <LawTable rows={rows} id="laws" />
      <Text size="xs" mt={4} data-two-scales="">
        Two scales in one file: the mass row is a closure (out over in, near one hundred per cent) and the element row is the
        deviation of the worst element (near zero), so each is read through its verdict.
      </Text>
    </Frame>
  );
}

// ---- step 2 ------------------------------------------------------------------------------------------

export function ClosuresCard(): JSX.Element {
  const a = TABLE.runs.pairScale["1.0"]!, b = TABLE.runs.pairScale["0.5"]!;
  const row = (name: string, r: RecordedRun, law: string) => ({ key: `${name}${law}`, cells: [name, law, lawOf(r.laws, law)?.verdict ?? "\u2014", lawOf(r.laws, law)?.value ?? "\u2014"], by: "engine" });
  return (
    <Frame id="closures" tag="closures" title="Example 2. The decanter's two closures, the cited pair and the pair at half strength (recorded runs)" run={rec(CASES.decanter)}>
      {SIMPLE(["run", "law", "verdict", "value"], "closures", [
        row("cited pair", a, "mass"), row("cited pair", a, "elements"), row("pair at half strength", b, "mass"), row("pair at half strength", b, "elements"),
      ])}
    </Frame>
  );
}

// ---- step 3 ------------------------------------------------------------------------------------------

export function UnitsCard(): JSX.Element {
  const units = TABLE.runs.rankine.lawUnits.filter((u) => u.law === "secondLaw");
  return (
    <Frame id="units" tag="units" title="Example 3. Entropy made in each unit of the steam cycle (recorded run)" run={rec(CASES.rankine)}>
      {SIMPLE(["unit", "entropy generated", "unit of the value", "tolerance", "verdict"], "units", units.map((u) => ({
        key: u.unit, by: "engine", cells: [u.unit, g4(Number(u.value)), u.units, g3(Number(u.tolerance)), u.outcome],
      })))}
    </Frame>
  );
}

// ---- step 4 ------------------------------------------------------------------------------------------

export function EfficiencyCard({ eta, setEta, run, busy }: {
  eta: number; setEta: (v: number) => void; run: RunResult | null; busy: boolean;
}): JSX.Element {
  const knob = KNOBS.find((k) => k.id === "turbineEta")!;
  const rows = etaRows();
  const [stopped, setStopped] = useState(false);
  const ref = turbineRefusal();
  const liveW = run?.kpis?.["steamTurbine"]?.["W_gen_kW"] ?? null;
  const liveLaws = lawRowsOf(run);
  const short = guessShortfallPct();
  return (
    <Frame id="efficiency" tag="efficiency" title="Example 4. The turbine's efficiency as a knob (live run, and the recorded ladder)" run={live(CASES.rankine, busy, `eta:${eta}`)}
      arithmetic="the work of the machine at efficiency one times the efficiency, and the shortfall of the work at a guessed efficiency against the case's own, in per cent">
      <Group gap={8} align="center" wrap="wrap">
        <Text size="xs">turbine efficiency</Text>
        <Slider value={eta} onChange={setEta} min={knob.min} max={knob.max} step={0.01} w={220} aria-label="turbine efficiency" data-slider="eta" />
        <Text size="xs" data-eta-value="">{g3(eta)}</Text>
        {busy && <Loader size="xs" />}
      </Group>
      <Text size="xs" mt={4} data-live-work="">
        shaft work of this run: {g6(liveW)} kW (engine); the ceiling, at efficiency one: {g6(ceilingWork())} kW (engine); work as the proportion of the two: {g6(workAtEta(eta))} kW (page)
      </Text>
      {liveLaws && <LawTable rows={liveLaws} id="efficiency-live" />}
      {SIMPLE(["efficiency", "shaft work, kW", "every judged law", "second law"], "ladder", rows.map((r) => ({
        key: r.eta, by: "engine", cells: [r.eta === ETA_CASE ? `${r.eta} (the case)` : r.eta, g6(r.W), r.allHold ? "HOLDS" : "see file", lawOf(r.laws, "secondLaw")?.verdict ?? "\u2014"],
      })))}
      <Text size="xs" mt={4} data-shortfall="">
        A guess of {ETA_GUESS} where the case has {ETA_CASE}: the work changes by {g3(short)} % (page: two runs, one ratio).
      </Text>
      <Group gap={8} mt={4}>
        <Button variant="default" size="compact-xs" data-stop-button="" onClick={() => setStopped(true)} aria-pressed={stopped}>Show the run with an efficiency above one</Button>
      </Group>
      {stopped && (
        <Box data-stop="" mt={4}>
          <Text size="xs">The engine's own sentence, from a recorded run (exit {ref.exit}); every law is then NOT_JUDGED with the reason {lawOf(ref.laws, "energy")?.reason}:</Text>
          <Text size="xs" ff="monospace" data-stop-text="">{ref.error}</Text>
        </Box>
      )}
    </Frame>
  );
}

// ---- step 5 ------------------------------------------------------------------------------------------

export function CorrelationCard(): JSX.Element {
  const [g, d] = hxRows(); const r = hxRatios();
  const row = (what: string, a: number | null, b: number | null, unit: string, q: number | null) =>
    ({ key: what, by: "engine", cells: [what, g4(a), g4(b), unit, g4(q)] });
  return (
    <Frame id="correlation" tag="correlation" title="Example 5. One exchanger, two tube-side correlations (stored results)" run={rec(CASES.hxGnielinski)}
      arithmetic="the ratio of the second run to the first for each quantity, and the logarithm of the duty ratio over the logarithm of the coefficient ratio">
      {SIMPLE(["quantity", "Gnielinski", "Dittus-Boelter", "unit", "ratio (page)"], "correlation", [
        row("tube-side Nusselt number", g.Nu, d.Nu, "-", r.Nu), row("overall coefficient", g.U, d.U, "W/(m2 K)", r.U),
        row("duty", g.Q, d.Q, "kW", r.Q), row("heat-transfer area", g.area, d.area, "m2", g.area && d.area ? d.area / g.area : null),
        row("number of transfer units", g.NTU, d.NTU, "-", null), row("effectiveness", g.eps, d.eps, "-", null),
      ])}
      <Text size="xs" mt={4} data-attenuation="">
        Attenuation, the relative change of the duty per relative change of the overall coefficient: {g3(r.attenuation)} (page, from the two runs).
        The tube film holds {g3(r.tubeShare === null ? null : 100 * r.tubeShare)} % of the total resistance of the first run (page).
      </Text>
    </Frame>
  );
}

// ---- step 6 ------------------------------------------------------------------------------------------

export function ThreeValuesCard(): JSX.Element {
  const dec = lawOf(TABLE.runs.pairScale["1.0"]!.laws, "energy")!;
  const cyc = lawOf(TABLE.runs.rankine.laws, "mass")!;
  const ref = turbineRefusal(); const refE = lawOf(ref.laws, "energy")!;
  const hx = lawOf(TABLE.runs.hxGnielinski.laws, "energy")!;
  const row = (where: string, l: LawRow) => ({ key: where, by: "engine", cells: [where, l.law, l.verdict, l.reason || "\u2014", l.detail || "\u2014"] });
  return (
    <Frame id="three-values" tag="threeValues" title="Example 6. The verdicts that are not HOLDS (recorded runs)" run={rec(CASES.decanter)}>
      {SIMPLE(["where", "law", "verdict", "reason", "the engine's detail"], "three-values", [
        row("the decanter", dec), row("the sized exchanger", hx), row("the closed steam cycle", cyc), row("a run stopped at its input", refE),
      ])}
    </Frame>
  );
}

// ---- step 7 ------------------------------------------------------------------------------------------

function PairChart(): JSX.Element {
  const rows = pairRows();
  const W = 520, H = 230, L = 52, R = 14, T = 20, B = 40;
  const xs = (s: number) => L + ((s - 0.5) / 0.5) * (W - L - R);
  const max = Math.max(...rows.map((r) => r.goldenKmolH ?? 0)) * 1.35;
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  const pts = rows.map((r) => [xs(Number(r.scale)), y(r.goldenKmolH ?? 0)] as const);
  const ytop = T + 6;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="butanol-rich product against the strength of the pair, with the mass closure flat at the top" style={{ width: "100%", maxWidth: 560 }} data-figure="pair-scale">
      <line x1={L} y1={H - B} x2={W - R} y2={H - B} stroke="currentColor" opacity={0.5} />
      <line x1={L} y1={T} x2={L} y2={H - B} stroke="currentColor" opacity={0.5} />
      {/* one liquid on one side and two on the other: no line joins the two kinds of answer */}
      {pts.slice(1).map((p, i) => ((rows[i]!.goldenKmolH ?? 0) > 0 && (rows[i + 1]!.goldenKmolH ?? 0) > 0
        ? <line key={rows[i]!.scale} x1={pts[i]![0]} y1={pts[i]![1]} x2={p[0]} y2={p[1]} stroke="var(--mantine-color-blue-6)" strokeWidth={2} /> : null))}
      {rows.map((r, i) => (
        <g key={r.scale}>
          <circle cx={pts[i]![0]} cy={pts[i]![1]} r={4} fill="var(--mantine-color-blue-6)" />
          <text x={pts[i]![0]} y={H - B + 14} fontSize={11} textAnchor="middle" fill="currentColor">{r.scale}</text>
          <text x={pts[i]![0]} y={pts[i]![1] - 8} fontSize={10} textAnchor="middle" fill="currentColor">{g4(r.goldenKmolH)}</text>
          <circle cx={pts[i]![0]} cy={ytop} r={3} fill="var(--mantine-color-teal-7)" />
        </g>
      ))}
      <line x1={L} y1={ytop} x2={W - R} y2={ytop} stroke="var(--mantine-color-teal-7)" strokeDasharray="4 3" />
      <text x={W - R} y={ytop - 4} fontSize={10} textAnchor="end" fill="currentColor">mass closure {g6(rows[0]!.massClosure)} % in every run</text>
      <text x={(L + W - R) / 2} y={H - 6} fontSize={11} textAnchor="middle" fill="currentColor">strength of the pair, 1 = the cited pair</text>
      <text x={14} y={(T + H - B) / 2} fontSize={11} textAnchor="middle" fill="currentColor" transform={`rotate(-90 14 ${(T + H - B) / 2})`}>butanol-rich product, kmol/h</text>
    </svg>
  );
}

export function PairCard(): JSX.Element {
  const rows = pairRows(); const models = modelRows();
  return (
    <Frame id="pair-strength" tag="pairStrength" title="Example 7. The decanter against the strength of the pair (stored results and recorded runs)" run={rec(CASES.decanter)}
      arithmetic="the change of the pair's strength and of the product against the cited pair, in per cent; the kmol/s of a golden row in kmol/h; the spread of three products as a share of the largest">
      <PairChart />
      {SIMPLE(["strength of the pair", "change of the pair, %", "butanol-rich, kmol/h", "change of the product, %", "mass closure, %", "min of the tangent-plane distance", "certificate tolerance", "certificate"], "pair-scale",
        rows.map((r) => ({
          key: r.scale, by: "engine",
          cells: [r.scale, g3(scaleChangePct(r.scale)), g6(r.goldenKmolH), g3(productChangePct(r.scale)), g6(r.massClosure), g4(r.tmMin), g3(r.epsilon), r.verdict],
        })))}
      <Text size="xs" mt={6}>Other liquid models on the same feed:</Text>
      {SIMPLE(["liquid model", "butanol-rich, kmol/h", "mass closure, %", "min of the tangent-plane distance", "certificate"], "models",
        models.map((m) => ({ key: m.model, by: "engine", cells: [m.model, g6(m.kmolH), g6(m.massClosure), g4(m.tmMin), m.verdict] })))}
      <Text size="xs" mt={4} data-agreement="">
        The cited pair, the catalogue pair and the group-contribution model agree within {g3(agreementSpreadPct())} % of the largest product (page).
        Another model of the family stops at the input, by name: <Text span ff="monospace" size="xs">{wilsonRefusal()}</Text>
      </Text>
      <Text size="xs" mt={4} data-phase-count="">
        Counted by the page for the two answers at a fixed temperature and pressure: two components in two liquids leave zero degrees of freedom for the compositions,
        two components in one liquid leave one.
      </Text>
    </Frame>
  );
}

// ---- step 10 -----------------------------------------------------------------------------------------

const anchorRows = (a: AnchorLine[], id: string): JSX.Element =>
  SIMPLE(["quantity", "engine", "anchor row", "engine against anchor, % (page)"], id, a.map((x) => ({ key: x.what, by: "engine", cells: [x.what, g6(x.engine), g6(x.anchor), g3(x.diffPct)] })));

export function AnchorsCard(): JSX.Element {
  return (
    <Stack gap="xs">
      <Frame id="anchors-hand" tag="anchorsHand" title="Example 10. The steam cycle's anchor rows: a hand calculation" run={rec(CASES.rankine)} arithmetic="the difference of the engine's row from the anchor row, in per cent">
        {anchorRows(handAnchors().filter((a) => a.engine !== null), "anchors-hand")}
      </Frame>
      <Frame id="anchors-plant" tag="anchorsPlant" title="Example 11. The butane splitter's anchor rows: the plant's measurement" run={rec(CASES.splitter)} arithmetic="the difference of the engine's row from the anchor row, in per cent">
        {anchorRows(plantAnchors(), "anchors-plant")}
        <Text size="xs" mt={4} data-anchor-count="">Cases of the tree that carry at least one anchor row: {anchoredCases()} (generated from the golden files; hand checks and published tables are counted with measurements).</Text>
      </Frame>
    </Stack>
  );
}

// ---- step 11 -----------------------------------------------------------------------------------------

const QUESTIONS: { id: string; q: string; steps: string; shown: () => JSX.Element }[] = [
  { id: "judged", q: "Which laws were judged on this run, and which were not?", steps: "steps 1 and 6", shown: () => <LawTable rows={TABLE.runs.pairScale["1.0"]!.laws} id="recall-laws" /> },
  { id: "assumed", q: "Which inputs are assumptions, and what bound does logic put on each?", steps: "step 4", shown: () => <Text size="xs">The turbine's efficiency: above zero and at most one; every value between passes every law.</Text> },
  { id: "controlled", q: "How much of the answer does each assumption control?", steps: "steps 5 and 7", shown: () => <Text size="xs">Two numbers from two runs: the exchanger duty changes {g3(relPct(hxRows()[0].Q, hxRows()[1].Q))} % for a change of the correlation (page); the decanter product changes {g3(productChangePct("0.9"))} % for a tenth of the pair's strength (page).</Text> },
  { id: "measured", q: "Which number was ever measured?", steps: "step 10", shown: () => <Text size="xs">Only an anchor row whose source is a plant or a laboratory: {plantAnchors().length} rows of the butane splitter on this page.</Text> },
];

export function RecallCard(): JSX.Element {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  return (
    <Box p="xs" style={CARD} data-card="recall">
      <Title order={5}>Four questions for any run</Title>
      <Stack gap="xs">
        {QUESTIONS.map((q) => (
          <Box key={q.id} data-question={q.id}>
            <Text size="sm">{q.q} <Text span size="xs" c="dimmed">({q.steps})</Text></Text>
            <Button variant="default" size="compact-xs" data-reveal={q.id} aria-expanded={!!open[q.id]} onClick={() => setOpen({ ...open, [q.id]: !open[q.id] })}>
              {open[q.id] ? "hide the exhibit" : "show the exhibit"}
            </Button>
            {open[q.id] && <Box mt={4} style={SCROLL}>{q.shown()}</Box>}
          </Box>
        ))}
      </Stack>
    </Box>
  );
}

// ---- step 8 ------------------------------------------------------------------------------------------

export function EosCard(): JSX.Element {
  const rows = eosRows(); const ref = eosReference();
  return (
    <Frame id="critical-point" tag="criticalPoint" title="Example 8. Three equations of state far from and near the critical point (stored results)" run={rec(CASES.eosLadder)}
      arithmetic="the largest volume over the smallest among the three equations at each state; the density of each equation, molar mass over volume, against the reference density">
      {SIMPLE(["equation", "volume at 450 K and 1 bar, m3/mol", "density against the reference", "volume at 650 K and 230 bar, m3/mol", "density against the reference"], "eos",
        rows.map((r) => ({ key: r.label, by: "engine", cells: [r.label, g6(r.v450), pct2(r.dev450),
          r.v650second === null ? g6(r.v650) : `${g6(r.v650)} and ${g6(r.v650second)} (two roots)`,
          r.v650second === null ? pct2(r.dev650) : `${pct2(r.dev650)} and ${pct2(r.dev650second)}`] })))}
      <Text size="xs" mt={4} data-eos-hand="">
        By hand, {rows[0]!.label} at 450 K: the molar mass of water, {g6(eosMolarMass())} kg/kmol, over 1000 and over the volume is a density of
        {" "}{g4(eosMolarMass()! / 1000 / rows[0]!.v450!)} kg/m3; the reference is {g4(ref.rho450)} kg/m3, so the difference is {pct2(rows[0]!.dev450)}.
      </Text>
      <Text size="xs" mt={4} data-eos-spread="">
        Largest volume over smallest: {g4(eosSpread("v450"))} at the low-pressure state, {g4(eosSpread("v650"))} at the near-critical state (page).
        The reference equation finds {g3(ref.roots650)} density root there ({g6(ref.rho650)} kg/m3) and {g3(ref.roots450)} at the low-pressure state (engine).
      </Text>
    </Frame>
  );
}

// ---- step 9 ------------------------------------------------------------------------------------------

export function DaviesCard(): JSX.Element {
  const rows = daviesRows(); const hw = hamerWu();
  return (
    <Frame id="electrolyte-range" tag="electrolyteRange" title="Example 9. Sodium in NaCl brines, the simple law against Pitzer-HMW (stored results)" run={rec(CASES.davies)}
      arithmetic="the coefficient of the simple law over that of Pitzer-HMW at each molality">
      {SIMPLE(["molality, mol/kg", "ionic strength, mol/kg", "simple law", "Pitzer-HMW", "ratio (page)"], "davies",
        rows.map((r) => ({ key: r.m, by: "engine", cells: [r.m, g4(r.I), g6(r.davies), g6(r.hmw), g4(r.ratio)] })))}
      <Text size="xs" mt={4} data-advisory="">The engine's own advisory, printed when the case reads the simple law:</Text>
      <Text size="xs" ff="monospace" style={{ overflowWrap: "anywhere" }} data-advisory-text="">{daviesAdvisory()}</Text>
      <Text size="xs" mt={4} data-held="">
        Pitzer-HMW is held to {g3(hw.nMeasured)} measured coefficients of Hamer and Wu with a mean deviation of {g3(hw.aadPct)} % (engine, a fit-consistency row).
      </Text>
    </Frame>
  );
}

// ---- the open problems ------------------------------------------------------------------------------

export function ProblemsCard(): JSX.Element {
  const sol = problemSolutions();
  return (
    <Stack gap="sm" data-problems="">
      <OriginMark of="page" arithmetic="the arithmetic of the chapter's rows evaluated on the numbers of each statement" note="the solutions are the page's arithmetic on engine rows" />
      {LOGIC_PROBLEMS.map((p) => (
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

// ---- the document ------------------------------------------------------------------------------------

export function logicBlocks(parts: Record<string, React.ReactNode>): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const sec = (id: string, n: number): LessonBlock => ({ id, title: LOGIC_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, bench(parts[id])] });
  const out: LessonBlock[] = [
    sec("laws", 1), sec("closures", 2), sec("units", 3), sec("efficiency", 4), sec("correlation", 5), sec("three-values", 6), sec("pair-strength", 7),
  ];
  for (const n of [8, 9]) if (LOGIC_STEPS.some((s) => s.n === n)) out.push(sec(n === 8 ? "critical-point" : "electrolyte-range", n));
  out.push(sec("anchors", 10), sec("recall", 11));
  if (LOGIC_PROBLEMS.length) out.push({ id: "problems", title: "Open problems with worked solutions", pieces: [bench(parts["problems"])] });
  return out;
}

export interface LogicRuns { eta?: RunResult | null }

export function LogicAndMeasurementTool({ results }: { results?: LogicRuns } = {}): JSX.Element {
  const isLive = results === undefined;
  const knob = KNOBS.find((k) => k.id === "turbineEta")!;
  const [eta, setEta] = useState<number>(knob.declared);
  const ov = knobOverrides({ turbineEta: eta });
  const run = useMethodRun(isLive ? RANKINE_WITNESS : null, ov, `logic:eta:${eta}`, "choupoSolve");
  const etaRun = isLive ? run.result : results?.eta ?? null;
  const doc: LessonDoc = {
    form: "handbook",
    title: "What a run proves and what it assumes",
    question: LOGIC_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">{LOGIC_LEAD_LINE}: an efficiency guessed at {ETA_GUESS} where the case has {ETA_CASE} leaves the work {g3(guessShortfallPct() === null ? null : Math.abs(guessShortfallPct()!))} % short, and every law still holds.</Text>
        <OriginMark of="page" arithmetic="the work of the run at the guessed efficiency against the work of the case, from two recorded runs" />
      </Group>
    ),
    steps: LOGIC_STEPS,
    quiz: LOGIC_QUIZ,
    limits: LOGIC_LIMITS,
    blocks: logicBlocks({
      laws: <LawsCard />, closures: <ClosuresCard />, units: <UnitsCard />,
      efficiency: <EfficiencyCard eta={eta} setEta={setEta} run={etaRun} busy={isLive && run.busy} />,
      correlation: <CorrelationCard />, "three-values": <ThreeValuesCard />, "pair-strength": <PairCard />,
      "critical-point": <EosCard />, "electrolyte-range": <DaviesCard />, anchors: <AnchorsCard />, recall: <RecallCard />, problems: <ProblemsCard />,
    }),
  };
  return <LessonDocument tool="logic-and-measurement" doc={doc} />;
}

const LOGIC_LEAD_LINE = "Where logic reaches, the hammer need not";
export default LogicAndMeasurementTool;
