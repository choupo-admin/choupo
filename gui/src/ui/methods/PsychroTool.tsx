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
  PsychroTool -- "Moist gas, read as a map" (C535 slice S4, chapter "chart").
  Moved verbatim out of MethodsWorkspace.tsx; the page is now a LessonDoc drawn
  by the one renderer (lessonDocument.tsx).  The engine feed is unchanged:
  psychroSpec -> the psychrometricChart op, PsychroPlot only draws it.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import {
  Alert, Box, Group, Loader, NumberInput, Select, Stack, Table, Text, Title,
} from "@mantine/core";

import { HandOffFooter, useEngineCsv } from "./engineBench.js";
import { metaByName, type ComponentMeta } from "../../case/catalogue.js";
import type { ExploreSpec } from "../../case/exploreSynth.js";
import { psychroSpec } from "../../case/methodFeeds.js";
import {
  paToDisplay, parsePressure, parseTemperature,
  pressureLabel,
} from "../../state/displayUnits.js";
import { useStore } from "../../state/store.js";
import { PsychroPlot } from "../plotting/PsychroPlot.js";
import { KnobField, KnobNumber } from "./knobPanel.js";
import { buildChartDecision, loadChartDecision, type ChartDecisionRecord } from "./chartDecision.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { usePredictionCommit } from "./lessonPredict.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import {
  PREDICTION_STATES, PSYCHRO_LIMITS, PSYCHRO_PREDICTIONS, PSYCHRO_QUIZ, PSYCHRO_STEPS,
} from "./psychroLesson.js";

/** The case whose op the chart is: the page runs the same operation in the browser. */
export const CHART_CASE = "props/heat/psychro02_air_water";
/** Two humidity ratios within this fraction are the same (a tie, not an order). */
const TIE = 0.05;

/** The prediction's observed option from the two states' engine Y:
 *  0 = the first carries more, 1 = the second, 2 = the same; null while a run is missing. */
export function observedMoreWater(yA: number | null, yB: number | null): number | null {
  if (yA === null || yB === null) return null;
  if (Math.abs(yA - yB) <= TIE * Math.max(yA, yB)) return 2;
  return yA > yB ? 0 : 1;
}

// ---- Psychrometric chart ----------------------------------------------------
// The SAME engine feed the Explorer used (psychroSpec → the psychrometricChart
// engine op): carrier = lower-Tb of the pair, condensable = higher-Tb; the
// chart CSV arrives fully computed (saturation, RH, adiabatic-saturation and
// true wet-bulb via the Lewis number) and PsychroPlot only draws it.

export function PsychroTool({ catalogue, componentFiles, recorded }: {
  catalogue: ComponentMeta[];
  componentFiles: Record<string, string>;
  /** A decision recording (tests); the shipped JSON when omitted. */
  recorded?: ChartDecisionRecord | null;
}): JSX.Element {
  const committed = usePredictionCommit(PSYCHRO_PREDICTIONS[0].id);
  const ready = committed !== null;
  const prefs = useStore((s) => s.displayPrefs);
  const Pu = prefs.pressure;
  //  AIR IS THE DEFAULT CARRIER (walk-through 2026-12-01: a student wants the
  //  chart of air, and nitrogen reads 3.4 % high); nitrogen only when picked.
  //  Seeded from the Explorer's set (`?carrier=&condensable=`) when it brought one.
  const seed = useMemo(() => { try { return new URLSearchParams(window.location.search); } catch { return new URLSearchParams(); } }, []);
  const [carrier, setCarrier] = useState(seed.get("carrier") ?? "air");
  const [condensable, setCondensable] = useState(seed.get("condensable") ?? "water");
  //  THE CHART WORKS IN DEGREES CELSIUS whatever the units menu says: the
  //  engine's chart is in degC, and a student reads a dew point in degC.
  const [tFrom, setTFrom] = useState(273.15);    // K (shown as 0 degC)
  const [tTo, setTTo] = useState(373.15);        // K (shown as 100 degC)
  const [stTC, setStTC] = useState(30);          // state point: dry bulb, degC
  const [stRH, setStRH] = useState(50);          // state point: RH, %
  const [P, setP] = useState(101325);         // Pa
  const [rhFrom, setRhFrom] = useState(10);
  const [rhTo, setRhTo] = useState(90);
  const [rhStep, setRhStep] = useState(20);
  const [wbStep, setWbStep] = useState(10);   // °C between saturation anchor lines
  const [yMax, setYMax] = useState(0);        // kg/kg cap; 0 = auto

  const carrierNames = useMemo(
    () => catalogue.filter((m) => m.isPermanentGas).map((m) => m.name).sort(),
    [catalogue]);
  const condensableNames = useMemo(
    () => catalogue.filter((m) => m.vleAble && !m.isPermanentGas).map((m) => m.name).sort(),
    [catalogue]);

  const pairOk = carrier !== condensable
    && !!metaByName(carrier, catalogue) && !!metaByName(condensable, catalogue);
  const spec = useMemo<ExploreSpec | null>(() => pairOk && ready
    ? psychroSpec({
        pair: [carrier, condensable], catalogue, P,
        TminK: tFrom, TmaxK: tTo, gridN: 60,
        rhFrom, rhTo, rhStep, wbStepC: wbStep,
        state: { TC: stTC, RHpct: stRH },
        componentFiles: Object.keys(componentFiles).length > 0 ? componentFiles : undefined,
      })
    : null,
  [pairOk, ready, carrier, condensable, catalogue, P, tFrom, tTo, rhFrom, rhTo, rhStep, wbStep, stTC, stRH, componentFiles]);

  const { csv, err, busy, advisories, diags } = useEngineCsv(spec);

  //  THE PREDICTION'S TWO STATES: the same engine operation, air + water at one
  //  atmosphere, read at each state; nothing runs before the commit.
  const predSpecs = useMemo(() => PREDICTION_STATES.map((st) =>
    ready && !!metaByName("air", catalogue) && !!metaByName("water", catalogue)
      ? psychroSpec({
          pair: ["air", "water"], catalogue, P: 101325, TminK: 273.15, TmaxK: 373.15, gridN: 12,
          rhFrom: 50, rhTo: 50, rhStep: 50, wbStepC: 50, state: st,
          componentFiles: Object.keys(componentFiles).length > 0 ? componentFiles : undefined,
        })
      : null), [ready, catalogue, componentFiles]);
  const stA = useEngineCsv(predSpecs[0]!), stB = useEngineCsv(predSpecs[1]!);
  const yA = stA.busy ? null : stA.diags?.["state_Y"] ?? null;
  const yB = stB.busy ? null : stB.diags?.["state_Y"] ?? null;
  const observed = observedMoreWater(yA, yB);
  const run: EngineRun = {
    mode: "live", case: CHART_CASE, busy,
    responds: ["the pair, the range and the pressure", "your state point"],
    runKey: `${csv?.length ?? 0}:${stTC}:${stRH}:${P}:${carrier}`,
  };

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

  //  THE STATE-POINT READOUT: every number is the engine's (psychrometricChart
  //  `state` diagnostics: p_v = RH Psat, dew point by bisection of Psat, the
  //  adiabatic-saturation / true wet bulb, h on the 0 degC liquid datum).  The
  //  page only prints them.
  const stateReadout = diags && Number.isFinite(diags["state_dewPoint_C"] ?? NaN) ? (
    <Box data-testid="psychro-state-readout" p="xs"
      style={{ border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 }}>
      <Text size="xs" fw={600}>
        At {diags["state_T_C"]!.toFixed(1)} °C, {diags["state_RH_pct"]!.toFixed(0)} % RH
      </Text>
      <Text size="sm" ff="monospace">Y = {diags["state_Y"]!.toFixed(5)} kg/kg dry gas</Text>
      <Text size="sm" ff="monospace" data-testid="psychro-dew">
        dew point = {diags["state_dewPoint_C"]!.toFixed(1)} °C</Text>
      {Number.isFinite(diags["state_wetBulb_C"] ?? NaN) && (
        <Text size="sm" ff="monospace">wet bulb = {diags["state_wetBulb_C"]!.toFixed(1)} °C
          {Number.isFinite(diags["state_adiabaticSat_C"] ?? NaN)
            && ` (adiabatic saturation ${diags["state_adiabaticSat_C"]!.toFixed(1)} °C)`}</Text>
      )}
      {Number.isFinite(diags["state_enthalpy_kJperKgDry"] ?? NaN) && (
        <Text size="sm" ff="monospace">h = {diags["state_enthalpy_kJperKgDry"]!.toFixed(1)} kJ/kg dry gas
          <Text span size="xs" c="dimmed"> (0 °C liquid datum)</Text></Text>
      )}
      <Text size="xs" c="dimmed" mt={4} data-testid="psychro-gloss">
        Dew point: where cooling first makes liquid.  Wet bulb: what a wet wick in the stream reads.
        Adiabatic saturation: where the air lands if it evaporates liquid into itself until it is full
        (steps 2 and 3).  h: the heat the air carries per kilogram of dry gas, counted from liquid
        water at 0 °C.
      </Text>
    </Box>
  ) : (
    <Text size="xs" c="dimmed">State point: the engine reading appears here once the chart is computed.</Text>
  );

  // ONE plot pane, wherever the page puts it — the layout moves chrome around
  // the chart, never a second copy of it.
  const plotPane = (
    <Box style={{ minWidth: 0, height: 520, position: "relative" }}>
      {csv ? (
        <PsychroPlot csv={csv} yMax={yMax} unit="degC" />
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
        <KnobField label="carrier gas">
          <Select size="xs" searchable data={carrierNames} value={carrier} w="100%"
            onChange={(v) => setCarrier(v ?? carrier)} allowDeselect={false} />
        </KnobField>
        <KnobField label="condensable">
          <Select size="xs" searchable data={condensableNames} value={condensable} w="100%"
            onChange={(v) => setCondensable(v ?? condensable)} allowDeselect={false} />
        </KnobField>
        <KnobNumber label="T from (°C)" step={5}
          value={Number((tFrom - 273.15).toFixed(1))}
          onChange={(v) => setTFrom(parseTemperature(v, "degC"))} />
        <KnobNumber label="T to (°C)" step={5}
          value={Number((tTo - 273.15).toFixed(1))}
          onChange={(v) => setTTo(parseTemperature(v, "degC"))} />
        <KnobNumber label={`P (${pressureLabel(Pu)})`} value={paToDisplay(P, Pu)}
          onChange={(v) => setP(parsePressure(v, Pu))} />
        <KnobField label="RH % — from / to / step">
          <Group gap={4} wrap="nowrap">
            <NumberInput size="xs" value={rhFrom} min={0} max={99} style={{ flex: 1, minWidth: 0 }}
              onChange={(v) => setRhFrom(num(v, rhFrom))} />
            <NumberInput size="xs" value={rhTo} min={1} max={99} style={{ flex: 1, minWidth: 0 }}
              onChange={(v) => setRhTo(num(v, rhTo))} />
            <NumberInput size="xs" value={rhStep} min={1} max={50} style={{ flex: 1, minWidth: 0 }}
              onChange={(v) => setRhStep(num(v, rhStep))} />
          </Group>
        </KnobField>
        <KnobField label="YOUR STATE POINT — dry bulb (°C) / RH (%)">
          <Group gap={4} wrap="nowrap" data-testid="psychro-state-inputs">
            <NumberInput size="xs" value={stTC} style={{ flex: 1, minWidth: 0 }}
              aria-label="state point dry bulb (°C)"
              onChange={(v) => setStTC(num(v, stTC))} />
            <NumberInput size="xs" value={stRH} min={1} max={99} style={{ flex: 1, minWidth: 0 }}
              aria-label="state point relative humidity (%)"
              onChange={(v) => setStRH(num(v, stRH))} />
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

  // THE LE READOUT, a card of step 3 (it is the number that separates the two
  // temperatures that step defines), so it sits right after that step.
  const leCard = (
    <Box>
      <Title order={5}>Read the Lewis number of the pair on the chart</Title>
      <Text size="sm" mt={4}>
        Change the pair above: a pair whose Lewis number (the ratio of how fast heat
        spreads in the gas to how fast vapour does) is far from one pulls
        the two families — dashed (adiabatic saturation) and dotted (true wet
        bulb) — visibly apart.
      </Text>
      {/*  THE NUMBER THAT SEPARATES THE TWO FAMILIES, on screen.  The engine
           has always published it; a reader who sees a gap between the
           dashed and dotted lines needs the value that produced it.  */}
      {diags && Number.isFinite(diags["Lewis_last"]) && (
        <Text size="sm" mt={6}>
          For the pair on the chart right now, the engine reports{" "}
          <Text span ff="monospace">Le = {diags["Lewis_last"]!.toFixed(4)}
          </Text>.  Read it against the “Le ≈ 1” of the textbooks: at{" "}
          {diags["Lewis_last"]!.toFixed(2)} the engine scales the wet-bulb
          slope by Le^(2/3) (the Chilton-Colburn rule: the engineering relation between heat and mass transfer at a wick), so the two slopes differ by
          about {Math.abs(1 - Math.pow(diags["Lewis_last"]!, 2 / 3)) * 100 < 1
            ? "less than a per cent"
            : `${(Math.abs(1 - Math.pow(diags["Lewis_last"]!, 2 / 3)) * 100).toFixed(1)} %`}
          {" "}— which is the whole distance between the adiabatic-saturation
          family and the true wet-bulb family you are looking at.
        </Text>
      )}
    </Box>
  );

  // ---- the chapter, as blocks -----------------------------------------------
  const waits: Piece[] = [{ kind: "bench", node: (
    <Text size="sm" c="dimmed" data-waits-for-prediction="">
      This part draws once the prediction is committed.</Text>) }];
  const gate = (pieces: Piece[]): Piece[] => (ready ? pieces : waits);

  const twoStates = (
    <Box p="xs" data-card="two-states"
      style={{ border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 }}>
      <Title order={5}>The two airs you compared</Title>
      <OriginMark of="engine" run={{ mode: "live", case: CHART_CASE, busy: stA.busy || stB.busy,
        runKey: `${yA}:${yB}` }}
        note="the humidity ratio Y of each state, read by the engine's psychrometric-chart operation" />
      <Table withTableBorder withColumnBorders fz="xs" mt={4} data-two-states="">
        <Table.Thead><Table.Tr>
          <Table.Th>air</Table.Th><Table.Th>Y, kg/kg dry air</Table.Th>
          <Table.Th>dew point, °C</Table.Th><Table.Th>wet bulb, °C</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {([stA, stB] as const).map((st, i) => (
            <Table.Tr key={i}>
              <Table.Td>{PREDICTION_STATES[i]!.TC} °C, {PREDICTION_STATES[i]!.RHpct} % RH</Table.Td>
              <Table.Td>{st.diags?.["state_Y"] !== undefined ? st.diags["state_Y"]!.toFixed(5) : "…"}</Table.Td>
              <Table.Td>{st.diags?.["state_dewPoint_C"] !== undefined ? st.diags["state_dewPoint_C"]!.toFixed(1) : "…"}</Table.Td>
              <Table.Td>{st.diags?.["state_wetBulb_C"] !== undefined ? st.diags["state_wetBulb_C"]!.toFixed(1) : "…"}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Box>
  );

  const readBench = (
    <>
      {twoStates}
      <Box mt={10}>
        <Title order={5}>Now read one</Title>
        <Text size="sm" mt={4}>
          The engine computes the whole chart at your pressure: the saturation ceiling, the
          relative-humidity family, the adiabatic-saturation lines (where the air lands if it
          evaporates liquid into itself until it is full, step 3) and, where the transport data allow
          it, the true wet-bulb lines beside them (what a wet wick reads, step 3).  The default pair,
          air with water, gives a chart of the printed shape; pick nitrogen and every humidity ratio
          moves up by about 3.4 %, the ratio of the two molar masses.
        </Text>
      </Box>
      <Box style={{ display: "grid", gap: 14, marginTop: 14,
        gridTemplateColumns: "minmax(220px, 260px) 1fr" }}>
        <Stack gap={8}>
          <OriginMark of="assumption" set={["the pair, the T range and P you choose"]}
            note="the pair, the T range and P you choose" />
          {setupRail}
        </Stack>
        <Box style={{ minWidth: 0 }}>
          <OriginMark of={["engine", "assumption"]} run={run}
            set={["the pair, the range, the pressure and your state point"]}
            note="every line of the chart, and Le, is a choupoProps run in this browser" />
          {stateReadout}
          {plotPane}
        </Box>
      </Box>
    </>
  );

  const decision = recorded !== undefined ? recorded : loadChartDecision();
  const built = decision ? buildChartDecision(decision) : null;

  const blocks: LessonBlock[] = [
    { id: "water", anchor: "question", title: "How much water is in the air?",
      pieces: [{ kind: "step", n: 1 }] },
    { id: "predict", anchor: "act", title: "Predict first",
      pieces: [{ kind: "predict", id: PSYCHRO_PREDICTIONS[0].id, children: null }] },
    { id: "read", anchor: "act", title: "Read both off the chart",
      pieces: gate([{ kind: "bench", node: readBench }, { kind: "bench", node: <HandOffFooter spec={spec} alerts={[]} /> }]) },
    { id: "made", anchor: "explain", title: "What the chart is made of",
      pieces: gate([{ kind: "step", n: 2 }, { kind: "step", n: 3 },
        { kind: "bench", node: leCard }, { kind: "step", n: 4 }]) },
    { id: "pressure", anchor: "diagnose", title: "One chart, one pressure",
      pieces: gate([{ kind: "step", n: 5 }]) },
    { id: "check", anchor: "check", title: "Check",
      pieces: gate([{ kind: "check", ids: PSYCHRO_QUIZ.map((q) => q.id) }]) },
    { id: "decide", anchor: "check", title: "Decide",
      pieces: !ready ? [] : built
        ? [{ kind: "bench", node: (
          <Box p="xs" data-card="stored-decision"
            style={{ border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 }}>
            <Title order={5}>Two intake days, one heater</Title>
            <OriginMark of={["engine", "assumption"]}
              run={{ mode: "recorded", case: decision!.case, commit: decision!.engineCommit }}
              assumed="the two days' air and the dryer's temperature" />
          </Box>) }, { kind: "check", ids: ["decide"] }]
        : [{ kind: "bench", node: <Text size="sm" c="dimmed" data-decision-disabled="">
            This decision waits for its recorded run, which has not been recorded yet.</Text> }] },
  ];

  const doc: LessonDoc = {
    title: "Moist gas, read as a map",
    lead: {
      orient: "One picture holds how much water air carries and how warm it is.  You predict which of "
        + "two airs carries more, then read both off the chart the engine draws.",
      conclusionAt: "made",
    },
    question: "A dryer blows heated air over a wet product, and a cooling coil "
      + "chills air to pull water out of it.  Take the air for drier than it "
      + "is and the dryer is too small and the product stays damp; take it "
      + "for wetter and you pay to heat air for nothing.  One picture, the "
      + "psychrometric chart, holds both the water the air carries and its "
      + "temperature, and it is the door to the drying chapters that follow.  "
      + "How do you read, from that picture, how humid a gas is and what "
      + "heating, cooling or wetting it will do to it?",
    steps: PSYCHRO_STEPS,
    quiz: PSYCHRO_QUIZ,
    limits: PSYCHRO_LIMITS,
    blocks,
    predictions: PSYCHRO_PREDICTIONS.map((pr) => ({
      id: pr.id, q: pr.q, options: pr.options, why: pr.why, observed,
      failed: stA.busy || stB.busy ? null : stA.err ?? stB.err ?? null,
    })),
  };
  //  Nothing of the checks (or the stored decision) is drawn before the commit.
  const shown: LessonDoc = ready ? { ...doc, quiz: built ? [...PSYCHRO_QUIZ, built] : PSYCHRO_QUIZ } : { ...doc, quiz: [] };
  return <LessonDocument tool="psychro" doc={shown} alerts={alerts} />;
}
