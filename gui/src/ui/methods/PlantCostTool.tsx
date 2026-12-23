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
  PlantCostTool -- the chapter "Capital cost of a plant" (DEV.md 4c C212 A; a
  handbook chapter with a live engine since C535,
  docs/design/c535-handbook-chapter.md).  The chapter is DATA
  (plantCostLesson.ts), the arithmetic is plantCostMath.ts's.

  FORM.  `form: "handbook"`: the opening paragraph is the summary; the figure
  (the fixed capital by four routes) and its controls come first, drawn at
  once from the engine's run; one section per quantity or method; nine worked
  examples where their quantity is defined; problems last.

  WHAT IS THE ENGINE'S.  One live run (choupoSolve in the browser) of
  steady/economics/economics03_startup_years: the ammonia synthesis loop,
  sized, costed and appraised with a loan.  From its design sheets the page
  reads each item's size, correlation constants, index and factors, purchased,
  bare-module and total-module cost; from its printed appraisal (the log) the
  fixed capital, the working capital, the Lang cross-check line and the loan
  schedule.  WHAT IS THE PAGE'S, marked so: every re-evaluation of those
  numbers from the factors (size correlation, index, bare-module chain,
  implied multiplier, the loan schedule), Lang's factors, the factored
  estimate, the itemised working capital.  A PUBLISHED LIST: Table 3 of
  Asgharian et al.  SET BY THE READER: the controls and the illustrative
  fractions, days and lists.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { Alert, Anchor, Box, Group, Loader, NativeSelect, NumberInput, SegmentedControl, Stack, Table,
  Text, Title } from "@mantine/core";

import { parseDesignSheet } from "../../case/designSheet.js";
import { useMethodRun, type DictOverride, type MethodRunState } from "../../case/methodRun.js";
import { KnobSlider } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { ChainFigure, ModuleFigure } from "./PlantCostFigures.js";
import { OriginMark, type EngineRun } from "./origin.js";
import { setActiveMethodTool } from "./registry.js";
import { HUE_A, HUE_B, HUE_C } from "./controlValveDrawings.js";
import {
  PLANT_COST_LIMITS, PLANT_COST_OPENING, PLANT_COST_QUIZ, PLANT_COST_STEPS,
} from "./plantCostLesson.js";
import {
  DIRECT_ROWS, EXAMPLES, INDIRECT_ROWS, LANG_FACTORS, PROCESS_TYPE_LABEL,
  bareModule, bareModuleCost, directDefaults, engineCostItems, engineCp, factored,
  fciFractionFromTciShare, indirectDefaults, langFci, loanSchedule, localExponent, paperLang,
  parseCostLog, purchasedBase, threeRoutes, toEquipItems, wcDefaults, workingCapitals,
  type DirectFactors, type DirectKey, type EquipItem, type ExampleId, type IndirectFactors,
  type IndirectKey, type ProcessType, type Repayment,
} from "./plantCostMath.js";

/** The witness: ammonia02's sized and costed loop with a three-year construction and a loan. */
export const PLANT_COST_WITNESS = "steady/economics/economics03_startup_years";
/** The case's own declarations, read from its postDict (held by tests/plantCost.test.ts). */
export const CASE_CAPITAL_SCHEDULE: readonly number[] = [0.3, 0.5, 0.2];
export const CASE_CONSTRUCTION_YEARS = 3;

const KNOB_GRID = {
  display: "grid", gap: 12,
  gridTemplateColumns: "repeat(auto-fit, minmax(min(200px, 100%), 1fr))",
} as const;

const fx = (v: number | null | undefined, d: number): string =>
  typeof v === "number" && Number.isFinite(v) ? v.toFixed(d) : "—";
const pct = (x: number, p = 0): string => `${(100 * x).toFixed(p)} %`;
const M = 1e-6;

function PanTable({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder withColumnBorders fz="xs" mt={6}>{children}</Table>
    </Box>
  );
}

function Figure({ children, caption }: { children: React.ReactNode; caption: React.ReactNode }): JSX.Element {
  return (
    <Box component="figure" m={0} mt={8} mb={8} style={{ minWidth: 0 }}>
      {children}
      <Text component="figcaption" size="xs" c="dimmed" mt={4}
        style={{ whiteSpace: "normal", overflowWrap: "anywhere", lineHeight: 1.35 }}>
        {caption}
      </Text>
    </Box>
  );
}

function Waiting({ run, what }: { run: MethodRunState; what: string }): JSX.Element | null {
  if (run.err !== null) {
    return (
      <Alert color="red" variant="light" title="The engine reported an error: its message, verbatim">
        <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{run.err}</Text>
      </Alert>
    );
  }
  if (run.busy || run.result === null) {
    return (
      <Group gap="sm" wrap="nowrap" align="center" data-pc-waiting="">
        <Loader size="xs" />
        <Text size="xs" c="dimmed">{what}</Text>
      </Group>
    );
  }
  return null;
}

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

function Num({ label, value, onChange, unit, step = 1, min = 0, w = 120 }: {
  label: string; value: number; onChange: (v: number) => void; unit?: string;
  step?: number; min?: number; w?: number;
}): JSX.Element {
  return (
    <NumberInput size="xs" label={label} description={unit} value={value} min={min} step={step} w={w}
      onChange={(v) => { if (typeof v === "number" && Number.isFinite(v)) onChange(v); }} />
  );
}

/** Horizontal bars of the fixed capital by route, in million EUR. */
function RouteBars({ rows }: { rows: { id: string; label: string; value: number; color: string }[] }): JSX.Element {
  const W = 560, L = 190, R = 70, rowH = 30;
  const max = Math.max(...rows.map((r) => r.value), 1e-9);
  const H = rowH * rows.length + 12;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" data-pc-bars=""
      aria-label="Fixed capital by route, million EUR" style={{ maxWidth: 640, display: "block" }}>
      {rows.map((r, i) => {
        const y = 6 + i * rowH;
        const w = Math.max(1, ((W - L - R) * r.value) / max);
        return (
          <g key={r.id} data-pc-bar={r.id}>
            <text x={L - 8} y={y + 17} textAnchor="end" fontSize={12} fill="var(--mantine-color-text)">{r.label}</text>
            <rect x={L} y={y + 3} width={w} height={20} fill={r.color} opacity={0.85} />
            <text x={L + w + 6} y={y + 17} fontSize={12} fill="var(--mantine-color-text)">{r.value.toFixed(2)}</text>
          </g>
        );
      })}
    </svg>
  );
}

const sc = (key: string, value: number): DictOverride => ({ file: "system/postDict", key, value, unit: "" });

export function PlantCostTool(): JSX.Element {
  // ---- controls ----------------------------------------------------------------
  const [cepci, setCepci] = useState(820);
  const [site, setSite] = useState(0.5);
  const [fee, setFee] = useState(1.18);
  const [wcFrac, setWcFrac] = useState(0.15);
  const [debt, setDebt] = useState(0.5);
  const [rate, setRate] = useState(0.06);
  const [grace, setGrace] = useState(2);
  const [term, setTerm] = useState(8);
  const [repay, setRepay] = useState<Repayment>("annuity");

  const overrides: DictOverride[] = [
    sc("cepci", cepci), sc("siteFactor", site), sc("contingencyFee", fee), sc("workingCapital", wcFrac),
    sc("debtFraction", debt), sc("rate", rate), sc("graceYears", grace), sc("termYears", term),
    { file: "system/postDict", key: "repayment", word: repay },
  ];
  const okey = [cepci, site, fee, wcFrac, debt, rate, grace, term, repay].join("|");
  const run = useMethodRun(PLANT_COST_WITNESS, overrides, okey, "choupoSolve");
  const runInfo: EngineRun = { mode: "live", case: PLANT_COST_WITNESS, busy: run.busy, runKey: okey };

  const items = useMemo(() => {
    const files = run.result?.designFiles ?? {};
    const sheets = Object.values(files).map((t) => parseDesignSheet(t)).filter((s) => s !== null);
    return engineCostItems(sheets).sort((a, b) => a.unit.localeCompare(b.unit));
  }, [run.result]);
  const cl = useMemo(() => (run.result ? parseCostLog(run.result.log) : null), [run.result]);
  const eco = run.result?.economics ?? null;
  const ready = items.length > 0 && cl !== null;

  // ---- the equipment list the routes are evaluated on --------------------------
  const [exId, setExId] = useState<ExampleId | "engine">("engine");
  const [lists, setLists] = useState<Record<ExampleId, EquipItem[]>>({
    fluids: EXAMPLES.fluids.items.map((x) => ({ ...x })),
    tablets: EXAMPLES.tablets.items.map((x) => ({ ...x })),
    asgharian: EXAMPLES.asgharian.items.map((x) => ({ ...x })),
  });
  const [type, setType] = useState<ProcessType>("solidsFluids");
  const engineList = useMemo(() => toEquipItems(items), [items]);
  const list: EquipItem[] = exId === "engine" ? engineList : lists[exId];
  const cbe = list.reduce((s, x) => s + x.cp, 0);
  const pickList = (id: ExampleId | "engine") => {
    setExId(id);
    setType(id === "engine" ? "solidsFluids" : EXAMPLES[id].type);
  };
  const setItem = (k: number, patch: Partial<EquipItem>) => {
    if (exId === "engine") return;
    setLists({ ...lists, [exId]: lists[exId].map((x, j) => (j === k ? { ...x, ...patch } : x)) });
  };

  const [fd, setFd] = useState<DirectFactors>(directDefaults());
  const [gi, setGi] = useState<IndirectFactors>(indirectDefaults());
  const lang = langFci(cbe, type);
  const fac = factored(cbe, fd, gi);
  const bm = bareModule(list, fee, site);
  const engineF = cl ? cl.fci * M : null;
  const three = threeRoutes(lang, fac.fci, bm.fci);

  // ---- working capital -----------------------------------------------------------
  const [days, setDays] = useState({ raw: 30, product: 30, receivables: 45, payables: 30, cash: 0, sales: 0.10 });
  const [tciShare, setTciShare] = useState(0.15);
  const wcIn = (() => {
    const d = wcDefaults();
    return {
      ...d,
      rawBill: cl?.rawBill != null ? cl.rawBill * M : d.rawBill,
      com: cl?.com != null ? cl.com * M : d.com,
      sales: cl?.revenue != null ? cl.revenue * M : d.sales,
      fci: cl ? cl.fci * M : d.fci,
      daysRaw: days.raw, daysProduct: days.product, daysReceivables: days.receivables,
      daysPayables: days.payables, daysCash: days.cash,
      fractionOfSales: days.sales, fractionOfFci: wcFrac,
    };
  })();
  const wr = workingCapitals(wcIn);

  // ---- loan ----------------------------------------------------------------------
  const ls = loanSchedule({
    fci: cl ? cl.fci * M : 40, debtFraction: debt, rate, constructionYears: CASE_CONSTRUCTION_YEARS,
    graceYears: grace, termYears: term, repayment: repay, capitalSchedule: CASE_CAPITAL_SCHEDULE,
  });

  const pending = <Waiting run={run} what="the engine is sizing, costing and appraising the ammonia loop" />;

  // ---- the figure and its controls (first screen) ----------------------------------
  const barRows = [
    { id: "lang", label: `Lang, K = ${LANG_FACTORS[type].toFixed(2)}`, value: three.lang, color: HUE_A },
    { id: "factored", label: "Factored (illustrative fractions)", value: three.factored, color: HUE_B },
    { id: "bareModule", label: "Bare-module, page's evaluation", value: three.bareModule, color: HUE_C },
    ...(exId === "engine" && engineF !== null
      ? [{ id: "engine", label: "Printed by the engine", value: engineF, color: "var(--mantine-color-dimmed)" }]
      : []),
  ];
  const figureCard = (
    <Box data-pc-card="figure">
      <OriginMark of={["engine", "page", "assumption"]} run={runInfo}
        set={["equipment list", "site factor", "contingency and fee"]}
        arithmetic="Lang: F = K ΣC_p; factored: D = C_Be (1 + Σf), F = D (1 + Σg); bare-module: F = a ΣC_BM + b ΣC_BM,0 on the list's own factors"
        assumed="the factored fractions are illustrations; Lang's factors are published values"
        note="the list, its factors and the printed fixed capital are the engine's run; the three routes are the page's arithmetic on that list" />
      <Box mt={8} style={{ ...KNOB_GRID, gridTemplateColumns: "repeat(auto-fit, minmax(min(320px, 100%), 1fr))" }}>
        <NativeSelect size="xs" label="Equipment list" value={exId}
          data={[{ value: "engine", label: "Ammonia loop, the engine's list (live)" },
            ...(Object.keys(EXAMPLES) as ExampleId[]).map((k) => ({ value: k, label: EXAMPLES[k].label }))]}
          onChange={(e) => pickList(e.currentTarget.value as ExampleId | "engine")} />
        <NativeSelect size="xs" label="Type of process (Lang)" value={type}
          data={(Object.keys(LANG_FACTORS) as ProcessType[]).map((k) => ({
            value: k, label: `${PROCESS_TYPE_LABEL[k]} (K = ${LANG_FACTORS[k].toFixed(2)})` }))}
          onChange={(e) => setType(e.currentTarget.value as ProcessType)} />
      </Box>
      <Box mt={8} style={KNOB_GRID}>
        <KnobSlider knob={{ id: "site", label: "site factor b", min: 0, max: 1, step: 0.05 }} value={site} onChange={setSite} />
        <KnobSlider knob={{ id: "fee", label: "contingency and fee a", min: 1, max: 1.5, step: 0.01 }} value={fee} onChange={setFee} />
      </Box>
      {exId === "engine" && !ready ? <Box mt={8}>{pending}</Box> : (
        <Figure caption={<>Fixed capital in million EUR for the list &quot;{exId === "engine" ? "ammonia loop, engine" : EXAMPLES[exId].label}&quot;
          (purchased cost {fx(cbe, 2)} million EUR). Spread of the three routes: {fx(three.spread, 2)}, from {fx(three.min, 2)} to {fx(three.max, 2)}.
          {exId === "engine" ? <> The page&apos;s bare-module evaluation differs from the engine&apos;s printed figure by the rounding of the printed integers only.</> : null}</>}>
          <RouteBars rows={barRows} />
        </Figure>
      )}
    </Box>
  );

  // ---- Example 1: the capital of the engine's run ----------------------------------
  const ex1 = (
    <Example n={1} title="Fixed, working and total capital of the ammonia loop">
      <OriginMark of="engine" run={runInfo} />
      {pending}
      {cl && (
        <PanTable>
          <Table.Thead><Table.Tr><Table.Th>from the engine&apos;s appraisal</Table.Th><Table.Th>million EUR</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr><Table.Td>fixed capital F</Table.Td><Table.Td>{fx(cl.fci * M, 2)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>working capital W ({fx(cl.wcFraction, 2)} F)</Table.Td><Table.Td>{fx(cl.wc * M, 2)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>total capital investment C_TCI</Table.Td><Table.Td>{fx(cl.tci * M, 2)}</Table.Td></Table.Tr>
          </Table.Tbody>
        </PanTable>
      )}
      {cl && eco && (
        <Text size="sm" data-pc-class="">
          The case declares estimate class {eco.estimateClass}; the engine reports the accuracy band of that class as {fx(eco.accLo, 0)} % to +{fx(eco.accHi, 0)} %,
          so the fixed capital lies between {fx(cl.fci * M * (1 + eco.accLo / 100), 1)} and {fx(cl.fci * M * (1 + eco.accHi / 100), 1)} million EUR at that class.
          The check C_TCI = F + W closes to {fx(Math.abs(cl.tci - cl.fci - cl.wc), 0)} EUR (rounding of the printed integers).
        </Text>
      )}
    </Example>
  );

  // ---- Example 2: size correlation --------------------------------------------------
  const ex2 = (
    <Example n={2} title="Size correlation and local exponent of the seven items">
      <OriginMark of={["engine", "page"]} run={runInfo}
        arithmetic="log10 C_p0 = K1 + K2 log10 S + K3 (log10 S)^2;  n = K2 + 2 K3 log10 S, with the constants and the size read from each item's design sheet" />
      {pending}
      {ready && (
        <PanTable>
          <Table.Thead>
            <Table.Tr><Table.Th>item</Table.Th><Table.Th>size S</Table.Th><Table.Th>K1</Table.Th><Table.Th>K2</Table.Th><Table.Th>K3</Table.Th>
              <Table.Th>C_p0 by the page, USD of the base year</Table.Th><Table.Th>C_p0 in the sheet, USD of the base year</Table.Th><Table.Th>local exponent n</Table.Th></Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {items.map((x) => (
              <Table.Tr key={x.unit} data-pc-item={x.unit}>
                <Table.Td>{x.unit} ({x.sizeKey})</Table.Td><Table.Td>{fx(x.S, 2)}</Table.Td>
                <Table.Td>{fx(x.K1, 4)}</Table.Td><Table.Td>{fx(x.K2, 4)}</Table.Td><Table.Td>{fx(x.K3, 4)}</Table.Td>
                <Table.Td>{fx(purchasedBase(x.K1, x.K2, x.K3, x.S), 0)}</Table.Td><Table.Td>{fx(x.cp2001, 0)}</Table.Td>
                <Table.Td>{fx(localExponent(x.K2, x.K3, x.S), 3)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </PanTable>
      )}
      {ready && (() => {
        const ns = items.map((x) => localExponent(x.K2, x.K3, x.S));
        return (
          <Text size="sm">
            The local exponents lie between {fx(Math.min(...ns), 2)} and {fx(Math.max(...ns), 2)}; the six-tenths rule is one exponent for all of them.
            A mean of 0.6 hides items that scale with an exponent of {fx(Math.max(...ns), 2)} (the vessels) and of {fx(Math.min(...ns), 2)} (the smallest drum, at the lower end of its range).
          </Text>
        );
      })()}
    </Example>
  );

  // ---- Example 3: index ----------------------------------------------------------------
  const conv = items.find((x) => x.unit === "converter") ?? items[0];
  const ex3 = (
    <Example n={3} title="From the base cost to the cost date">
      <OriginMark of={["engine", "page", "assumption"]} run={runInfo} set={["cost index of the cost year"]}
        arithmetic="C_p = C_p0 (I/I0) φ, evaluated from the factors in each sheet"
        assumed="the index of the cost year is set by the reader; the base index and the exchange rate are the case's" />
      <Box style={KNOB_GRID}>
        <KnobSlider knob={{ id: "cepci", label: "index of the cost year I", min: 400, max: 1000, step: 10 }} value={cepci} onChange={setCepci} />
      </Box>
      {pending}
      {ready && conv && (
        <>
          <PanTable>
            <Table.Thead>
              <Table.Tr><Table.Th>item</Table.Th><Table.Th>C_p0, USD of the base year</Table.Th><Table.Th>I</Table.Th><Table.Th>I0</Table.Th><Table.Th>φ, EUR/USD</Table.Th>
                <Table.Th>C_p by the page, EUR</Table.Th><Table.Th>C_p in the sheet, EUR</Table.Th></Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {items.map((x) => (
                <Table.Tr key={x.unit}>
                  <Table.Td>{x.unit}</Table.Td><Table.Td>{fx(x.cp2001, 0)}</Table.Td><Table.Td>{fx(x.cepci, 0)}</Table.Td>
                  <Table.Td>{fx(x.cepci2001, 0)}</Table.Td><Table.Td>{fx(x.usdToEur, 2)}</Table.Td>
                  <Table.Td>{fx(engineCp(x.cp2001, x.cepci, x.cepci2001, x.usdToEur), 0)}</Table.Td><Table.Td>{fx(x.cp, 0)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </PanTable>
          <Text size="sm">
            The converter at an index of {fx(conv.cepci, 0)}: {fx(conv.cp2001, 0)} x {fx(conv.cepci, 0)}/{fx(conv.cepci2001, 0)} x {fx(conv.usdToEur, 2)} = {fx(engineCp(conv.cp2001, conv.cepci, conv.cepci2001, conv.usdToEur), 0)} EUR.
            The purchased cost of the whole list moves in proportion to the index; the fixed capital moves in the same proportion, because every term of it is a multiple of the purchased costs.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 4: the bare-module chain and the fixed capital -------------------------------
  const exList = (
    <PanTable>
      <Table.Thead><Table.Tr>
        <Table.Th>{exId === "asgharian" ? "item (from the paper)" : "item"}</Table.Th>
        <Table.Th>purchased cost C_p, {exId === "engine" ? "EUR" : "million EUR"}</Table.Th>
        <Table.Th>bare-module factor F_BM</Table.Th>
      </Table.Tr></Table.Thead>
      <Table.Tbody>
        {list.map((it, k) => (
          <Table.Tr key={`${it.name}${k}`} data-item={k}>
            <Table.Td>{it.name}</Table.Td>
            <Table.Td>{exId === "engine" ? fx(it.cp / M, 0) : (
              <Num label="" value={it.cp} step={0.05} w={110} onChange={(v) => setItem(k, { cp: v })} />)}</Table.Td>
            <Table.Td>{exId === "engine" ? fx(it.fbm, 2) : (
              <Num label="" value={it.fbm} step={0.1} w={110} onChange={(v) => setItem(k, { fbm: v })} />)}</Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </PanTable>
  );
  const sumOf = (f: (x: (typeof items)[number]) => number): number => items.reduce((s, x) => s + f(x), 0) * M;
  const chainFigure = ready && (
    <ChainFigure c={{ sumCp: sumOf((x) => x.cp), sumCbm: sumOf((x) => x.cbm), sumCbm0: sumOf((x) => x.cp * (x.B1 + x.B2)), a: fee, b: site, wc: wcFrac }}
      mark={<OriginMark of={["engine", "page"]} run={runInfo} set={["site factor", "contingency and fee", "working-capital fraction"]}
        arithmetic="sum C_p; sum C_p (B1 + B2); sum C_BM; (a - 1) sum C_BM; b sum C_BM,0; F; F times the working-capital fraction" note="the item costs and factors are the engine's design sheets" />} />
  );
  const moduleFigure = ready && <ModuleFigure items={items.map((x) => ({ unit: x.unit, cp: x.cp * M, cbm: x.cbm * M }))} />;
  const ex4 = (
    <Example n={4} title="Bare-module chain of the seven items and the fixed capital">
      <OriginMark of={["engine", "page"]} run={runInfo} set={["site factor", "contingency and fee"]}
        arithmetic="C_BM = C_p (B1 + B2 F_M F_P);  C_BM,0 = C_p (B1 + B2);  F = a ΣC_BM + b ΣC_BM,0" />
      {pending}
      {ready && cl && (
        <>
          <PanTable>
            <Table.Thead>
              <Table.Tr><Table.Th>item</Table.Th><Table.Th>material</Table.Th><Table.Th>B1</Table.Th><Table.Th>B2</Table.Th><Table.Th>F_M</Table.Th><Table.Th>F_P</Table.Th>
                <Table.Th>F_BM = B1 + B2 F_M F_P</Table.Th><Table.Th>C_p, EUR</Table.Th><Table.Th>C_BM by the page, EUR</Table.Th><Table.Th>C_BM in the sheet, EUR</Table.Th>
                <Table.Th>C_TM in the sheet, EUR</Table.Th></Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {items.map((x) => (
                <Table.Tr key={x.unit} data-pc-bm={x.unit}>
                  <Table.Td>{x.unit}</Table.Td><Table.Td>{x.material}</Table.Td><Table.Td>{fx(x.B1, 2)}</Table.Td><Table.Td>{fx(x.B2, 2)}</Table.Td>
                  <Table.Td>{fx(x.FM, 2)}</Table.Td><Table.Td>{fx(x.FP, 2)}</Table.Td><Table.Td>{fx(x.B1 + x.B2 * x.FM * x.FP, 2)}</Table.Td>
                  <Table.Td>{fx(x.cp, 0)}</Table.Td><Table.Td>{fx(bareModuleCost(x.cp, x.B1, x.B2, x.FM, x.FP), 0)}</Table.Td>
                  <Table.Td>{fx(x.cbm, 0)}</Table.Td><Table.Td>{fx(x.ctm, 0)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </PanTable>
          {(() => {
            const sumCp = items.reduce((s, x) => s + x.cp, 0);
            const sumB = items.reduce((s, x) => s + x.cbm, 0);
            const sumB0 = items.reduce((s, x) => s + x.cp * (x.B1 + x.B2), 0);
            const F = fee * sumB + site * sumB0;
            return (
              <Text size="sm" data-pc-fci="">
                ΣC_p = {fx(sumCp * M, 3)} million EUR; ΣC_BM = {fx(sumB * M, 3)}; ΣC_BM,0 = {fx(sumB0 * M, 3)}. F = {fx(fee, 2)} x {fx(sumB * M, 3)} + {fx(site, 2)} x {fx(sumB0 * M, 3)} ={" "}
                <b>{fx(F * M, 3)} million EUR</b>. The engine prints {fx(cl.fci * M, 3)} (ΣC_BM {fx(cl.sumCbm * M, 3)}, ΣC_BM,0 {fx(cl.sumCbm0 * M, 3)}):
                the difference of {fx(Math.abs(F - cl.fci), 0)} EUR is the rounding of the printed integers. The bare-module factors range from {fx(Math.min(...items.map((x) => x.cbm / x.cp)), 1)} to {fx(Math.max(...items.map((x) => x.cbm / x.cp)), 0)}:
                the vessels at design pressure carry a pressure factor F_P of {fx(Math.min(...items.filter((x) => x.FP > 5).map((x) => x.FP)), 0)} or more, and a few items carry most of the fixed capital.
              </Text>
            );
          })()}
        </>
      )}
    </Example>
  );

  // ---- Example 5: Lang beside the engine ---------------------------------------------------------
  const ex5 = (
    <Example n={5} title="Lang's factor against the multiplier the engine's route implies">
      <OriginMark of={["engine", "page", "reference"]} run={runInfo} set={["site factor", "contingency and fee"]}
        arithmetic="K_e = F/ΣC_p = a F̄_BM + b F̄_BM,0;  F_L = K ΣC_p"
        note="Lang's three factors are read from his papers (cited in the text)" />
      {pending}
      {ready && cl && (() => {
        const sumCp = items.reduce((s, x) => s + x.cp, 0);
        const sumB = items.reduce((s, x) => s + x.cbm, 0);
        const sumB0 = items.reduce((s, x) => s + x.cp * (x.B1 + x.B2), 0);
        const Fb = sumB / sumCp, Fb0 = sumB0 / sumCp, Ke = fee * Fb + site * Fb0;
        return (
          <>
            <PanTable>
              <Table.Thead><Table.Tr><Table.Th>quantity</Table.Th><Table.Th>value</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>
                <Table.Tr><Table.Td>mean bare-module factor of the list, ΣC_BM/ΣC_p</Table.Td><Table.Td>{fx(Fb, 2)}</Table.Td></Table.Tr>
                <Table.Tr><Table.Td>mean factor at base conditions, ΣC_BM,0/ΣC_p</Table.Td><Table.Td>{fx(Fb0, 2)}</Table.Td></Table.Tr>
                <Table.Tr><Table.Td>implied multiplier K_e = a F̄_BM + b F̄_BM,0</Table.Td><Table.Td>{fx(Ke, 2)}</Table.Td></Table.Tr>
                <Table.Tr><Table.Td>Lang cross-check printed by the engine ({fx(cl.langFactor, 2)} ΣC_p), million EUR</Table.Td><Table.Td>{fx(cl.lang * M, 2)}</Table.Td></Table.Tr>
                <Table.Tr><Table.Td>Lang with the fluids factor {fx(LANG_FACTORS.fluids, 2)}, million EUR</Table.Td><Table.Td>{fx(langFci(sumCp * M, "fluids"), 2)}</Table.Td></Table.Tr>
                <Table.Tr><Table.Td>fixed capital printed by the engine, million EUR</Table.Td><Table.Td>{fx(cl.fci * M, 2)}</Table.Td></Table.Tr>
                <Table.Tr><Table.Td>engine over the Lang cross-check</Table.Td><Table.Td>{fx(cl.fci / cl.lang, 2)}</Table.Td></Table.Tr>
              </Table.Tbody>
            </PanTable>
            <Text size="sm" data-pc-lang="">
              The list implies a multiplier of {fx(Ke, 2)} against Lang&apos;s {fx(LANG_FACTORS.solidsFluids, 2)} to {fx(LANG_FACTORS.fluids, 2)}: the engine&apos;s fixed capital
              is {fx(cl.fci / cl.lang, 2)} times its own cross-check line. The reason is the mix: the separator and the converter, at 220 bar in stainless steel,
              carry bare-module factors of {fx(Math.min(...items.filter((x) => x.FP > 5).map((x) => x.cbm / x.cp)), 0)} and more, so that the cost-weighted mean factor of
              the list is {fx(Fb, 2)}. Lang&apos;s factors describe plants whose mean factor is far lower, and the three of them are an average of that kind of plant, not a bound.
            </Text>
          </>
        );
      })()}
    </Example>
  );

  // ---- Example 6: the published list ---------------------------------------------------------------
  const ap = EXAMPLES.asgharian;
  const pl = paperLang(ap.items, ap.paper!);
  const ex6 = (
    <Example n={6} title="Lang's multiplier as a published study applies it">
      <OriginMark of={["reference", "page"]}
        arithmetic="K x ΣC_p with the paper's K and its Table 3 costs"
        note="the numbers of Table 3 are re-typed as numbers; no figure is copied" />
      <Text size="xs" c="dimmed">Source: {ap.paper!.citation}. License: {ap.paper!.licence}.</Text>
      <Text size="sm" data-paper-lang="">
        The paper totals the list at {fx(ap.paper!.printedTotal, 3)} million EUR (the list sums to {fx(pl.sum, 5)}) and applies K = {fx(ap.paper!.langK, 1)}: {ap.paper!.where}.
        {" "}{fx(ap.paper!.langK, 1)} x {fx(pl.sum, 5)} = {fx(pl.product, 3)} million EUR, printed by the paper as {fx(ap.paper!.printedPlant, 2)} million EUR
        (&quot;Costs of establishing the plant&quot;, Table 3): {pl.reproduces ? "the arithmetic reproduces the published figure." : "the arithmetic differs from the published figure."}
        {" "}Lang&apos;s fluids factor of {fx(LANG_FACTORS.fluids, 2)} would give {fx(LANG_FACTORS.fluids * pl.sum, 2)} million EUR: the 4.7 of the paper&apos;s reference and Lang&apos;s 1947 value differ by 1 %.
        The paper gives costs only, so the bare-module factors of this list are a placeholder of this chapter (the factor of 1.0 in the list selector).
      </Text>
    </Example>
  );

  // ---- Example 7: factored estimate ---------------------------------------------------------------
  const ex7 = (
    <Example n={7} title="The factored estimate on the selected list, and the four routes together">
      <OriginMark of={["page", "assumption"]}
        arithmetic="D = C_Be (1 + Σf);  I = D Σg;  F_f = D + I"
        assumed="every fraction is an illustration set by the reader; the values of Peters, Timmerhaus and West are read in the book and declared with it" />
      {exId === "engine" && !ready ? pending : (
        <>
          {exList}
          <PanTable>
            <Table.Thead><Table.Tr>
              <Table.Th>direct item</Table.Th><Table.Th>fraction f of C_Be</Table.Th><Table.Th>where the value is tabulated</Table.Th><Table.Th>cost, million EUR</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {DIRECT_ROWS.map((r) => (
                <Table.Tr key={r.key} data-direct={r.key}>
                  <Table.Td>{r.label}</Table.Td>
                  <Table.Td><Num label="" value={fd[r.key]} step={0.01} w={100} onChange={(v) => setFd({ ...fd, [r.key as DirectKey]: v })} /></Table.Td>
                  <Table.Td><Text size="xs">{r.source}</Text></Table.Td>
                  <Table.Td data-direct-cost={r.key}>{fx(fac.directItems[r.key], 3)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </PanTable>
          <Text size="sm" data-direct-total="">Direct costs D = C_Be (1 + Σf) = <b>{fx(fac.direct, 2)} million EUR</b>.</Text>
          <PanTable>
            <Table.Thead><Table.Tr>
              <Table.Th>indirect item</Table.Th><Table.Th>fraction g of D</Table.Th><Table.Th>where the value is tabulated</Table.Th><Table.Th>cost, million EUR</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {INDIRECT_ROWS.map((r) => (
                <Table.Tr key={r.key} data-indirect={r.key}>
                  <Table.Td>{r.label}</Table.Td>
                  <Table.Td><Num label="" value={gi[r.key]} step={0.01} w={100} onChange={(v) => setGi({ ...gi, [r.key as IndirectKey]: v })} /></Table.Td>
                  <Table.Td><Text size="xs">{r.source}</Text></Table.Td>
                  <Table.Td>{fx(fac.indirectItems[r.key], 3)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </PanTable>
          <Text size="sm" data-factored="">
            Indirect costs I = <b>{fx(fac.indirect, 2)} million EUR</b>; F_f = D + I = <b>{fx(fac.fci, 2)} million EUR</b>, {fx(fac.impliedLang, 2)} times the purchased cost.
          </Text>
          <PanTable>
            <Table.Thead><Table.Tr>
              <Table.Th>route</Table.Th><Table.Th>fixed capital, million EUR</Table.Th><Table.Th>over the purchased cost</Table.Th><Table.Th>over the smallest</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {([
                ["Lang (one multiplier)", three.lang, "lang"],
                ["Factored (illustrative fractions)", three.factored, "factored"],
                ["Bare-module (page's evaluation)", three.bareModule, "bareModule"],
              ] as const).map(([name, v, id]) => (
                <Table.Tr key={id} data-route={id}>
                  <Table.Td>{name}</Table.Td><Table.Td><b>{fx(v, 2)}</b></Table.Td>
                  <Table.Td>{fx(v / cbe, 2)}</Table.Td><Table.Td>{fx(v / three.min, 2)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </PanTable>
          <Text size="sm" data-spread="">
            Spread σ = {fx(three.spread, 2)}, from {fx(three.min, 2)} to {fx(three.max, 2)} million EUR{exId === "engine" && engineF !== null ? <>; the engine prints {fx(engineF, 2)}</> : null}.
            The routes are different methods with different inputs; the spread is the size of the disagreement at this stage and is not an interval of confidence.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 8: working capital ------------------------------------------------------------------------
  const ex8 = (
    <Example n={8} title="Working capital of the loop by the engine's fraction and by the itemized rule">
      <OriginMark of={["engine", "page", "assumption"]} run={runInfo} set={["fraction of the fixed capital", "days"]}
        arithmetic="W_i = (d_r M + d_p K + d_s S + d_k K − d_y M)/365;  W_S = α S;  W_F = β F, with M, K, S and F from the engine's appraisal"
        assumed="the day counts and α are illustrations set by the reader" />
      <Box style={KNOB_GRID}>
        <KnobSlider knob={{ id: "wc", label: "fraction β of the fixed capital (the case's workingCapital)", min: 0.05, max: 0.4, step: 0.01 }}
          value={wcFrac} onChange={setWcFrac} />
        <Num label="raw-material stock" unit="days of M" value={days.raw} onChange={(v) => setDays({ ...days, raw: v })} />
        <Num label="product stock, at cost" unit="days of K" value={days.product} onChange={(v) => setDays({ ...days, product: v })} />
        <Num label="receivables, at the sales price" unit="days of S" value={days.receivables} onChange={(v) => setDays({ ...days, receivables: v })} />
        <Num label="payables" unit="days of M" value={days.payables} onChange={(v) => setDays({ ...days, payables: v })} />
        <Num label="minimum cash" unit="days of K" value={days.cash} onChange={(v) => setDays({ ...days, cash: v })} />
        <Num label="fraction α of the sales" value={days.sales} step={0.01} onChange={(v) => setDays({ ...days, sales: v })} />
      </Box>
      {pending}
      {cl && (
        <>
          <PanTable>
            <Table.Thead><Table.Tr><Table.Th>annual flow of the engine&apos;s appraisal</Table.Th><Table.Th>million EUR per year</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              <Table.Tr><Table.Td>raw-material bill M</Table.Td><Table.Td>{fx(wcIn.rawBill, 2)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>cash cost of manufacture K (COM_d)</Table.Td><Table.Td>{fx(wcIn.com, 2)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>sales S</Table.Td><Table.Td>{fx(wcIn.sales, 2)}</Table.Td></Table.Tr>
            </Table.Tbody>
          </PanTable>
          <PanTable>
            <Table.Thead><Table.Tr><Table.Th>itemized line</Table.Th><Table.Th>million EUR</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              <Table.Tr><Table.Td>raw-material stock = M d / 365</Table.Td><Table.Td>{fx(wr.rawStock, 3)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>product stock = K d / 365 (at cost)</Table.Td><Table.Td>{fx(wr.productStock, 3)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>receivables = S d / 365 (at the sales price)</Table.Td><Table.Td>{fx(wr.receivables, 3)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>minimum cash = K d / 365</Table.Td><Table.Td>{fx(wr.cash, 3)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>less payables = M d / 365</Table.Td><Table.Td>− {fx(wr.payables, 3)}</Table.Td></Table.Tr>
            </Table.Tbody>
          </PanTable>
          <PanTable>
            <Table.Thead><Table.Tr><Table.Th>method</Table.Th><Table.Th>working capital, million EUR</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              <Table.Tr data-wc="itemised"><Table.Td>(i) itemized</Table.Td><Table.Td><b>{fx(wr.itemised, 2)}</b></Table.Td></Table.Tr>
              <Table.Tr data-wc="sales"><Table.Td>(ii) {pct(days.sales)} of sales</Table.Td><Table.Td><b>{fx(wr.ofSales, 2)}</b></Table.Td></Table.Tr>
              <Table.Tr data-wc="fci"><Table.Td>(iii) {pct(wcFrac)} of the fixed capital, page</Table.Td><Table.Td><b>{fx(wr.ofFci, 2)}</b></Table.Td></Table.Tr>
              <Table.Tr data-wc="engine"><Table.Td>(iii) the same, printed by the engine</Table.Td><Table.Td><b>{fx(cl.wc * M, 2)}</b></Table.Td></Table.Tr>
            </Table.Tbody>
          </PanTable>
          <Text size="sm" data-wc-spread="">
            Spread of the three methods (largest over smallest): {fx(wr.spread, 2)}, from {fx(wr.min, 2)} to {fx(wr.max, 2)} million EUR. The engine&apos;s case declares the fraction model;
            the itemized rule on the same annual flows, with these day counts, gives {fx(wr.itemised / wr.ofFci, 1)} times that value, because the flows of a feedstock-dominated loop are large against its fixed capital.
          </Text>
          <Group gap="md" align="flex-end">
            <Num label="share x of the total capital in a book" unit="gives β = x/(1−x)" value={tciShare} step={0.01} w={190} onChange={setTciShare} />
            <Text size="xs" data-wc-tci="">A share of {pct(tciShare)} of the total capital is {pct(fciFractionFromTciShare(tciShare), 1)} of the fixed capital.</Text>
          </Group>
        </>
      )}
    </Example>
  );

  // ---- Example 9: the loan -----------------------------------------------------------------------------------
  const eRows = cl?.loan?.rows ?? [];
  const engRow = (year: number) => eRows.find((r) => r.year === year);
  const ex9 = (
    <Example n={9} title="Loan schedule: the page's recurrence beside the engine's financing table">
      <OriginMark of={["engine", "page", "assumption"]} run={runInfo} set={["debt share", "interest rate", "grace years", "repayment years"]}
        arithmetic="B_k = B_{k−1}(1 + r) + Q_k;  Q_k = debt share x F x (capital share of year k);  A = P r/(1 − (1 + r)^−n);  Y_t = r B_{t−1}"
        assumed="the debt share, rate, grace and term are set by the reader; the capital schedule (0.3, 0.5, 0.2) and three construction years are the case's" />
      <Box style={KNOB_GRID}>
        <KnobSlider knob={{ id: "debt", label: "debt share of the fixed capital", min: 0, max: 0.9, step: 0.05 }} value={debt} onChange={setDebt} />
        <KnobSlider knob={{ id: "rate", label: "interest rate r", min: 0.02, max: 0.12, step: 0.005 }} value={rate} onChange={setRate} />
        <KnobSlider knob={{ id: "grace", label: "grace years", min: 0, max: 3, step: 1 }} value={grace} onChange={setGrace} />
        <KnobSlider knob={{ id: "term", label: "repayment years", min: 3, max: 12, step: 1 }} value={term} onChange={setTerm} />
      </Box>
      <SegmentedControl size="xs" value={repay} onChange={(v) => setRepay(v as Repayment)} aria-label="repayment rule"
        data={[{ value: "annuity", label: "annuity" }, { value: "linear", label: "linear" }]} />
      {pending}
      {cl?.loan && (
        <>
          <PanTable>
            <Table.Thead><Table.Tr>
              <Table.Th>year</Table.Th><Table.Th>draw, page</Table.Th><Table.Th>draw, engine</Table.Th><Table.Th>interest capitalized, page</Table.Th><Table.Th>interest capitalized, engine</Table.Th>
              <Table.Th>interest paid, page</Table.Th><Table.Th>interest paid, engine</Table.Th><Table.Th>repayment, page</Table.Th><Table.Th>repayment, engine</Table.Th>
              <Table.Th>balance, page</Table.Th><Table.Th>balance, engine</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {ls.rows.map((r) => {
                const e = engRow(r.year);
                return (
                  <Table.Tr key={`${r.phase}${r.year}`} data-loan-row={r.year}>
                    <Table.Td>{r.year}</Table.Td>
                    <Table.Td>{fx(r.draw, 3)}</Table.Td><Table.Td>{fx(e ? e.draw * M : undefined, 3)}</Table.Td>
                    <Table.Td>{fx(r.interestCapitalised, 3)}</Table.Td><Table.Td>{fx(e ? e.idc * M : undefined, 3)}</Table.Td>
                    <Table.Td>{fx(r.interestPaid, 3)}</Table.Td><Table.Td>{fx(e ? e.interest * M : undefined, 3)}</Table.Td>
                    <Table.Td>{fx(r.repayment, 3)}</Table.Td><Table.Td>{fx(e ? e.principal * M : undefined, 3)}</Table.Td>
                    <Table.Td>{fx(r.close, 3)}</Table.Td><Table.Td>{fx(e ? e.balance * M : undefined, 3)}</Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </PanTable>
          <Text size="sm" data-loan="">
            Loan drawn {fx(ls.loanDrawn, 3)} million EUR (engine {fx(cl.loan.drawn * M, 3)}); interest during construction {fx(ls.idc, 3)} (engine {fx(cl.loan.idc * M, 3)});
            loan at start-up {fx(ls.atStartup, 3)} (engine {fx(cl.loan.atStartup * M, 3)}); interest paid in operation {fx(ls.interestPaidTotal, 3)} (engine {fx(cl.loan.interestPaid * M, 3)});
            equity {fx(ls.equity, 3)} (engine {fx(cl.loan.equity * M - cl.wc * M, 3)} before the working capital of {fx(cl.wc * M, 3)}). Units are million EUR. The two tables agree to the rounding of the printed integers.
          </Text>
        </>
      )}
    </Example>
  );

  const related = (
    <Text size="sm">
      Related chapters:{" "}
      <Anchor component="button" type="button" onClick={() => setActiveMethodTool("plant-running-cost")}>cost of production and profitability</Anchor>{" "}
      (the annual cost that follows from the capital),{" "}
      <Anchor component="button" type="button" onClick={() => setActiveMethodTool("economics-errors")}>errors of an economic estimate</Anchor>{" "}
      (the same methods on another plant) and{" "}
      <Anchor component="button" type="button" onClick={() => setActiveMethodTool("front-end-loading")}>front-end loading</Anchor>{" "}
      (the classes of estimate).
    </Text>
  );

  // ---- the chapter: one section per quantity or method -------------------------------------------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: PLANT_COST_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "capital", title: PLANT_COST_STEPS[0]!.title,
      pieces: [bench(figureCard), { kind: "step", n: 1 }, bench(ex1)] },
    section("size", 2, bench(ex2)),
    section("index", 3, bench(ex3)),
    section("bare-module", 4, ...(chainFigure ? [bench(chainFigure), bench(moduleFigure)] : []), bench(ex4)),
    section("lang", 5, bench(ex5), bench(ex6)),
    section("factored", 6, bench(ex7)),
    section("working-capital", 7, bench(ex8)),
    section("loan", 8, bench(ex9), bench(related)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Capital cost of a plant",
    question: PLANT_COST_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {cl
            ? <>The ammonia loop of the engine&apos;s run: purchased equipment {fx(items.reduce((s, x) => s + x.cp, 0) * M, 2)} million EUR, fixed capital {fx(cl.fci * M, 2)} million EUR,
              {" "}{fx(cl.fci / items.reduce((s, x) => s + x.cp, 0), 1)} times the purchased cost.</>
            : <>The fixed capital of the engine&apos;s run appears when the run has finished.</>}
        </Text>
        <OriginMark of="engine" run={runInfo} />
      </Group>
    ),
    steps: PLANT_COST_STEPS, quiz: PLANT_COST_QUIZ, limits: PLANT_COST_LIMITS,
    blocks,
  };
  return <LessonDocument tool="plant-cost" doc={doc} />;
}

