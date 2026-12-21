/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  FaultDiagnosisTool -- "Fault detection and diagnosis" (DEV.md 4c C464, C535):
  a handbook chapter of the subject, drawn by LessonDocument.

  NO ENGINE IS RUN.  Every number is computed in the chapter's own code
  (faultDiagnosisMath.ts, faultSignals.ts, faultChallenge.ts) from assumptions
  it declares and marks; the plants are toys and the chapter says so beside
  its first figure.  The chapter is one section per method, a worked example
  where its quantity is defined, the generated exercises (a hidden fault to be
  named), the problems, and the limits.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";

import {
  Alert, Box, Button, Checkbox, Group, NumberInput, Radio, Stack, Table, Text, Title,
} from "@mantine/core";

import { TraceChart, type TraceSeries } from "./FaultCharts.js";
import { FaultDiagram } from "./FaultDiagrams.js";
import {
  AlarmFigure, ChartFigure, HumidistatFigure, HumidityFigure, HxFigure, PumpFigure,
  ReconcileFigure, RoomFigure, SensorFigure, SeparateFigure, SignatureFigure, TankFigure,
} from "./FaultFigures.js";
import {
  diagnose, EVIDENCE, FAULT_LABEL, grade, makeChallenge, type Challenge, type FaultKind,
} from "./faultChallenge.js";
import { SATURATION_WITNESS } from "../../case/waterSaturation.js";
import {
  absoluteHumidity, arl, chi2Quantile, HX_TOY, hxOutlets, lmtd, mean, psatWater, pumpPoint,
  pumpResidual, reconcile, shewhartExceed, SPLITTER_A, STORY_SENSORS, STORY_TANK, tankStops,
  tankTrace, valveForSameFlow,
} from "./faultDiagnosisMath.js";
import {
  FAULT_DIAGNOSIS_LIMITS, FAULT_DIAGNOSIS_QUIZ, FAULT_DIAGNOSIS_STEPS, FD_OPENING,
} from "./faultDiagnosisLesson.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

/** The seeds of the numbered exercises, easy to hard; tests/faultDiagnosis
 *  pins the fault each one hides.  Any other seed can be typed. */
export const CHALLENGE_SEEDS: readonly number[] = [6, 7, 2, 1, 15, 3, 4, 14];

const fx = (v: number, d: number): string => (Number.isFinite(v) ? v.toFixed(d) : "n/a");

/** A figure: its origin said first (computed here, from the chapter's own
 *  assumptions), then the figure. */
function Fig({ note, children }: { note: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box mt="xs" mb="md">
      <OriginMark of={["page", "assumption"]} note={note} />
      {children}
    </Box>
  );
}

const NOTE_TOY = "computed in this chapter from the toy's declared numbers; every size is an assumption";

/** A worked example: headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={{ border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 }}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

// ---- the worked examples (the chapter's arithmetic, from faultDiagnosisMath) ---------------------

function ExampleStops(): JSX.Element {
  const s = tankStops(STORY_TANK.tankL, STORY_TANK.loadLPerDay, STORY_TANK.pumpLPerH);
  const arithmetic = `t_period = V/m = ${STORY_TANK.tankL} L / (${STORY_TANK.loadLPerDay} L/day / 24 h/day) = ${fx(s.periodH, 2)} h;  `
    + `t_stop = V/q = ${STORY_TANK.tankL} L / ${STORY_TANK.pumpLPerH} L/h = ${fx(s.stopMin, 1)} min`;
  return (
    <Example n={1} title="Period and stop length of the full-tank explanation">
      <OriginMark of={["page", "assumption"]} arithmetic={arithmetic} />
      <Text size="sm" data-example-arithmetic="">
        A tank of {STORY_TANK.tankL} L filled by a moisture load of {STORY_TANK.loadLPerDay} L/day and emptied by a pump
        at {STORY_TANK.pumpLPerH} L/h stops the unit every <b>{fx(s.periodH, 2)} h</b> for <b>{fx(s.stopMin, 1)} min</b>. A
        timer set to the same period predicts the same period and an unrelated stop length.
      </Text>
    </Example>
  );
}

function ExampleAbsolute(): JSX.Element {
  const [a, b] = STORY_SENSORS;
  const ahA = absoluteHumidity(a.T, a.rhPct / 100);
  const ahB = absoluteHumidity(b.T, b.rhPct / 100);
  const arithmetic = `rho_v = phi p_sat(T) / (R_s (T + 273.15));  p_sat(${a.T} C) = ${fx(psatWater(a.T), 1)} Pa, p_sat(${b.T} C) = ${fx(psatWater(b.T), 1)} Pa`;
  return (
    <Example n={2} title="Two sensors at different temperatures, compared as absolute humidity">
      <OriginMark of={["engine", "page", "assumption"]} arithmetic={arithmetic}
        run={{ mode: "recorded", case: SATURATION_WITNESS, commit: "recorded rows" }}
        note="p_sat at each sensor's temperature is the engine's recorded row (steam tables); the vapour density from it, as an ideal gas, is the page's" />
      <Text size="sm" data-example-arithmetic="">
        Sensor A reads {a.T} C and {a.rhPct} %, sensor B {b.T} C and {b.rhPct} %: {a.rhPct - b.rhPct} points apart. The
        absolute humidities are <b>{fx(ahA, 2)}</b> and <b>{fx(ahB, 2)} g/m3</b>, a difference of {fx(Math.abs(ahA - ahB), 2)} g/m3.
      </Text>
    </Example>
  );
}

function ExampleTank(): JSX.Element {
  const tr = useMemo(() => tankTrace({ hours: 24, n: 240, flow: 10, area: 20, biasIn: 0, biasOut: -1, noiseF: 0.15, noiseL: 0.002, seed: 11 }), []);
  const m = mean(tr.blockR);
  return (
    <Example n={3} title="Balance residual of a tank at constant level">
      <OriginMark of={["page", "assumption"]} arithmetic="r = Vin − Vout − A dh/dt, per block of 2.4 h; the level slope is the fitted slope of the block" />
      <Text size="sm" data-example-arithmetic="">
        With the inlet meter at 10 m3/h, the outlet meter reading 1 m3/h low and a constant level, the residual averages{" "}
        <b>{fx(m, 2)} m3/h</b> over the {tr.blockR.length} blocks of a day: the pair of meters differs by 1 m3/h, and the residual does not name the meter.
      </Text>
    </Example>
  );
}

function ExampleExchanger(): JSX.Element {
  const o = hxOutlets(HX_TOY.UA0);
  const dtlm = lmtd(HX_TOY.ThIn, o.ThOut, HX_TOY.TcIn, o.TcOut);
  const arithmetic = `ε-NTU outlets for UA = ${HX_TOY.UA0} kW/K, C_h = ${HX_TOY.Ch} kW/K, C_c = ${HX_TOY.Cc} kW/K; `
    + `ΔT1 = ${fx(HX_TOY.ThIn - o.TcOut, 2)} K, ΔT2 = ${fx(o.ThOut - HX_TOY.TcIn, 2)} K; UA = Q/ΔT_lm`;
  return (
    <Example n={4} title="Conductance recovered from the temperatures of a healthy exchanger">
      <OriginMark of={["page", "assumption"]} arithmetic={arithmetic} />
      <Text size="sm" data-example-arithmetic="">
        Hot stream in at {HX_TOY.ThIn} C, cold stream in at {HX_TOY.TcIn} C: the outlets are {fx(o.ThOut, 2)} C and {fx(o.TcOut, 2)} C,
        the duty {fx(o.Q, 2)} kW and the log-mean difference {fx(dtlm, 2)} K, so UA = <b>{fx(o.Q / dtlm, 2)} kW/K</b>, the value
        the toy was built with.
      </Text>
    </Example>
  );
}

function ExamplePump(): JSX.Element {
  const wear = 0.1;
  const w = pumpPoint(wear, 1);
  const vSame = valveForSameFlow(wear);
  const h = pumpPoint(0, vSame);
  return (
    <Example n={5} title="A worn pump and a throttled healthy pump at the same flow">
      <OriginMark of={["page", "assumption"]} arithmetic="r_H = H_meas − (H0 − k_p Q²); toy curve H0 = 40 m, k_p = 0.0015 m/(m3/h)²" />
      <Text size="sm" data-example-arithmetic="">
        A pump that lost {fx(100 * wear, 0)} % of its shut-off head delivers {fx(w.Q, 1)} m3/h at {fx(w.H, 1)} m: residual{" "}
        <b>{fx(pumpResidual(wear, 1), 2)} m</b>. A healthy pump with the piping friction raised {fx(vSame, 2)} times delivers{" "}
        {fx(h.Q, 1)} m3/h at {fx(h.H, 1)} m: residual <b>{fx(pumpResidual(0, vSame), 2)} m</b>.
      </Text>
    </Example>
  );
}

function ExampleReconcile(): JSX.Element {
  const y = [100, 62, 41];
  const sigma = [2, 2, 2];
  const rec = reconcile(SPLITTER_A, y, sigma);
  const crit = chi2Quantile(0.95, rec.dof);
  const arithmetic = `r = y1 − y2 − y3 = ${fx(rec.r[0]!, 1)} t/h;  σ_r² = 3 × 2² = 12 (t/h)²;  χ² = r²/σ_r² = ${fx(rec.chi2, 2)};  `
    + `x_i = y_i − a_i σ_i² r/σ_r²`;
  return (
    <Example n={6} title="Reconciliation of a splitter">
      <OriginMark of={["page", "assumption"]} arithmetic={arithmetic} />
      <Text size="sm" data-example-arithmetic="">
        The meters read {y.join(", ")} t/h, each with σ = 2 t/h. The residual is {fx(rec.r[0]!, 1)} t/h and the global statistic{" "}
        <b>{fx(rec.chi2, 2)}</b> stays below the 95 % limit {fx(crit, 2)} for one degree of freedom: accepted. The reconciled flows
        are {rec.x.map((v) => fx(v, 1)).join(", ")} t/h, which close the balance; the three measurement scores are all{" "}
        {fx(rec.z[0]!, 2)}, so the test names no meter.
      </Text>
    </Example>
  );
}

function ExampleArl(): JSX.Element {
  return (
    <Example n={7} title="Average run length of a three-sigma chart">
      <OriginMark of={["page", "reference"]} arithmetic="p = P(|z| > 3) from the chi-square law with one degree of freedom;  ARL = 1/p" />
      <Text size="sm" data-example-arithmetic="">
        Without a fault p = {fx(100 * shewhartExceed(0), 3)} %, so ARL = <b>{fx(arl(0), 0)}</b> points between false alarms. After a shift
        of the mean by 1.5 standard deviations p = {fx(100 * shewhartExceed(1.5), 1)} % and ARL = <b>{fx(arl(1.5), 1)}</b>.
      </Text>
    </Example>
  );
}

// ---- the exercises -------------------------------------------------------------------------------

/** One chart per unit: series that share a unit share a chart. */
function ChallengeCharts({ ch }: { ch: Challenge }): JSX.Element {
  const units = [...new Set(ch.series.map((s) => s.unit))];
  return (
    <>
      {units.map((u) => {
        const group = ch.series.filter((s) => s.unit === u);
        const series: TraceSeries[] = group.map((s) => ({ label: s.label, y: s.y, step: s.unit === "0/1" }));
        return (
          <TraceChart key={u} x={group[0]!.t} series={series} xLabel={`time, ${ch.tUnit}`} yLabel={u}
            height={150} id={`challenge-${u}`} ariaLabel={`${group.map((s) => s.label).join(" and ")} (${u})`} />
        );
      })}
    </>
  );
}

function ChallengeSection(): JSX.Element {
  const [seed, setSeed] = useState<number>(CHALLENGE_SEEDS[0]!);
  const ch = useMemo(() => makeChallenge(seed), [seed]);
  const [tools, setTools] = useState(false);
  const [kind, setKind] = useState<FaultKind | null>(null);
  const [ev, setEv] = useState<FaultKind | null>(null);
  const [checked, setChecked] = useState(false);
  const pick = (s: number): void => { setSeed(s); setKind(null); setEv(null); setChecked(false); setTools(false); };
  const g = grade(ch, kind, ev);
  return (
    <Box data-challenges="">
      <Text size="sm" c="dimmed">
        Each exercise is a small plant with a hidden fault, or none, drawn from a seed. Only the logged measurements are
        shown. The task is to name the fault and the observation that establishes it. About one case in eight is healthy,
        and reporting a fault in a healthy plant is also an error. A seed always gives the same case, so a case is cited by its seed.
      </Text>
      <Group gap={6} mt="xs" data-challenge-picker="">
        {CHALLENGE_SEEDS.map((s, i) => (
          <Button key={s} size="compact-xs" variant={s === seed ? "filled" : "light"} onClick={() => pick(s)}>{i + 1}</Button>
        ))}
        <NumberInput size="xs" w={110} value={seed} min={1} max={999999} step={1} aria-label="exercise seed"
          onChange={(v) => { if (typeof v === "number" && v >= 1) pick(Math.round(v)); }} />
        <Button size="compact-xs" variant="default" onClick={() => pick(1000 + Math.floor(Math.random() * 998000))}>random case</Button>
      </Group>
      <Box mt="sm" data-challenge={ch.seed}>
        <OriginMark of={["page", "assumption"]} note="a generated toy plant: the measurements are noise plus the hidden fault's shape, from the seed" />
        <Text fw={600} size="sm" mt={4}>{ch.title} (seed {ch.seed})</Text>
        <Text size="sm">{ch.story}</Text>
        <ChallengeCharts ch={ch} />
        <Checkbox size="xs" mt={6} checked={tools} onChange={(e) => setTools(e.currentTarget.checked)} data-challenge-tools=""
          label="Residuals and signatures (the checks of the sections above)" />
        {tools && (
          <Box data-challenge-derived="">
            {ch.derived.map((d) => (
              <TraceChart key={d.id} x={d.t} xLabel={`time, ${ch.tUnit}`} yLabel={d.unit} height={140} id={`derived-${d.id}`}
                ariaLabel={d.label} series={[{ label: d.label, y: d.y, dots: d.id === "balance" && ch.plant === "tank" }]} />
            ))}
            {ch.metrics.length > 0 && (
              <Table withTableBorder withColumnBorders fz="xs" mt={6}>
                <Table.Tbody>
                  {ch.metrics.map((m) => (
                    <Table.Tr key={m.id}><Table.Td>{m.label}</Table.Td><Table.Td><b>{m.value.toFixed(2)}</b> {m.unit}</Table.Td></Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            )}
          </Box>
        )}
        <Radio.Group mt="sm" value={kind ?? ""} onChange={(v) => { setKind(v as FaultKind); setChecked(false); }}
          label="Fault of this plant" data-challenge-kind="">
          <Stack gap={4} mt={4}>
            {ch.options.map((k) => <Radio key={k} size="xs" value={k} label={FAULT_LABEL[k]} />)}
          </Stack>
        </Radio.Group>
        <Radio.Group mt="sm" value={ev ?? ""} onChange={(v) => { setEv(v as FaultKind); setChecked(false); }}
          label="Observation that establishes it" data-challenge-evidence="">
          <Stack gap={4} mt={4}>
            {ch.evidence.map((k) => <Radio key={k} size="xs" value={k} label={EVIDENCE[k]} />)}
          </Stack>
        </Radio.Group>
        <Group mt="sm">
          <Button size="xs" disabled={kind === null || ev === null} onClick={() => setChecked(true)}>Check answer</Button>
        </Group>
        {checked && (
          <Alert mt="xs" variant="light" color={g.kindOk && g.evidenceOk ? "teal" : g.kindOk ? "yellow" : "red"} data-challenge-result=""
            title={g.kindOk ? (g.evidenceOk ? "Correct fault, correct evidence" : "Correct fault, different evidence") : "Different fault"}>
            <Text size="sm">The hidden fault was: <b>{FAULT_LABEL[ch.kind]}</b>.</Text>
            <Text size="sm">Evidence: {EVIDENCE[ch.kind]}</Text>
            <Text size="xs" c="dimmed" mt={4}>The rule-based diagnoser of this chapter, reading the same numbers, reports: {diagnose(ch).why}.</Text>
          </Alert>
        )}
      </Box>
    </Box>
  );
}

// ---- the chapter ------------------------------------------------------------------------------------

export function FaultDiagnosisTool(): JSX.Element {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const titleOf = (n: number): string => FAULT_DIAGNOSIS_STEPS.find((s) => s.n === n)!.title;
  /** a section: its text, the step's own diagram, then what the section draws */
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: titleOf(n), pieces: [{ kind: "step", n }, bench(<FaultDiagram n={n} />), ...after] });
  const toy = (
    <Box data-toy-banner="">
      <Text size="sm" c="dimmed">
        Every plant here is a toy. The chapter runs no engine: each figure is computed in the chapter&apos;s own code from numbers
        it declares, and those numbers are illustrations chosen to reproduce a case history, not measurements of a plant. The case
        history of the last sections was told by the author and is not measured again here.
      </Text>
      <Box mt={4}>
        <OriginMark of="reference" note="Seborg, Edgar, Mellichamp and Doyle, Process Dynamics and Control, 4th ed. (Wiley, 2017), and Montgomery, Introduction to Statistical Quality Control, 6th ed. (Wiley, 2009): the pages named in each section" />
      </Box>
    </Box>
  );
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "limits-and-alarms", title: titleOf(6),
      pieces: [
        bench(<Fig note={NOTE_TOY + "; the noise is generated from the seed"}><AlarmFigure /></Fig>),
        bench(toy), { kind: "step", n: 6 }, bench(<FaultDiagram n={6} />),
      ] },
    section("balance-residuals", 7,
      bench(<Fig note={NOTE_TOY}><TankFigure /></Fig>), bench(<ExampleTank />)),
    section("absolute-humidity", 4,
      bench(<Fig note="absolute humidity computed here from the history's two readings; the readings are the author's"><HumidityFigure /></Fig>),
      bench(<ExampleAbsolute />)),
    section("redundant-sensors", 10, bench(<Fig note={NOTE_TOY}><SensorFigure /></Fig>)),
    section("data-reconciliation", 11,
      bench(<Fig note="weighted least squares and the two tests computed here; the chi-square law from the incomplete gamma function, checked against exact cases"><ReconcileFigure /></Fig>),
      bench(<ExampleReconcile />)),
    section("heat-exchanger", 8,
      bench(<Fig note={NOTE_TOY + " (epsilon-NTU exchanger with assumed capacity rates)"}><HxFigure /></Fig>),
      bench(<ExampleExchanger />)),
    section("pump-curve", 9,
      bench(<Fig note={NOTE_TOY + " (quadratic curves with assumed constants)"}><PumpFigure /></Fig>),
      bench(<ExamplePump />)),
    section("time-signatures", 12,
      bench(<Fig note="signals generated from the seed; the classifier is a few lines of this chapter's code"><SignatureFigure /></Fig>)),
    section("control-charts", 13,
      bench(<Fig note="the run lengths are 1/p computed here; the noise is generated from the seed"><ChartFigure /></Fig>),
      bench(<ExampleArl />)),
    section("case-history", 1,
      bench(<Fig note={NOTE_TOY + " (the room's two heat stores were sized to give the history's dip)"}><RoomFigure /></Fig>)),
    section("discriminating-observation", 2,
      bench(<Fig note={NOTE_TOY + " (tank, load and pump rate chosen to give 4.5 h and 20 min)"}><SeparateFigure /></Fig>),
      bench(<ExampleStops />)),
    section("controller-sensing-itself", 3,
      bench(<Fig note={NOTE_TOY + "; saturation pressure of water from the engine's recorded saturation line (steam tables)"}><HumidistatFigure /></Fig>)),
    section("principles", 5),
    { id: "exercises", title: "Diagnosis exercises", pieces: [bench(<ChallengeSection />)] },
  ];
  const doc: LessonDoc = {
    form: "handbook",
    title: "Fault detection and diagnosis",
    question: FD_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          A three-sigma chart of a plant without a fault gives a false alarm every {fx(arl(0), 0)} points on average.
        </Text>
        <OriginMark of={["page", "reference"]} arithmetic="ARL = 1/p, p = P(|z| > 3); Montgomery, 6th ed., Eq. 5.2, p. 191" />
      </Group>
    ),
    steps: FAULT_DIAGNOSIS_STEPS, quiz: FAULT_DIAGNOSIS_QUIZ, limits: FAULT_DIAGNOSIS_LIMITS,
    blocks,
  };
  return <LessonDocument tool="fault-diagnosis" doc={doc} />;
}
