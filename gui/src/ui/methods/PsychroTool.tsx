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
  PsychroTool -- the chapter "Psychrometrics" (C535, the handbook pilot:
  docs/design/c535-handbook-chapter.md).  The page is a LessonDoc in the
  handbook form of the one renderer (lessonDocument.tsx): the chart and its
  controls first, drawn by the engine at once; then one section per quantity
  (psychroLesson.ts), worked examples where their quantity is defined, the
  problems last.  Nothing waits for an answer.

  The engine feed is unchanged: psychroSpec -> the psychrometricChart op, and
  PsychroPlot only draws it.  Three runs: the chart with the reader's state
  point, and one per state of Example 1.  The page's own arithmetic is closed
  form and written out with its constants (the hand calculation of Example 1,
  the partial pressure of Example 2, two subtractions); it evaluates no
  property.
\*---------------------------------------------------------------------------*/

import { useEffect, useMemo, useState } from "react";
import {
  Alert, Badge, Box, Button, Flex, Group, Loader, NumberInput, Select, Stack, Table, Text, Title,
} from "@mantine/core";

import { HandOffFooter, useEngineCsv } from "./engineBench.js";
import { metaByName, rawRecordFor, type ComponentMeta } from "../../case/catalogue.js";
import type { ExploreSpec } from "../../case/exploreSynth.js";
import { psychroSpec } from "../../case/methodFeeds.js";
import { psychroSeedOf } from "./psychroSeed.js";
import {
  paToDisplay, parsePressure, parseTemperature,
  pressureLabel,
} from "../../state/displayUnits.js";
import { useStore } from "../../state/store.js";
import { PsychroPlot } from "../plotting/PsychroPlot.js";
import { KnobField, KnobNumber } from "./knobPanel.js";
import { buildChartExample, loadChartDecision, type ChartDecisionRecord } from "./chartDecision.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import {
  EXAMPLE_STATES, PSYCHRO_LIMITS, PSYCHRO_OPENING, PSYCHRO_QUIZ, PSYCHRO_STEPS,
} from "./psychroLesson.js";

/** The case whose op the chart is: the page runs the same operation in the browser. */
export const CHART_CASE = "props/heat/psychro02_air_water";
/** The total pressure of Example 1 and of the opening paragraph's number [Pa]. */
export const EXAMPLE_P = 101325;
/** Two humidity ratios within this fraction are the same (a tie, not an order). */
const TIE = 0.05;

/** Which of two states holds more vapour per kg of dry gas, from the engine's Y:
 *  0 = the first, 1 = the second, 2 = the same; null until both runs have answered. */
export function richerState(yA: number | null, yB: number | null): number | null {
  if (yA === null || yB === null) return null;
  if (Math.abs(yA - yB) <= TIE * Math.max(yA, yB)) return 2;
  return yA > yB ? 0 : 1;
}

/** The molar mass a component record declares [g/mol]: the case-local file
 *  when the case carries one, else the catalogue's record.  The same files
 *  the engine loads; null when neither declares one. */
export function recordMolarMass(name: string, componentFiles: Record<string, string>): number | null {
  const local = Object.entries(componentFiles)
    .find(([path]) => path === `${name}.dat` || path.endsWith(`/${name}.dat`))?.[1];
  const body = local ?? rawRecordFor(name);
  const m = body ? /^\s*MW\s+([0-9.eE+-]+)\s*;/m.exec(body) : null;
  const v = m ? Number(m[1]) : NaN;
  return Number.isFinite(v) && v > 0 ? v : null;
}

/** p_v = P Y / (M_v/M_c + Y): the definition of Y, inverted [Pa]. */
export function partialPressure(P: number, ratio: number, Y: number): number {
  return P * Y / (ratio + Y);
}

/** The hand calculation of Example 1, a closed form on four numbers:
 *  P_sat from the engine's saturation humidity at the same temperature
 *  (the definition of Y inverted), p_v = phi P_sat, Y = (M_v/M_c) p_v/(P - p_v). */
export function handHumidity(a: { P: number; ratio: number; ysat: number; rhPct: number }):
{ psat: number; pv: number; Y: number } {
  const psat = partialPressure(a.P, a.ratio, a.ysat);
  const pv = (a.rhPct / 100) * psat;
  return { psat, pv, Y: a.ratio * pv / (a.P - pv) };
}

const fx = (v: number | null | undefined, d: number): string =>
  (v !== null && v !== undefined && Number.isFinite(v) ? v.toFixed(d) : "…");
const pa = (v: number): string => Math.round(v).toLocaleString("en-US").replace(/,/g, " ");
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

// ---- Psychrometric chart ----------------------------------------------------
// The SAME engine feed the Explorer used (psychroSpec → the psychrometricChart
// engine op): carrier = lower-Tb of the pair, condensable = higher-Tb; the
// chart CSV arrives fully computed (saturation, RH, adiabatic-saturation and
// true wet-bulb via the Lewis number) and PsychroPlot only draws it.

export function PsychroTool({ catalogue, componentFiles, recorded }: {
  catalogue: ComponentMeta[];
  componentFiles: Record<string, string>;
  /** The recording behind Example 4 (tests); the shipped JSON when omitted. */
  recorded?: ChartDecisionRecord | null;
}): JSX.Element {
  const prefs = useStore((s) => s.displayPrefs);
  const Pu = prefs.pressure;
  //  AIR IS THE DEFAULT CARRIER (walk-through 2026-12-01: a student wants the
  //  chart of air, and nitrogen reads 3.4 % high); nitrogen only when picked.
  //  Seeded from the Explorer's set (`?carrier=&condensable=`) when it brought one.
  //  A stream or a unit (C598) brings the pair, the pressure and one or two states
  //  (`&P=&T=&Y=` and `&T2=&Y2=`); psychroSeed.ts is the one reader of the address.
  const seed = useMemo(() => {
    try { return psychroSeedOf(window.location.search); } catch { return psychroSeedOf(""); }
  }, []);
  const [carrier, setCarrier] = useState(seed.carrier ?? "air");
  const [condensable, setCondensable] = useState(seed.condensable ?? "water");
  //  THE CHART WORKS IN DEGREES CELSIUS whatever the units menu says: the
  //  engine's chart is in degC, and a dew point is read in degC.
  const [tFrom, setTFrom] = useState(273.15);    // K (shown as 0 degC)
  //  the range reaches 20 K past the hottest seeded state, so the marked state is on the chart
  const hottestC = Math.max(seed.state?.TC ?? 0, seed.second?.TC ?? 0);
  const [tTo, setTTo] = useState(Math.max(373.15, Math.ceil((hottestC + 20) / 10) * 10 + 273.15));  // K
  const [stTC, setStTC] = useState(seed.state?.TC ?? 30);   // state point: dry bulb, degC
  const [stRH, setStRH] = useState(50);          // state point: RH, %
  //  A seeded state is fixed by its humidity ratio (the stream's own); editing the RH hands it back to RH.
  const [seedY, setSeedY] = useState<number | null>(seed.state?.Y ?? null);
  const [P, setP] = useState(seed.P ?? 101325);         // Pa
  const [rhFrom, setRhFrom] = useState(10);
  const [rhTo, setRhTo] = useState(90);
  const [rhStep, setRhStep] = useState(20);
  const [wbStep, setWbStep] = useState(10);   // °C between saturation anchor lines
  //  kg/kg cap; 0 = auto.  A seeded state sets the cap 30 % above its humidity, so it is on the chart.
  const [yMax, setYMax] = useState(seed.state
    ? Math.ceil(Math.max(seed.state.Y, seed.second?.Y ?? 0) * 1.3 * 100) / 100 : 0);

  const carrierNames = useMemo(
    () => catalogue.filter((m) => m.isPermanentGas).map((m) => m.name).sort(),
    [catalogue]);
  const condensableNames = useMemo(
    () => catalogue.filter((m) => m.vleAble && !m.isPermanentGas).map((m) => m.name).sort(),
    [catalogue]);
  const files = Object.keys(componentFiles).length > 0 ? componentFiles : undefined;

  const pairOk = carrier !== condensable
    && !!metaByName(carrier, catalogue) && !!metaByName(condensable, catalogue);
  //  THE CHART IS DRAWN AT ONCE: nothing on this page waits for an answer.
  const spec = useMemo<ExploreSpec | null>(() => pairOk
    ? psychroSpec({
        pair: [carrier, condensable], catalogue, P,
        TminK: tFrom, TmaxK: tTo, gridN: 60,
        rhFrom, rhTo, rhStep, wbStepC: wbStep,
        state: seedY !== null ? { TC: stTC, Y: seedY } : { TC: stTC, RHpct: stRH },
        componentFiles: files,
      })
    : null,
  [pairOk, carrier, condensable, catalogue, P, tFrom, tTo, rhFrom, rhTo, rhStep, wbStep, stTC, stRH, seedY, files]);

  const { csv, err, busy, advisories, diags } = useEngineCsv(spec);
  //  A seeded state is fixed by Y; its RH field shows the ENGINE's relative humidity for it (never computed here).
  const engineRH = diags?.["state_RH_pct"];
  useEffect(() => {
    if (seedY !== null && engineRH !== undefined && Number.isFinite(engineRH)) setStRH(Number(engineRH.toFixed(1)));
  }, [seedY, engineRH]);

  //  THE END OF AN AIR PATH (a unit's link): the outlet state through the same operation, so its
  //  dew point and relative humidity are the engine's too; the path itself is drawn between the two.
  const second = seed.second ?? null;
  const spec2 = useMemo<ExploreSpec | null>(() => pairOk && second
    ? psychroSpec({
        pair: [carrier, condensable], catalogue, P,
        TminK: tFrom, TmaxK: tTo, gridN: 20, rhFrom: 50, rhTo: 50, rhStep: 50, wbStepC: 50,
        state: { TC: second.TC, Y: second.Y }, componentFiles: files,
      })
    : null, [pairOk, second, carrier, condensable, catalogue, P, tFrom, tTo, files]);
  const out2 = useEngineCsv(spec2);
  const path = seed.state && second && seedY === seed.state.Y && stTC === seed.state.TC
    ? [seed.state, second] : null;

  //  THE TWO STATES OF EXAMPLE 1: the same operation, air and water at
  //  EXAMPLE_P, one run per state.  Each run's temperature range STARTS at the
  //  state's dry bulb, so the engine's `Y_sat_first` is the saturation
  //  humidity at that temperature: the number the hand calculation starts from.
  const exSpecs = useMemo(() => EXAMPLE_STATES.map((st) =>
    !!metaByName("air", catalogue) && !!metaByName("water", catalogue)
      ? psychroSpec({
          pair: ["air", "water"], catalogue, P: EXAMPLE_P, TminK: st.TC + 273.15, TmaxK: 373.15, gridN: 12,
          rhFrom: 50, rhTo: 50, rhStep: 50, wbStepC: 50, state: st,
          componentFiles: files,
        })
      : null), [catalogue, files]);
  const stA = useEngineCsv(exSpecs[0]!), stB = useEngineCsv(exSpecs[1]!);
  const exDiags = [stA, stB].map((s) => (s.busy ? null : s.diags));
  const yA = exDiags[0]?.["state_Y"] ?? null;
  const yB = exDiags[1]?.["state_Y"] ?? null;
  const run: EngineRun = {
    mode: "live", case: CHART_CASE, busy,
    responds: ["the system, the pressure and the temperature range", "the state point"],
    runKey: `${csv?.length ?? 0}:${stTC}:${stRH}:${seedY}:${P}:${carrier}:${condensable}`,
  };
  const exRun: EngineRun = { mode: "live", case: CHART_CASE, busy: stA.busy || stB.busy, runKey: `${yA}:${yB}` };

  //  Molar masses, read from the component records the engine loads.
  const mAir = recordMolarMass("air", componentFiles), mWater = recordMolarMass("water", componentFiles);
  const exRatio = mAir !== null && mWater !== null ? mWater / mAir : null;
  const mC = recordMolarMass(carrier, componentFiles), mV = recordMolarMass(condensable, componentFiles);
  const ratio = mC !== null && mV !== null ? mV / mC : null;

  const alerts: React.ReactNode[] = [];
  if (err) alerts.push(<Alert key="err" color="red" variant="light">{err}</Alert>);
  if (!pairOk) alerts.push(
    <Alert key="pair" color="yellow" variant="light" title="Pick a humid-gas pair">
      The chart needs a carrier gas plus a different condensable with a vapour-pressure model.
    </Alert>);
  if (advisories.length > 0) alerts.push(
    <Alert key="adv" color="yellow" variant="light" title="Solver advisory">
      {advisories.map((a) => <Text key={a} size="xs">{a}</Text>)}
    </Alert>);

  const num = (v: number | string, fallback: number) => {
    const n = typeof v === "number" ? v : parseFloat(v);
    return Number.isFinite(n) ? n : fallback;
  };

  //  THE STATE READ-OUT: every number is the engine's (psychrometricChart
  //  `state` diagnostics).  The page only prints them, each with its unit.
  const d = diags ?? {};
  const isWorked = seedY === null && stTC === EXAMPLE_STATES[0].TC && stRH === EXAMPLE_STATES[0].RHpct && P === EXAMPLE_P;
  const readRows: readonly [string, string, string][] = [
    ["humidity ratio, Y", fx(d["state_Y"], 5), "kg/kg dry gas"],
    ["relative humidity, φ", fx(d["state_RH_pct"], 1), "%"],
    ["dew point", fx(d["state_dewPoint_C"], 1), "°C"],
    ["wet-bulb temperature", fx(d["state_wetBulb_C"], 1), "°C"],
    ["adiabatic-saturation temperature", fx(d["state_adiabaticSat_C"], 1), "°C"],
    ["enthalpy, h", fx(d["state_enthalpy_kJperKgDry"], 1), "kJ/kg dry gas"],
  ];
  const stateReadout = (
    <Box data-testid="psychro-state-readout" p="xs" style={CARD}>
      <Text size="xs" fw={600}>
        State point: {fx(d["state_T_C"] ?? stTC, 1)} °C, {fx(d["state_RH_pct"] ?? stRH, 0)} % relative humidity
      </Text>
      {/* the opening sentence of the page is the WORKED EXAMPLE; the chart is the reader's (review 2026-12-18, 3.2) */}
      <Group gap={6} mt={2} data-worked-example={isWorked ? "current" : "changed"}>
        <Badge size="xs" variant="light" tt="none" color={isWorked ? "teal" : "gray"}>
          {isWorked ? "Worked example" : "Entered values"}
        </Badge>
        {!isWorked && (
          <>
            <Text size="xs" c="dimmed">The opening sentence of the page is the worked example at
              {" "}{EXAMPLE_STATES[0].TC} °C and {EXAMPLE_STATES[0].RHpct} %.</Text>
            <Button size="compact-xs" variant="default" data-action="reset-worked-example"
              onClick={() => { setStTC(EXAMPLE_STATES[0].TC); setStRH(EXAMPLE_STATES[0].RHpct); setSeedY(null); setP(EXAMPLE_P); }}>
              Reset to the worked example
            </Button>
          </>
        )}
      </Group>
      {/* The values first: on a laptop screen they stand beside the chart's top, their mark under them. */}
      <Table fz="xs" mt={4} mb={4} verticalSpacing={2} horizontalSpacing={4} data-state-readout="">
        <Table.Tbody>
          {readRows.map(([name, value, unit]) => (
            <Table.Tr key={name}>
              <Table.Td>{name}</Table.Td>
              <Table.Td ff="monospace" ta="right"
                {...(name === "dew point" ? { "data-testid": "psychro-dew" } : {})}>{value}</Table.Td>
              <Table.Td>{unit}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      <OriginMark of="engine" run={run} />
      {seed.state && (
        <Text size="xs" c="dimmed" mt={4} data-testid="psychro-seeded">
          State of {seed.state.label ?? "the stream"} as the run printed it: {fx(seed.state.TC, 1)} °C, humidity ratio {fx(seed.state.Y, 5)} kg/kg dry gas
          at {pa(P)} Pa.
        </Text>
      )}
      {second && (
        <Box mt={4} data-testid="psychro-outlet-readout">
          <Text size="xs" fw={600}>
            End of the path, {second.label ?? "outlet"}: {fx(second.TC, 1)} °C, {fx(second.Y, 5)} kg/kg
          </Text>
          <Text size="xs" c="dimmed">
            relative humidity {fx(out2.diags?.["state_RH_pct"], 1)} %, dew point {fx(out2.diags?.["state_dewPoint_C"], 1)} °C,
            enthalpy {fx(out2.diags?.["state_enthalpy_kJperKgDry"], 1)} kJ/kg dry gas (the engine's, same operation).
          </Text>
        </Box>
      )}
      <Text size="xs" c="dimmed" mt={4} data-testid="psychro-gloss">
        The state diagnostics of the psychrometricChart operation.  Enthalpy datum: carrier gas and liquid
        condensable at 0 °C.  Each quantity is defined in the section of its name.
      </Text>
    </Box>
  );

  // ONE plot pane, wherever the page puts it — the layout moves chrome around
  // the chart, never a second copy of it.
  const plotPane = (
    <Box style={{ minWidth: 0, height: 520, position: "relative" }}>
      {csv ? (
        <PsychroPlot csv={csv} yMax={yMax} unit="degC" {...(path ? { path } : {})} />
      ) : (
        <Box style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
          {busy
            ? <Group gap={8}><Loader size="sm" /><Text size="sm" c="dimmed">computing the chart…</Text></Group>
            : <Text size="sm" c="dimmed" ta="center" maw={460}>
                Psychrometric chart at P — humidity ratio Y vs dry-bulb T for
                the carrier + condensable pair, fully computed by the engine.
              </Text>}
        </Box>
      )}
    </Box>
  );

  const setupRail = (
      <>
        <KnobField label="State point: dry bulb (°C) / relative humidity (%)">
          <Group gap={4} wrap="nowrap" data-testid="psychro-state-inputs">
            <NumberInput size="xs" value={stTC} style={{ flex: 1, minWidth: 0 }}
              aria-label="state point dry bulb (°C)"
              onChange={(v) => setStTC(num(v, stTC))} />
            <NumberInput size="xs" value={stRH} min={1} max={100} style={{ flex: 1, minWidth: 0 }}
              aria-label="state point relative humidity (%)"
              onChange={(v) => { setSeedY(null); setStRH(num(v, stRH)); }} />
          </Group>
        </KnobField>
        {stateReadout}
        <KnobField label="carrier gas">
          <Select size="xs" searchable data={carrierNames} value={carrier} w="100%"
            onChange={(v) => setCarrier(v ?? carrier)} allowDeselect={false} />
        </KnobField>
        <KnobField label="condensable">
          <Select size="xs" searchable data={condensableNames} value={condensable} w="100%"
            onChange={(v) => setCondensable(v ?? condensable)} allowDeselect={false} />
        </KnobField>
        <KnobNumber label={`P (${pressureLabel(Pu)})`} value={paToDisplay(P, Pu)}
          onChange={(v) => setP(parsePressure(v, Pu))} />
        <KnobNumber label="T from (°C)" step={5}
          value={Number((tFrom - 273.15).toFixed(1))}
          onChange={(v) => setTFrom(parseTemperature(v, "degC"))} />
        <KnobNumber label="T to (°C)" step={5}
          value={Number((tTo - 273.15).toFixed(1))}
          onChange={(v) => setTTo(parseTemperature(v, "degC"))} />
        <KnobField label="RH % — from / to / step">
          <Group gap={4} wrap="nowrap">
            <NumberInput size="xs" value={rhFrom} min={0} max={99} style={{ flex: 1, minWidth: 0 }}
              onChange={(v) => setRhFrom(num(v, rhFrom))} />
            <NumberInput size="xs" value={rhTo} min={1} max={100} style={{ flex: 1, minWidth: 0 }}
              onChange={(v) => setRhTo(num(v, rhTo))} />
            <NumberInput size="xs" value={rhStep} min={1} max={50} style={{ flex: 1, minWidth: 0 }}
              onChange={(v) => setRhStep(num(v, rhStep))} />
          </Group>
        </KnobField>
        <KnobNumber label="ΔT between saturation anchor lines (°C)" value={wbStep}
          min={5} max={50} step={5} onChange={setWbStep} />
        <KnobNumber label="Y max, kg/kg (0 = auto)" value={yMax} min={0} step={0.05}
          decimals={3} onChange={setYMax} />
        {busy && (
          <Group gap={6} wrap="nowrap">
            <Loader size="xs" /><Text size="xs" c="dimmed">computing…</Text>
          </Group>
        )}
      </>
  );

  //  THE CHART AND ITS CONTROLS, the first thing after the opening paragraph.
  //  In the DOM the chart comes first, so on a narrow screen it is above its
  //  controls; on a wide one the controls stand to its left (row-reverse).
  const chartBench = (
    <Flex direction={{ base: "column", sm: "row-reverse" }} gap={14} align="flex-start" data-chart-bench="">
      <Box w="100%" style={{ flex: "1 1 auto", minWidth: 0 }}>
        <Text size="sm" data-chart-caption="">
          System: {carrier} and {condensable}.  Total pressure: {paToDisplay(P, Pu)} {pressureLabel(Pu)}.
          {" "}Abscissa: dry-bulb temperature, °C.  Ordinate: humidity ratio Y, kg of vapour per kg of dry gas.
        </Text>
        {plotPane}
        <OriginMark of={["engine", "assumption"]} run={run}
          set={["the system, the pressure, the temperature range and the state point"]}
          note="every curve of the chart is a choupoProps run in this browser" />
      </Box>
      <Stack gap={8} w={{ base: "100%", sm: 270 }} style={{ flexShrink: 0 }}>
        {setupRail}
        <OriginMark of="assumption" set={["the state point, the system, P and the ranges of the chart"]} />
      </Stack>
    </Flex>
  );

  // ---- Example 1: the two airs, the engine's Y and the hand calculation ------
  const hand = EXAMPLE_STATES.map((st, i) => {
    const ysat = exDiags[i]?.["Y_sat_first"];
    return exRatio !== null && ysat !== undefined
      ? handHumidity({ P: EXAMPLE_P, ratio: exRatio, ysat, rhPct: st.RHpct }) : null;
  });
  const richer = richerState(yA, yB);
  const exampleTwoAirs = (
    <Example n={1} title="Humidity ratio of two air states">
      <Text size="sm">
        Air at {EXAMPLE_STATES[0].TC} °C and {EXAMPLE_STATES[0].RHpct} % relative humidity is compared with air
        at {EXAMPLE_STATES[1].TC} °C and {EXAMPLE_STATES[1].RHpct} %, both at {pa(EXAMPLE_P)} Pa.  The engine
        evaluates each state.  The hand calculation beside it starts from the saturation humidity the engine
        reports at the same temperature: the engine does not publish the saturation pressure, which is
        recovered by inverting the definition of Y.
      </Text>
      <OriginMark of="engine" run={exRun}
        note="Y_sat(T) and Y of each state: the diagnostics Y_sat_first and state_Y of one run per state" />
      <OriginMark of="reference"
        note={`molar masses read from the component records the engine loads: water ${mWater ?? "…"} g/mol, air ${mAir ?? "…"} g/mol; M_v/M_c = ${fx(exRatio, 5)}`} />
      <OriginMark of="page" arithmetic="P_sat = P·Y_sat/(M_v/M_c + Y_sat);  p_v = φ·P_sat;  Y = (M_v/M_c)·p_v/(P − p_v)"
        note="the three columns by hand: P_sat = P·Y_sat/(M_v/M_c + Y_sat), p_v = φ·P_sat, Y = (M_v/M_c)·p_v/(P − p_v)" />
      <Table.ScrollContainer minWidth={520}>
        <Table withTableBorder withColumnBorders fz="xs" data-two-states="">
          <Table.Thead><Table.Tr>
            <Table.Th>state</Table.Th><Table.Th>Y_sat(T), engine</Table.Th>
            <Table.Th>P_sat, Pa</Table.Th><Table.Th>p_v, Pa</Table.Th>
            <Table.Th>Y by hand, kg/kg</Table.Th><Table.Th>Y, engine, kg/kg</Table.Th>
            <Table.Th>dew point, engine, °C</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {EXAMPLE_STATES.map((st, i) => (
              <Table.Tr key={st.TC}>
                <Table.Td>{st.TC} °C, {st.RHpct} %</Table.Td>
                <Table.Td>{fx(exDiags[i]?.["Y_sat_first"], 5)}</Table.Td>
                <Table.Td>{fx(hand[i]?.psat, 0)}</Table.Td>
                <Table.Td>{fx(hand[i]?.pv, 0)}</Table.Td>
                <Table.Td>{fx(hand[i]?.Y, 5)}</Table.Td>
                <Table.Td>{fx(exDiags[i]?.["state_Y"], 5)}</Table.Td>
                <Table.Td>{fx(exDiags[i]?.["state_dewPoint_C"], 1)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      {hand[0] && exRatio !== null && (
        <Text size="xs" ff="monospace" data-hand-calculation="">
          First state: P_sat = {EXAMPLE_P} × {fx(exDiags[0]?.["Y_sat_first"], 5)} / ({fx(exRatio, 5)} + {fx(exDiags[0]?.["Y_sat_first"], 5)})
          {" "}= {fx(hand[0].psat, 0)} Pa;  p_v = {fx(EXAMPLE_STATES[0].RHpct / 100, 2)} × {fx(hand[0].psat, 0)}
          {" "}= {fx(hand[0].pv, 0)} Pa;  Y = {fx(exRatio, 5)} × {fx(hand[0].pv, 0)} / ({EXAMPLE_P} − {fx(hand[0].pv, 0)})
          {" "}= {fx(hand[0].Y, 5)} kg/kg dry air.
        </Text>
      )}
      {richer !== null && yA !== null && yB !== null && (
        <Text size="sm" data-two-states-result="">
          {richer === 2
            ? "Per kilogram of dry air the two airs hold the same mass of vapour, to within 5 %."
            : (() => {
              const W = EXAMPLE_STATES[richer]!, L = EXAMPLE_STATES[1 - richer]!;
              const times = richer === 0 ? yA / yB : yB / yA;
              return `Per kilogram of dry air, the air at ${W.TC} °C and ${W.RHpct} % holds ${times.toFixed(2)} times the `
                + `vapour of the air at ${L.TC} °C and ${L.RHpct} %${W.RHpct < L.RHpct ? ", although its relative humidity is the lower" : ""}.`;
            })()}
          {" "}Relative humidity compares a state with saturation at its own temperature; the humidity ratio
          measures the vapour content.
        </Text>
      )}
    </Example>
  );

  // ---- Example 2: the dew point of the reader's state point ------------------
  const stY = d["state_Y"], stDew = d["state_dewPoint_C"], stT = d["state_T_C"];
  const pvState = ratio !== null && stY !== undefined ? partialPressure(P, ratio, stY) : null;
  const exampleDew = (
    <Example n={2} title="Dew point of the state point">
      <OriginMark of={["engine", "assumption"]} run={run} set={["the state point of the chart"]} />
      <OriginMark of="page" arithmetic="p_v = P·Y/(M_v/M_c + Y); the depression of the dew point is a subtraction"
        note="p_v by the inverse of the definition of Y; M_v/M_c from the two component records" />
      <Text size="sm">
        For the state point of the chart, {fx(stT, 1)} °C and {fx(d["state_RH_pct"], 0)} % at a total pressure of {pa(P)} Pa,
        the engine reports Y = {fx(stY, 5)} kg/kg dry gas.  Inverting the definition,
        p_v = P·Y/(M_v/M_c + Y) = {pa(P)} × {fx(stY, 5)} / ({fx(ratio, 5)} + {fx(stY, 5)}) = {fx(pvState, 0)} Pa.
        The engine's dew point is {fx(stDew, 1)} °C,
        {" "}{fx(stT !== undefined && stDew !== undefined ? stT - stDew : null, 1)} K below the dry-bulb temperature:
        the saturation pressure of the condensable at that temperature is this p_v.  Heating or cooling the gas
        at constant Y and P leaves the dew point where it is.
      </Text>
    </Example>
  );

  // ---- Example 3: the wet bulb against adiabatic saturation, and Le ----------
  //  The engine publishes the Lewis number of the LAST wet-bulb line it drew
  //  (`Lewis_last`, at that line's anchor), not the one of the state point.
  const tAs = d["state_adiabaticSat_C"], tWb = d["state_wetBulb_C"], le = d["Lewis_last"];
  const le23 = le !== undefined && Number.isFinite(le) ? Math.pow(le, 2 / 3) : null;
  const gap = tAs !== undefined && tWb !== undefined ? tWb - tAs : null;
  const exampleLewis = (
    <Example n={3} title="Wet bulb, adiabatic saturation and the Lewis number of the pair">
      <OriginMark of={["engine", "assumption"]} run={run} set={["the system and the state point of the chart"]} />
      <OriginMark of="page" arithmetic="the difference of the two temperatures; Le to the power 2/3"
        note="the difference of the two temperatures and Le^(2/3) are the page's arithmetic" />
      <Text size="sm" data-lewis-example="">
        For the state point of the chart the engine reports an adiabatic-saturation temperature of {fx(tAs, 1)} °C
        and a wet-bulb temperature of {fx(tWb, 1)} °C
        {gap === null ? "." : Math.abs(gap) < 0.005
          ? ": the two are equal to a hundredth of a kelvin."
          : `: the wet bulb is ${Math.abs(gap).toFixed(2)} K ${gap < 0 ? "below" : "above"} the adiabatic-saturation temperature.`}
      </Text>
      {le23 !== null ? (
        <Text size="sm">
          The Lewis number the engine publishes is that of the last wet-bulb line drawn, evaluated at the anchor
          temperature of that line and not at the state point:{" "}
          <Text span ff="monospace">Le = {le!.toFixed(4)}</Text>, hence Le^(2/3) = {le23.toFixed(4)}.  The slope of
          each dotted line is that fraction of the slope of the dashed line from the same anchor, a difference
          of {Math.abs(1 - le23) * 100 < 1 ? "less than one per cent" : `${(Math.abs(1 - le23) * 100).toFixed(1)} %`}:
          the whole distance between the two families on the chart.  Another carrier or condensable in the
          controls gives another Le.
        </Text>
      ) : (
        <Text size="sm" c="dimmed">
          The Lewis number of the pair appears here when the engine has drawn a wet-bulb line.
        </Text>
      )}
    </Example>
  );

  const enthalpyLine = (
    <Box p="xs" data-card="state-enthalpy" style={CARD}>
      <OriginMark of={["engine", "assumption"]} run={run} set={["the state point of the chart"]} />
      <Text size="sm">
        For the state point of the chart, {fx(stT, 1)} °C and {fx(d["state_RH_pct"], 0)} %, the engine reports
        h = {fx(d["state_enthalpy_kJperKgDry"], 1)} kJ/kg dry gas.
      </Text>
    </Box>
  );

  // ---- Example 4: two intakes heated to one temperature (a RECORDED run) -----
  const recording = recorded !== undefined ? recorded : loadChartDecision();
  const ex4 = recording ? buildChartExample(recording) : null;
  const g4 = (v: number): string => String(Number(v.toPrecision(4)));
  const exampleIntakes = (
    <Example n={4} title="Two intakes heated to one dryer temperature">
      {recording && ex4 ? (
        <>
          <Text size="sm">
            A heater takes its intake from one of two air streams and brings it
            to {g4(ex4.dryerT_C)} °C, adding no vapour.  The states below are the engine's, for air and water
            at {pa(EXAMPLE_P)} Pa.
          </Text>
          <OriginMark of={["engine", "assumption"]}
            run={{ mode: "recorded", case: recording.case, commit: recording.engineCommit }}
            assumed="the two intakes and the dryer temperature" />
          <OriginMark of="page" arithmetic="wet-bulb depression = dry-bulb temperature − wet-bulb temperature"
            note="the wet-bulb depression is the page's subtraction of two recorded temperatures" />
          <Table.ScrollContainer minWidth={520}>
            <Table withTableBorder withColumnBorders fz="xs" data-two-intakes="">
              <Table.Thead><Table.Tr>
                <Table.Th>stream</Table.Th><Table.Th>intake</Table.Th><Table.Th>Y, kg/kg dry air</Table.Th>
                <Table.Th>heated: relative humidity, %</Table.Th><Table.Th>heated: wet bulb, °C</Table.Th>
                <Table.Th>heated: wet-bulb depression, K</Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                {ex4.rows.map((r) => (
                  <Table.Tr key={r.id}>
                    <Table.Td>{r.id}</Table.Td>
                    <Table.Td>{g4(r.intake.T_C)} °C, {g4(r.intake.RH_pct)} %</Table.Td>
                    <Table.Td>{g4(r.intake.Y)}</Table.Td>
                    <Table.Td>{g4(r.heated.RH_pct)}</Table.Td>
                    <Table.Td>{g4(r.heated.wetBulb_C)}</Table.Td>
                    <Table.Td>{g4(r.depression_K)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
          {ex4.sentences.map((t) => <Text key={t} size="sm">{t}</Text>)}
        </>
      ) : (
        <Text size="sm" c="dimmed" data-example-unrecorded="">
          This example is drawn from a recorded engine run, and the recording is absent from this build.
        </Text>
      )}
    </Example>
  );

  // ---- the chapter: one section per quantity, titled by it -------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: PSYCHRO_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The chart stands before its own text: its top is on the first screen.
    { id: "chart", title: PSYCHRO_STEPS[0]!.title,
      pieces: [bench(chartBench), { kind: "step", n: 1 }, bench(<HandOffFooter spec={spec} alerts={[]} />)] },
    section("humidity-ratio", 2),
    section("saturation", 3, bench(exampleTwoAirs)),
    section("dew-point", 4, bench(exampleDew)),
    section("adiabatic-saturation", 5),
    section("wet-bulb", 6, bench(exampleLewis)),
    section("enthalpy", 7, bench(enthalpyLine)),
    section("processes", 8, bench(exampleIntakes)),
    section("pressure", 9),
    section("systems", 10),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Psychrometrics",
    question: PSYCHRO_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Worked example: air and water at {pa(EXAMPLE_P)} Pa, {EXAMPLE_STATES[0].TC} °C and {EXAMPLE_STATES[0].RHpct} % relative
          humidity: Y = {fx(yA, 5)} kg of water per kg of dry air.
        </Text>
        <OriginMark of="engine" run={exRun} />
      </Group>
    ),
    steps: PSYCHRO_STEPS,
    quiz: PSYCHRO_QUIZ,
    limits: PSYCHRO_LIMITS,
    blocks,
  };
  return <LessonDocument tool="psychro" doc={doc} alerts={alerts} />;
}
