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
  SinesPtaTool -- the chapter "Economic appraisal and project risk: lessons
  from the Sines PTA plant" (DEV.md 4c C143; a handbook chapter since C535).

  THE TASK (CLAUDE.md section 10): from the documents of a real plant's
  appraisal to the relations of a discounted cash flow with its spread, its
  merchant share and its break-even, each statement with its source and its
  status, and the risks the documents record read as four separate facts.

  ONE THREAD (C778): the first section tells the case (what was decided, on
  which numbers, what went wrong, what was on record) and defines the four
  terms of the figure in words; the sections build them in the order of the
  calculation, then read the record; the conclusion puts seven questions,
  each linked to the section that answers it, and the engineer's statement.

  ONE FIGURE, drawn in the first section: a simplified, pre-tax, unfinanced appraisal on
  inputs that are mostly assumptions, with its NPV against a constant spread
  and its break-even.  It is the chapter's own arithmetic (sinesPta.ts) and
  is marked as such.  The engine computes a discounted cash flow of its own
  but has no spread, no captive customer and no merchant share; Example 6
  runs a bundled case (economics04, a spray-drying plant) with its tax rate
  set to zero and reads the engine's NPV as a straight line in the selling
  price, as a STAND-IN for the structure of the relation, never as the Sines
  plant.

  FOUR KINDS OF STATEMENT, told apart in ink AND in words on every table and
  beside every result: documented, attributed conclusion, own calculation,
  assumption (sinesPta.ts `Status`).  The notice that the appraisal is an
  illustrative teaching scenario sits IMMEDIATELY beside its results;
  tests/sinesPta.test.ts holds that.

  THE FACTS are in sinesPta.ts and the prose in sinesPtaLesson.ts, both
  React-free, both from one record (docs/design/the-sines-pta-plant-
  appraisal-and-project-risk.md) and both held by tests/sinesPta.test.ts.

  THE TWO LINE COLOURS are the semantic inks "info" and "warning" (theme/
  inks), read inside render for the scheme in force; the second line is also
  dashed and both are named in the legend, so identity is never colour alone.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";

import {
  Alert, Anchor, Badge, Box, Group, Loader, Paper, Stack, Table, Text, Title,
} from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import { ink } from "../../theme/inks.js";
import { Plot, PLOT_COLORS, PLOT_CONFIG, darkLayout } from "../plotting/plotly.js";
import { TornadoPlot } from "../plotting/TornadoPlot.js";
import { KnobNumber, PanelNote } from "./knobPanel.js";
import { TexText } from "./lessonStep.js";
import {
  LessonDocument, blockDomId, type LessonBlock, type LessonDoc, type Piece,
} from "./lessonDocument.js";
import { OriginMark, type EngineRun } from "./origin.js";
import { ECON_DEFAULTS, ECON_WITNESS, econOverrides } from "./plantRunEngine.js";
import {
  SINES_INSTITUTIONAL_NOTE, SINES_LIMITS, SINES_MARKET_QUOTES, SINES_OPENING,
  SINES_QUESTIONS, SINES_QUIZ, SINES_RISKS, SINES_SCOPE, SINES_STEPS,
  SINES_TITLE, type Quote, type Recorded, type RiskCard,
} from "./sinesPtaLesson.js";
import {
  APPRAISAL_INPUTS, CAPEX_HISTORY, DEFAULT_APPRAISAL, IVL_REPORT_URLS,
  LOSS_METRICS, OFFTAKE, PERIOD_WORD, PUBLISHED_SPREADS, SCENARIO_NOTICE,
  SOURCES, STATUS_MEANING, STATUS_WORD, TIMELINE, annuityFactor, appraise,
  breakEvenSpread, downsideCases, lineThrough, merchantShareAt, npvCurve,
  npvSlopeInSpread, offtakeRows, publishedComparison, pvCapitalTerms,
  tornadoFigure, type Appraisal, type Period, type Status,
} from "./sinesPta.js";
import { setActiveMethodTool } from "./registry.js";

const STATUS_COLOR: Record<Status, string> = {
  documented: "teal", attributed: "violet", calculation: "blue",
  assumption: "orange",
};

/** Two selling prices of the bundled powder, EUR/kg, between which the
 *  engine's NPV is read (Example 6): set by the chapter, not by the case. */
const EX_LO = 15;
const EX_HI = 25;
const ENGINE_NOTE = "src/postProcessing/EconomicsPass.cpp: `appraise` builds the "
  + "cash flow of each year from the revenue, the cost of manufacture, the "
  + "royalty and the working capital, and the `breakEven { price (...); }` "
  + "block publishes, per stream, the price at which the NPV is zero by "
  + "bisection on a copy of the appraisal.";

const fx = (v: number, d = 1): string =>
  Number.isFinite(v) ? v.toFixed(d).replace("-", "−") : "—";

/** The status of a number, in ink and in words. */
function StatusBadge({ status }: { status: Status }): JSX.Element {
  return (
    <Badge size="xs" variant="light" color={STATUS_COLOR[status]}
      data-status={status} miw="max-content"
      styles={{ label: { whiteSpace: "nowrap", overflowWrap: "normal" } }}>
      {STATUS_WORD[status]}
    </Badge>
  );
}

function PanTable({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder withColumnBorders fz="xs" mt={6}>
        {children}
      </Table>
    </Box>
  );
}

/** A worked example: headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: {
  n: number; title: string; children: React.ReactNode;
}): JSX.Element {
  return (
    <Box p="xs" data-example={n}
      style={{ border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 }}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

/** The one short note per section: what the engine does and the file it is in. */
function InEngine({ id, children }: { id: string; children: React.ReactNode }): JSX.Element {
  return (
    <Text size="xs" c="dimmed" data-engine={id}>In the engine: {children}</Text>
  );
}

/** A quotation in its document's language, with the translation beside it. */
function QuoteView({ q }: { q: Quote }): JSX.Element {
  return (
    <Box mb={4}>
      <Text size="sm" fs="italic">“{q.original}”</Text>
      {q.english && (
        <Text size="xs" c="dimmed">English: {q.english}</Text>
      )}
      <Text size="xs" c="dimmed">— {q.source}</Text>
    </Box>
  );
}

const GRID = {
  display: "grid", gap: 12,
  gridTemplateColumns: "repeat(auto-fit, minmax(min(220px, 100%), 1fr))",
} as const;

/** How the statements are marked: the four kinds. */
function StatusLegend(): JSX.Element {
  const all: Status[] = ["documented", "attributed", "calculation", "assumption"];
  return (
    <Paper withBorder p="xs" radius="sm" data-testid="status-legend">
      <Text size="sm" fw={600}>Status of a statement</Text>
      <Text size="xs" mt={2}>
        Every number and statement is one of four kinds, marked with its word:
      </Text>
      <Box component="ul" style={{ margin: "4px 0 0 0", paddingLeft: 20 }}>
        {all.map((s) => (
          <Text component="li" size="xs" key={s} mb={2}>
            <StatusBadge status={s} /> {STATUS_MEANING[s]}.
          </Text>
        ))}
      </Box>
      <Text size="xs" mt={4}>
        Every documented fact carries its date, because information that came
        during construction or afterwards came after the decision:{" "}
        {(Object.keys(PERIOD_WORD) as Period[]).map((p) => PERIOD_WORD[p]).join("; ")}.
      </Text>
      <Text size="xs" mt={4}>
        Interpretations are written as readings (&ldquo;one possible
        reading&rdquo;), never as facts, and a link between a risk, a
        decision and an outcome is stated only where a document states it.
      </Text>
    </Paper>
  );
}

// ---- the appraisal --------------------------------------------------------

function InputGrid({ a, set }: {
  a: Appraisal; set: (k: keyof Appraisal, v: number) => void;
}): JSX.Element {
  return (
    <Box style={GRID}>
      {APPRAISAL_INPUTS.map((inp) => (
        <Box key={inp.key} style={{ minWidth: 0 }}>
          <KnobNumber label={`${inp.label} [${inp.unit}]`} value={a[inp.key]}
            min={inp.min} max={inp.max} step={inp.step}
            decimals={inp.step < 1 ? 3 : 0}
            onChange={(v) => set(inp.key, v)} />
          <Group gap={4} mt={2} wrap="wrap">
            <StatusBadge status={inp.status} />
          </Group>
          <Text size="xs" c="dimmed" style={{ lineHeight: 1.25 }}>{inp.basis}</Text>
        </Box>
      ))}
    </Box>
  );
}

function NpvSpreadChart({ a }: { a: Appraisal }): JSX.Element {
  const hueA = ink("info");
  const hueB = ink("warning");
  const asSet = npvCurve(a, 0, 300);
  const stopsYear = a.captiveStopsAfter === 0 || a.captiveStopsAfter > 2;
  const down = npvCurve({ ...a, captiveStopsAfter: 2 }, 0, 300);
  const sStar = breakEvenSpread(a);
  const marks = [
    { s: 87, label: "Asia 2014: 87 (later)" },
    { s: 163, label: "Asia 5-yr avg to 2014: 163 (later)" },
    { s: 231, label: "West index 2014: 231 (later)" },
  ];
  const shapes: Record<string, unknown>[] = [
    { type: "line", xref: "paper", x0: 0, x1: 1, yref: "y", y0: 0, y1: 0,
      line: { color: PLOT_COLORS.axis, width: 1.5 } },
    ...marks.map((m) => ({
      type: "line", xref: "x", x0: m.s, x1: m.s, yref: "paper", y0: 0, y1: 1,
      line: { color: PLOT_COLORS.axis, width: 1, dash: "dot" } })),
  ];
  const annotations: Record<string, unknown>[] = marks.map((m, i) => ({
    xref: "x", x: m.s, yref: "paper", y: 1 - 0.07 * i, yanchor: "top",
    xanchor: m.s > 200 ? "right" : "left", text: m.label, showarrow: false,
    font: { size: 10 },
  }));
  const traces: Record<string, unknown>[] = [{
    type: "scatter", mode: "lines", name: "NPV, inputs as set",
    x: asSet.s, y: asSet.npv, line: { color: hueA, width: 2 },
    hovertemplate: "spread %{x:.0f} US$/t<br>NPV %{y:.0f} M EUR<extra>as set</extra>",
  }];
  if (stopsYear) {
    traces.push({
      type: "scatter", mode: "lines",
      name: "NPV, captive customer stops after year 2",
      x: down.s, y: down.npv, line: { color: hueB, width: 2, dash: "dash" },
      hovertemplate: "spread %{x:.0f} US$/t<br>NPV %{y:.0f} M EUR"
        + "<extra>customer stops after year 2</extra>",
    });
  }
  if (Number.isFinite(sStar) && sStar >= 0 && sStar <= 300) {
    traces.push({
      type: "scatter", mode: "markers", name: `break-even s* = ${fx(sStar, 1)} US$/t`,
      x: [sStar], y: [0],
      marker: { color: hueA, size: 11, symbol: "diamond",
        line: { color: PLOT_COLORS.background, width: 2 } },
      hovertemplate: "break-even %{x:.0f} US$/t<extra></extra>",
    });
  }
  return (
    <Box style={{ width: "100%", height: 400 }}>
      <Plot data={traces}
        layout={{
          ...darkLayout,
          title: { text: "NPV against a constant spread: illustrative teaching scenario",
            font: { ...darkLayout.font, size: 13 } },
          xaxis: { ...darkLayout.xaxis, range: [0, 300],
            title: { text: "industry spread s  [US$/t]" } },
          yaxis: { ...darkLayout.yaxis, title: { text: "NPV  [M EUR]" } },
          shapes, annotations,
          legend: { ...darkLayout.legend, orientation: "h", x: 0, y: -0.22 },
          margin: { ...darkLayout.margin, b: 96 },
          hovermode: "x unified",
        }}
        config={PLOT_CONFIG}
        useResizeHandler style={{ width: "100%", height: "100%" }} />
    </Box>
  );
}

// ---- the risk cards --------------------------------------------------------

function RecordedView({ label, rec }: { label: string; rec: Recorded | null }): JSX.Element {
  return (
    <Box mt={6}>
      <Text size="xs" fw={700} tt="uppercase" c="dimmed">{label}</Text>
      {rec === null ? (
        <Text size="xs">None recorded in the passages read.</Text>
      ) : (
        <>
          {rec.when !== "—" && <Text size="xs" c="dimmed">{rec.when}</Text>}
          {rec.quotes.map((q) => <QuoteView key={q.original} q={q} />)}
          {rec.note && <Text size="xs">{rec.note}</Text>}
        </>
      )}
    </Box>
  );
}

function RiskCardView({ c }: { c: RiskCard }): JSX.Element {
  return (
    <Paper withBorder p="xs" radius="sm" data-risk={c.n}>
      <Text size="sm" fw={700}>{c.n}. {c.title}</Text>
      <RecordedView label="Risk identified" rec={c.identified} />
      <RecordedView label="Condition recommended" rec={c.condition} />
      <RecordedView label="What the documents record about the decision" rec={c.decision} />
      <Box mt={6}>
        <Text size="xs" fw={700} tt="uppercase" c="dimmed">Later (later information)</Text>
        <Text size="xs">{c.later}</Text>
      </Box>
      <Box mt={6}>
        <Text size="xs" fw={700} tt="uppercase" c="dimmed">
          The corresponding appraisal concept
        </Text>
        <Text size="sm">{c.concept}</Text>
      </Box>
    </Paper>
  );
}

// ---- the chapter -----------------------------------------------------------

export function SinesPtaTool(): JSX.Element {
  const [a, setA] = useState<Appraisal>(DEFAULT_APPRAISAL);
  const set = (k: keyof Appraisal, v: number) => setA((p) => ({ ...p, [k]: v }));
  const r = useMemo(() => appraise(a), [a]);
  const sStar = useMemo(() => breakEvenSpread(a), [a]);
  const slope = useMemo(() => npvSlopeInSpread(a), [a]);
  const npv0 = useMemo(() => appraise({ ...a, spread: 0 }).npv, [a]);
  const fig = useMemo(() => tornadoFigure(a), [a]);
  const cases = useMemo(() => downsideCases(a), [a]);
  const compare = useMemo(() => publishedComparison(a), [a]);
  const offtake = offtakeRows();
  const periods = Object.keys(PERIOD_WORD) as Period[];

  // ---- the engine's runs, Example 6 (a stand-in case) -------------------------
  const pre = { ...ECON_DEFAULTS, taxRate: 0 };
  const runLo = useMethodRun(ECON_WITNESS, econOverrides(pre, EX_LO), `tax0|${EX_LO}`, "choupoSolve");
  const runHi = useMethodRun(ECON_WITNESS, econOverrides(pre, EX_HI), `tax0|${EX_HI}`, "choupoSolve");
  const ecoLo = runLo.result?.economics ?? null;
  const ecoHi = runHi.result?.economics ?? null;
  const eng = ecoLo !== null && ecoHi !== null
    ? lineThrough(EX_LO, ecoLo.NPV / 1e6, EX_HI, ecoHi.NPV / 1e6) : null;
  const pEngine = ecoLo?.breakEvenPrices?.find((b) => b.stream === "powder")?.breakEven ?? null;
  const pLine = eng !== null && Number.isFinite(eng.root) ? eng.root : null;
  const runZero = useMethodRun(pLine !== null ? ECON_WITNESS : null,
    econOverrides(pre, pLine ?? EX_LO), `tax0|${pLine}`, "choupoSolve");
  const ecoZero = runZero.result?.economics ?? null;
  const runMark: EngineRun = {
    mode: "live", case: ECON_WITNESS, busy: runLo.busy || runHi.busy || runZero.busy,
  };
  const engineErr = [runLo, runHi, runZero].find((q) => q.err !== null)?.err ?? null;
  const engineWaiting = [runLo, runHi].some((q) => q.busy || q.result === null)
    || (pLine !== null && (runZero.busy || runZero.result === null));

  const ref = r.years[Math.min(1, r.years.length - 1)]!;
  const spreadMargin = a.spread - a.conversionCost;
  const usesOfFunds = 425 + 12 + 97;
  const below = compare.filter((c) => c.gap > 0).length;

  // ---- the figure and its controls --------------------------------------------
  const figure = (
    <Box data-testid="sines-appraisal">
      <OriginMark of={["page", "assumption"]}
        note="this chapter's calculation on inputs that are assumptions, except the capacity and the capital; no engine run (the word under each input states its own origin)" />
      <Paper withBorder p="xs" radius="sm" mt={6} data-testid="sines-results"
        style={{ borderLeft: "4px solid var(--mantine-color-orange-6)" }}>
        <Text size="sm" fw={600} data-testid="scenario-notice">{SCENARIO_NOTICE}</Text>
        <Group gap="xs" mt={6} wrap="wrap">
          <Badge size="lg" variant="light" color={r.npv >= 0 ? "teal" : "red"}>
            NPV = {fx(r.npv, 1)} M EUR
          </Badge>
          <Badge size="lg" variant="light" color="blue">
            break-even spread s* = {fx(sStar, 1)} US$/t
          </Badge>
          <Badge size="lg" variant="light" color="gray">
            merchant share (year 2) = {fx(r.merchantShare, 3)}
          </Badge>
          <Badge size="lg" variant="light" color="gray">
            PV of capital = {fx(r.pvCapex, 1)} M EUR
          </Badge>
        </Group>
        <Group gap={6} mt={6} wrap="wrap">
          <StatusBadge status="calculation" />
          <Text size="xs">
            on the inputs below, of which two are documented and the rest are
            assumptions.  Pre-tax and unfinanced: the result says nothing on
            whether the project could service its debt.
          </Text>
        </Group>
      </Paper>
      <Box mt={8}><NpvSpreadChart a={a} /></Box>
      <Text size="xs" c="dimmed">
        Dotted verticals: three of IVL&apos;s published spreads, all of them later
        information (published 2015 on) and none of them the Sines plant&apos;s
        own; the West figure is a 50:50 North America : Europe index.  Solid
        line: the NPV with every input as set; dashed: the same with the
        captive customer stopping after operating year 2 (drawn while the
        set value is a later year or none).  Diamond: the constant
        break-even spread.
      </Text>
      <Text size="sm" mt={10} fw={600}>Inputs of the appraisal</Text>
      <Text size="xs" mt={2}>
        The word under each input says whether its default is documented or
        an assumption; the line under it says where it comes from, and when.
      </Text>
      <Box mt={8}><InputGrid a={a} set={set} /></Box>
    </Box>
  );

  // ---- Example 1: the cash flow of an operating year --------------------------
  const ex1 = (
    <Example n={1} title="Cash flow of operating year 2 from the spread">
      <OriginMark of={["page", "assumption"]}
        arithmetic={<TexText text={String.raw`\(\mathrm{CF} = 10^{-3}\,[P\,(s - c_v) - V_\mathrm{m}\,d]/X - F\) on the inputs as set`} />}
        note="the appraisal's inputs as set; the capacity is documented, the rest are assumptions" />
      <PanTable>
        <Table.Thead><Table.Tr>
          <Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>unit</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          <Table.Tr><Table.Td><TexText text={String.raw`spread \(s\)`} /></Table.Td><Table.Td>{fx(a.spread, 0)}</Table.Td><Table.Td>US$/t</Table.Td></Table.Tr>
          <Table.Tr><Table.Td><TexText text={String.raw`margin per tonne, \(s - c_v\)`} /></Table.Td><Table.Td>{fx(spreadMargin, 0)}</Table.Td><Table.Td>US$/t</Table.Td></Table.Tr>
          <Table.Tr><Table.Td><TexText text={String.raw`production \(P\)`} /></Table.Td><Table.Td>{fx(ref.production, 0)}</Table.Td><Table.Td>kt/yr</Table.Td></Table.Tr>
          <Table.Tr><Table.Td><TexText text={String.raw`merchant volume \(V_\mathrm{m}\)`} /></Table.Td><Table.Td>{fx(ref.merchantVolume, 0)}</Table.Td><Table.Td>kt/yr</Table.Td></Table.Tr>
          <Table.Tr><Table.Td><TexText text={String.raw`margin on all tonnes, \(P\,(s - c_v)\)`} /></Table.Td><Table.Td>{fx(1e-3 * ref.production * spreadMargin, 1)}</Table.Td><Table.Td>M US$/yr</Table.Td></Table.Tr>
          <Table.Tr><Table.Td><TexText text={String.raw`discount on merchant tonnes, \(V_\mathrm{m}\,d\)`} /></Table.Td><Table.Td>{fx(1e-3 * ref.merchantVolume * a.merchantDiscount, 1)}</Table.Td><Table.Td>M US$/yr</Table.Td></Table.Tr>
          <Table.Tr><Table.Td><TexText text={String.raw`after the exchange rate \(X\), in EUR`} /></Table.Td><Table.Td>{fx(ref.cashFlow + a.fixedCost, 1)}</Table.Td><Table.Td>M EUR/yr</Table.Td></Table.Tr>
          <Table.Tr><Table.Td><TexText text={String.raw`fixed costs \(F\)`} /></Table.Td><Table.Td>{fx(a.fixedCost, 1)}</Table.Td><Table.Td>M EUR/yr</Table.Td></Table.Tr>
          <Table.Tr><Table.Td><b><TexText text={String.raw`cash flow \(\mathrm{CF}\)`} /></b></Table.Td><Table.Td><b>{fx(ref.cashFlow, 1)}</b></Table.Td><Table.Td>M EUR/yr</Table.Td></Table.Tr>
        </Table.Tbody>
      </PanTable>
      <InEngine id="spread">
        the engine&apos;s cash flow starts from a revenue (the product price times the
        mass balance) and the cost of manufacture; the spread of this section is
        this chapter&apos;s arithmetic.
      </InEngine>
    </Example>
  );

  // ---- Example 2: the present value of the capital -----------------------------
  const capTerms = pvCapitalTerms(a);
  const ex2 = (
    <Example n={2} title="Present value of the capital">
      <OriginMark of={["page", "reference", "assumption"]}
        arithmetic={<TexText text={String.raw`\(\mathrm{PV} = \sum_j (C/N_\mathrm{c})\,(1+i)^{-j}\)`} />}
        note="the capital is the November 2008 investment (CPI-2019 p. 309); the construction period and the rate are assumptions" />
      <PanTable>
        <Table.Thead><Table.Tr>
          <Table.Th><TexText text={String.raw`construction year \(j\)`} /></Table.Th><Table.Th><TexText text={String.raw`payment \(C/N_\mathrm{c}\) [M EUR]`} /></Table.Th>
          <Table.Th>discount factor</Table.Th><Table.Th>present value [M EUR]</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {capTerms.map((t) => (
            <Table.Tr key={t.j}>
              <Table.Td>{t.j}</Table.Td><Table.Td>{fx(t.payment, 1)}</Table.Td>
              <Table.Td>{fx(t.factor, 4)}</Table.Td><Table.Td>{fx(t.pv, 1)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="sm">
        Present value of the capital: {fx(r.pvCapex, 1)} M EUR against {fx(a.capex, 0)} M
        EUR undiscounted.  The uses of funds of the same proposal, the
        investment with opex and financing costs, were 425 + 12 + 97 = {usesOfFunds} M
        EUR; an unfinanced appraisal takes the investment alone.
      </Text>
    </Example>
  );

  // ---- Example 3: merchant shares ------------------------------------------------
  const ex3 = (
    <Example n={3} title="Merchant share at capacity and in year 2">
      <OriginMark of={["page", "reference", "assumption"]}
        arithmetic={<TexText text={String.raw`\(\varphi_\mathrm{m} = 1 - \min(Q_\mathrm{c},\, P)/P\)`} />}
        note="the capacity, the contract's maximum and the customer's need are documented (LSB-2012, LSB-2014); the volume taken and the utilisation are assumptions" />
      <PanTable>
        <Table.Thead><Table.Tr>
          <Table.Th>case</Table.Th><Table.Th><TexText text={String.raw`\(P\) [kt/yr]`} /></Table.Th>
          <Table.Th><TexText text={String.raw`\(Q_\mathrm{c}\) [kt/yr]`} /></Table.Th><Table.Th>merchant share</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          <Table.Tr><Table.Td>nominal capacity, the contract&apos;s maximum</Table.Td>
            <Table.Td>{OFFTAKE.capacity}</Table.Td><Table.Td>{OFFTAKE.contract}</Table.Td>
            <Table.Td>{fx(merchantShareAt(OFFTAKE.capacity, OFFTAKE.contract), 3)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>nominal capacity, the whole need of the PET plants</Table.Td>
            <Table.Td>{OFFTAKE.capacity}</Table.Td><Table.Td>{OFFTAKE.need}</Table.Td>
            <Table.Td>{fx(merchantShareAt(OFFTAKE.capacity, OFFTAKE.need), 3)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>operating year 2 of the appraisal, volume as set</Table.Td>
            <Table.Td>{fx(ref.production, 0)}</Table.Td><Table.Td>{fx(a.captive, 0)}</Table.Td>
            <Table.Td>{fx(merchantShareAt(ref.production, a.captive), 3)}</Table.Td></Table.Tr>
        </Table.Tbody>
      </PanTable>
      <Text size="sm">
        The need of the PET plants follows from the ratio of PTA to PET:
        {" "}{OFFTAKE.ptaPerPet} × {OFFTAKE.petCapacity} = {fx(OFFTAKE.ptaPerPet * OFFTAKE.petCapacity, 0)} kt/yr,
        against the {OFFTAKE.need} kt/yr the registration document states.
      </Text>
    </Example>
  );

  // ---- Example 4: the year table and the present value --------------------------
  const ex4 = (
    <Example n={4} title="Cash flows, discount factors and the NPV">
      <OriginMark of={["page", "assumption"]}
        arithmetic="NPV = PV(operating cash flows) − PV(capital)"
        note="the appraisal's inputs as set" />
      <Box style={{ maxHeight: 300, overflowY: "auto" }}>
        <PanTable>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>year k</Table.Th><Table.Th>t [yr]</Table.Th>
              <Table.Th>production [kt]</Table.Th><Table.Th>captive [kt]</Table.Th>
              <Table.Th>merchant [kt]</Table.Th><Table.Th>CF [M EUR]</Table.Th>
              <Table.Th>discount factor</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {r.years.map((y) => (
              <Table.Tr key={y.k}>
                <Table.Td>{y.k}</Table.Td><Table.Td>{y.t}</Table.Td>
                <Table.Td>{fx(y.production, 0)}</Table.Td>
                <Table.Td>{fx(y.captiveVolume, 0)}</Table.Td>
                <Table.Td>{fx(y.merchantVolume, 0)}</Table.Td>
                <Table.Td>{fx(y.cashFlow, 1)}</Table.Td>
                <Table.Td>{fx(y.discountFactor, 3)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </PanTable>
      </Box>
      <Text size="sm">
        Present value of the operating cash flows {fx(r.pvOperating, 1)} M EUR, of the
        capital {fx(r.pvCapex, 1)} M EUR: NPV = {fx(r.npv, 1)} M EUR.  For one construction year,
        no delay and a constant cash flow the annuity relation gives the
        same sum; the annuity factor of the operating life at the rate set is{" "}
        {fx(annuityFactor(a.discountRate, a.life), 3)}.
      </Text>
      <PanelNote>
        No public document gives the business plan&apos;s conversion cost, fixed
        costs, assumed spread, discount rate or cash flows.  Taxes and
        depreciation, financing and debt service, working capital,
        receivables and any cost of a delay are outside the appraisal.
      </PanelNote>
      <InEngine id="npv">
        the engine discounts a cash flow with tax, depreciation, working
        capital and a construction schedule (src/postProcessing/EconomicsPass.cpp,
        `appraise`); the operating cost, cash flow and break-even chapter
        runs it.
      </InEngine>
    </Example>
  );

  // ---- Example 5: the break-even from the line -------------------------------------
  const ex5 = (
    <Example n={5} title="Break-even spread from the line NPV(s)">
      <OriginMark of={["page", "assumption"]}
        arithmetic={<TexText text={String.raw`\(s^{*} = -\mathrm{NPV}(0)/b\), with \(b\) the discounted sum of \(10^{-3}\,P_k/X\)`} />}
        note="the appraisal's inputs as set" />
      <Text size="sm" data-testid="break-even-line">
        NPV at <TexText text={String.raw`\(s = 0\)`} />: {fx(npv0, 1)} M EUR.  Slope <TexText text={String.raw`\(b\)`} /> = {fx(slope, 4)} M EUR per US$/t.
        Break-even spread <TexText text={String.raw`\(s^{*}\)`} /> = {fx(-npv0 / slope, 1)} US$/t.  The NPV recomputed
        at <TexText text={String.raw`\(s^{*}\)`} /> is {fx(Math.abs(appraise({ ...a, spread: sStar }).npv), 6)} M EUR.
      </Text>
    </Example>
  );

  // ---- Example 6: the engine, as a stand-in -------------------------------------------
  const ex6 = (
    <Example n={6} title="NPV against the selling price in the engine's cash flow">
      <OriginMark of={["engine", "page"]} run={runMark}
        arithmetic="the line through the engine's two NPVs, and its zero, are this chapter's arithmetic on the engine's numbers"
        note="a stand-in: the bundled spray-drying case economics04 with its tax rate set to zero and the powder price set to two values; the plant is not the Sines plant, and its price is not a spread" />
      <Text size="sm">
        The engine&apos;s NPV is read at two selling prices of the powder,
        {" "}{EX_LO} and {EX_HI} EUR/kg, with the tax rate set to zero so that the
        cash flow is pre-tax like the appraisal of this chapter.  The costs
        of the case are independent of the powder price, except the royalty,
        a fixed fraction of the sales, so the NPV is a straight line in the
        price, and the zero of that line is set beside the break-even price
        the engine publishes.
      </Text>
      {engineErr !== null && (
        <Alert color="red" variant="light" title="The engine reported an error: its message, verbatim">
          <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{engineErr}</Text>
        </Alert>
      )}
      {engineErr === null && engineWaiting && (
        <Group gap="sm" wrap="nowrap" align="center">
          <Loader size="xs" />
          <Text size="xs" c="dimmed">The engine is solving the case at the two prices.</Text>
        </Group>
      )}
      {ecoLo !== null && ecoHi !== null && eng !== null && (
        <PanTable>
          <Table.Thead><Table.Tr>
            <Table.Th>quantity</Table.Th><Table.Th ta="right">engine</Table.Th>
            <Table.Th ta="right">line through the two NPVs</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr><Table.Td>NPV at {EX_LO} EUR/kg [M EUR]</Table.Td>
              <Table.Td ta="right">{fx(ecoLo.NPV / 1e6, 3)}</Table.Td><Table.Td ta="right">—</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>NPV at {EX_HI} EUR/kg [M EUR]</Table.Td>
              <Table.Td ta="right">{fx(ecoHi.NPV / 1e6, 3)}</Table.Td><Table.Td ta="right">—</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>slope [M EUR per EUR/kg]</Table.Td>
              <Table.Td ta="right">—</Table.Td><Table.Td ta="right">{fx(eng.slope, 3)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>price at which the NPV is zero [EUR/kg]</Table.Td>
              <Table.Td ta="right">{pEngine === null ? "—" : fx(pEngine, 4)}</Table.Td>
              <Table.Td ta="right">{fx(eng.root, 4)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>NPV of the engine at the zero of the line [M EUR]</Table.Td>
              <Table.Td ta="right">{ecoZero === null ? "—" : fx(ecoZero.NPV / 1e6, 5)}</Table.Td>
              <Table.Td ta="right">0</Table.Td></Table.Tr>
          </Table.Tbody>
        </PanTable>
      )}
      <Text size="xs" c="dimmed">
        The engine finds its break-even price by bisection on its own
        appraisal, to a tolerance; the line needs no iteration.  The
        same structure holds for the spread in the appraisal of this
        chapter, where the slope is the discounted tonnes sold per unit of
        spread.
      </Text>
      <InEngine id="break-even-price">{ENGINE_NOTE}</InEngine>
    </Example>
  );

  // ---- the tornado and Example 7 ------------------------------------------------------
  const tornado = (
    <Box>
      <Title order={6}>One input at a time: the tornado</Title>
      <OriginMark of={["page", "assumption"]}
        arithmetic="the appraisal evaluated at the two ends of each input, the others as set"
        note="the ends of the spread are retrospective published figures; the other ends are assumptions" />
      <TornadoPlot fig={fig} colors={{ low: ink("info"), high: ink("warning") }} />
      <PanelNote>{fig.caveat}</PanelNote>
    </Box>
  );

  const ex7 = (
    <Example n={7} title="Downside cases of the appraisal">
      <OriginMark of={["page", "assumption"]}
        arithmetic="the appraisal evaluated with one input moved, the others as set"
        note="the downside cases are assumptions (the customer, the delay, the whole output merchant) and one retrospective published spread" />
      <PanTable>
        <Table.Thead><Table.Tr>
          <Table.Th>case</Table.Th><Table.Th>moved</Table.Th>
          <Table.Th ta="right">NPV [M EUR]</Table.Th>
          <Table.Th ta="right">break-even s* [US$/t]</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {cases.map((c) => (
            <Table.Tr key={c.label}>
              <Table.Td>{c.label}</Table.Td><Table.Td>{c.moved}</Table.Td>
              <Table.Td ta="right">{fx(c.npv, 1)}</Table.Td>
              <Table.Td ta="right">{fx(c.breakEven, 1)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="xs" c="dimmed">
        A start-up delay moves the operating years later and adds no cost,
        and a customer that stops buying costs the merchant discount on its
        tonnes: these two rows are the model&apos;s, and the costs of a real
        delay or of a lost volume are not in them.
      </Text>
    </Example>
  );

  // ---- Example 8: the break-even beside the published spreads ----------------------------
  const ex8 = (
    <Example n={8} title="Break-even spread beside the published spreads">
      <OriginMark of={["page", "reference", "assumption"]}
        arithmetic="the gap is s* − s; the NPV is the appraisal at that constant spread"
        note="the spreads are IVL's published figures, later information and not the Sines plant's own; the break-even is the appraisal's, from assumed inputs" />
      <PanTable>
        <Table.Thead><Table.Tr>
          <Table.Th>published spread</Table.Th><Table.Th ta="right">s [US$/t]</Table.Th>
          <Table.Th ta="right">s* − s [US$/t]</Table.Th>
          <Table.Th ta="right">NPV at constant s [M EUR]</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {compare.map((c) => (
            <Table.Tr key={c.label}>
              <Table.Td>{c.label}</Table.Td><Table.Td ta="right">{c.spread}</Table.Td>
              <Table.Td ta="right">{fx(c.gap, 1)}</Table.Td>
              <Table.Td ta="right">{fx(c.npv, 1)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="sm" data-testid="published-count">
        With the inputs as set, the break-even spread is {fx(sStar, 1)} US$/t and
        {" "}{below} of the {compare.length} published figures lie below it.  The
        figures are other regions&apos; and later than the decision, the
        break-even rests on assumed conversion and fixed costs, and a constant
        spread is compared with a series that varies: the table orders
        magnitudes and states no judgement on the project.
      </Text>
    </Example>
  );

  // ---- the tables ---------------------------------------------------------------------------
  const capexTable = (
    <Box>
      <OriginMark of="reference" note="each value is the cited document's, with its status word" />
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>when</Table.Th><Table.Th>perimeter, as the document stated it</Table.Th>
            <Table.Th>EUR M</Table.Th><Table.Th>status</Table.Th>
            <Table.Th>source</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {CAPEX_HISTORY.map((c) => (
            <Table.Tr key={`${c.when}-${c.value}`}>
              <Table.Td style={{ whiteSpace: "nowrap" }}>{c.when}</Table.Td>
              <Table.Td>{c.perimeter}</Table.Td>
              <Table.Td>{c.value}</Table.Td>
              <Table.Td><StatusBadge status={c.status} /></Table.Td>
              <Table.Td>{c.source}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="xs" c="dimmed">
        The values have different perimeters and are compared only with their
        own definitions; the chapter draws no ratio between them.
      </Text>
    </Box>
  );

  const offtakeTable = (
    <Box>
      <OriginMark of="reference" note="each value is the cited document's, with its status word" />
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>quantity</Table.Th><Table.Th>kt/yr</Table.Th>
            <Table.Th>status</Table.Th><Table.Th>source</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {offtake.map((o) => (
            <Table.Tr key={o.quantity}>
              <Table.Td>{o.quantity}</Table.Td>
              <Table.Td style={{ whiteSpace: "nowrap" }}>{o.value}</Table.Td>
              <Table.Td><StatusBadge status={o.status} /></Table.Td>
              <Table.Td>{o.source}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
    </Box>
  );

  const spreadsTable = (
    <Box>
      <OriginMark of="reference" note="the published spreads, with their status words" />
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>year</Table.Th><Table.Th>Asia PTA [US$/t]</Table.Th>
            <Table.Th>West PTA index, 50:50 North America : Europe [US$/t]</Table.Th>
            <Table.Th>published in</Table.Th>
            <Table.Th>status</Table.Th><Table.Th>source</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {PUBLISHED_SPREADS.map((q) => (
            <Table.Tr key={q.year}>
              <Table.Td>{q.year}</Table.Td><Table.Td>{q.asia}</Table.Td>
              <Table.Td>{q.west ?? "—"}</Table.Td>
              <Table.Td>IVL {q.published}</Table.Td>
              <Table.Td><StatusBadge status={q.status} /></Table.Td>
              <Table.Td>{q.source}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="xs" c="dimmed">
        IVL&apos;s &ldquo;industry spread&rdquo;: selling price less raw-material
        consumption.  Later information, all of it: none of these figures
        was available at the 2007-2008 decision, and none is the Sines
        plant&apos;s realised spread.  They serve retrospective scenarios only.
      </Text>
      <Box mt={6}>
        {SINES_MARKET_QUOTES.map((q) => <QuoteView key={q.original} q={q} />)}
      </Box>
    </Box>
  );

  const risks = (
    <Box>
      <OriginMark of="reference" note="each risk quotes the documents it names" />
      <Box style={{ display: "grid", gap: 10,
        gridTemplateColumns: "repeat(auto-fit, minmax(min(420px, 100%), 1fr))" }}>
        {SINES_RISKS.map((c) => <RiskCardView key={c.n} c={c} />)}
      </Box>
    </Box>
  );

  const timeline = (
    <Box>
      <OriginMark of="reference" note="what the cited documents record, with their status words" />
      {periods.map((p) => {
        const rows = TIMELINE.filter((t) => t.period === p);
        if (rows.length === 0) return null;
        return (
          <Box key={p}>
            <Text size="sm" fw={600}>{PERIOD_WORD[p]}</Text>
            <PanTable>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>when</Table.Th><Table.Th>what the documents record</Table.Th>
                  <Table.Th>status</Table.Th><Table.Th>source</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {rows.map((t) => (
                  <Table.Tr key={t.when + t.event}>
                    <Table.Td style={{ whiteSpace: "nowrap" }}>{t.when}</Table.Td>
                    <Table.Td>{t.event}</Table.Td>
                    <Table.Td><StatusBadge status={t.status} /></Table.Td>
                    <Table.Td>{t.source}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </PanTable>
          </Box>
        );
      })}
    </Box>
  );

  const lossTable = (
    <Box>
      <OriginMark of={["reference", "page"]} note="each row's status word says whether its value is the document's or this chapter's calculation" />
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>metric</Table.Th><Table.Th>what kind of number</Table.Th>
            <Table.Th>what it measures</Table.Th>
            <Table.Th>value</Table.Th><Table.Th>status</Table.Th>
            <Table.Th>source</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {LOSS_METRICS.map((m) => (
            <Table.Tr key={m.metric}>
              <Table.Td><b>{m.metric}</b></Table.Td><Table.Td>{m.kind}</Table.Td>
              <Table.Td>{m.definition}</Table.Td>
              <Table.Td style={{ whiteSpace: "nowrap" }}>{m.value}</Table.Td>
              <Table.Td><StatusBadge status={m.status} /></Table.Td>
              <Table.Td>{m.source}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="xs" c="red" fw={600}>
        These figures overlap and are not added.
      </Text>
    </Box>
  );

  const titleOf = (n: number) => SINES_STEPS.find((s) => s.n === n)!.title;
  //  The titles of the sections, by block id: the blocks below and the links of
  //  the conclusion read the same record.
  const blockTitle: Record<string, string> = {
    case: titleOf(13), spread: titleOf(1), capital: titleOf(2), offtake: titleOf(3),
    npv: titleOf(4), "break-even": titleOf(5), sensitivity: titleOf(6),
    market: titleOf(7), risks: titleOf(8), chronology: titleOf(9),
    "loss-figures": titleOf(10), conclusion: titleOf(11), documents: titleOf(12),
  };

  //  The conclusion: each question as an action, what the documents of the case
  //  record about it, and a link to the section whose method answers it.
  const sectionLink = (id: string): JSX.Element => (
    <Anchor key={id} href={`#${blockDomId(id)}`} size="xs" data-question-section={id}
      style={{ display: "inline-block" }}
      onClick={(e) => {
        e.preventDefault();
        try { document.getElementById(blockDomId(id))?.scrollIntoView({ behavior: "smooth" }); }
        catch { /* no DOM: the link still works as a fragment */ }
      }}>{blockTitle[id]}</Anchor>
  );
  const questions = (
    <Stack gap={8} data-testid="sines-questions">
      {SINES_QUESTIONS.map((q, i) => (
        <Paper withBorder p="xs" radius="sm" key={q.id} data-question={q.id}>
          <Text size="sm" fw={700}>{i + 1}. {q.question}</Text>
          <Text size="sm" mt={4}>{q.action}</Text>
          <Text size="xs" fw={700} tt="uppercase" c="dimmed" mt={6}>In the documents of this case</Text>
          <Text size="xs">{q.inThisCase}</Text>
          <Text size="xs" mt={6}>
            <Text span fw={700} tt="uppercase" c="dimmed" size="xs">Answered in</Text>{" "}
            {q.sections.map((id, k) => (
              <span key={id}>{k > 0 && " · "}{sectionLink(id)}</span>
            ))}
          </Text>
        </Paper>
      ))}
    </Stack>
  );

  const sources = (
    <Box>
      <PanTable>
        <Table.Tbody>
          {SOURCES.map((s) => (
            <Table.Tr key={s.short}>
              <Table.Td style={{ whiteSpace: "nowrap", verticalAlign: "top" }}>
                <b>{s.short}</b>
              </Table.Td>
              <Table.Td>
                <Text size="xs">{s.cite}</Text>
                <Text size="xs" c="dimmed">{s.nature}.</Text>
                {s.short.startsWith("IVL-AR") ? (
                  <Text size="xs">
                    {Object.entries(IVL_REPORT_URLS).map(([k, u], i) => (
                      <span key={k}>{i > 0 && " · "}
                        <Anchor href={u} target="_blank" rel="noopener noreferrer"
                          size="xs">{k}</Anchor>
                      </span>
                    ))}
                  </Text>
                ) : (
                  <Anchor href={s.url} target="_blank" rel="noopener noreferrer"
                    size="xs" style={{ overflowWrap: "anywhere" }}>
                    open the document
                  </Anchor>
                )}
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="xs" c="dimmed" mt={4}>
        Pages are printed pages, except where &ldquo;PDF p.&rdquo; is written.
        Quotations from Portuguese and Spanish documents are given in the
        original with an English translation; the translations are this
        chapter&apos;s.
      </Text>
      <Text size="sm" mt={6}>
        Related chapters:{" "}
        <Anchor component="button" type="button"
          onClick={() => setActiveMethodTool("front-end-loading")}>
          Front-End Loading
        </Anchor>{" "}(the stage gates of the risk cards) and{" "}
        <Anchor component="button" type="button"
          onClick={() => setActiveMethodTool("route-screening")}>
          Screening routes to a product
        </Anchor>{" "}(the gross margin as the first filter).
      </Text>
    </Box>
  );

  // ---- the chapter: one section per quantity or method, titled by it --------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, pieces: readonly Piece[]): LessonBlock =>
    ({ id, title: blockTitle[id]!, pieces });
  const blocks: LessonBlock[] = [
    //  The case, then the figure it leads to: the four terms of the figure are
    //  defined in words by the step above it.
    section("case", [{ kind: "step", n: 13 }, bench(figure), bench(<StatusLegend />)]),
    //  The calculation, in its own order.
    section("spread", [{ kind: "step", n: 1 }, bench(ex1)]),
    section("capital", [{ kind: "step", n: 2 }, bench(capexTable), bench(ex2)]),
    section("offtake", [{ kind: "step", n: 3 }, bench(offtakeTable), bench(ex3)]),
    section("npv", [{ kind: "step", n: 4 }, bench(ex4)]),
    section("break-even", [{ kind: "step", n: 5 }, bench(ex5), bench(ex6)]),
    section("sensitivity", [{ kind: "step", n: 6 }, bench(tornado), bench(ex7)]),
    section("market", [{ kind: "step", n: 7 }, bench(spreadsTable), bench(ex8)]),
    //  The record: what was written, what happened, what it cost.
    section("risks", [{ kind: "step", n: 8 }, bench(risks)]),
    section("chronology", [{ kind: "step", n: 9 }, bench(timeline), { kind: "step", n: 14 }]),
    section("loss-figures", [{ kind: "step", n: 10 }, bench(lossTable)]),
    //  The conclusion, then the sources.
    section("conclusion", [{ kind: "step", n: 11 }, bench(questions), { kind: "step", n: 15 }]),
    section("documents", [{ kind: "step", n: 12 }, bench(sources)]),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: SINES_TITLE,
    question: SINES_OPENING,
    openingNumber: (
      <Box data-opening-number="">
        <Group gap={8} wrap="wrap" align="center">
          <Text size="sm">
            The simplified appraisal on the inputs as set: NPV {fx(r.npv, 1)} M EUR,
            break-even spread {fx(sStar, 1)} US$/t.
          </Text>
          <OriginMark of={["page", "assumption"]}
            note="the chapter's calculation on assumed inputs; an illustrative teaching scenario" />
        </Group>
        <Text size="xs" c="dimmed" mt={4}>{SINES_SCOPE}</Text>
        <Text size="xs" c="dimmed" mt={4} data-testid="institutional-note">
          {SINES_INSTITUTIONAL_NOTE}
        </Text>
      </Box>
    ),
    steps: SINES_STEPS, quiz: SINES_QUIZ, limits: SINES_LIMITS,
    blocks,
  };
  return <LessonDocument tool="sines-pta" doc={doc} />;
}
