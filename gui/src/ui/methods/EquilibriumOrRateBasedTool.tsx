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
  EquilibriumOrRateBasedTool -- the EduTool `equilibrium-or-rate-based`,
  "Equilibrium stages or a rate-based model?".

  The student's task, in one sentence: "I have to design or rate a column:
  is an equilibrium-stage model with one efficiency enough, or do I need a
  rate-based model, and how wrong can the simple one be?"  The page answers
  with two demonstrations the engine runs (the efficiency against a trace
  specification; one tray, three correlations and a measurement), a block of
  findings read in published comparisons, and a decision table in which
  every row names its origin.

  NO RUN STARTS ON OPENING.  Every run is behind a button, and every stop
  (seven efficiencies on two columns, 33 heights at each efficiency, three
  efficiency witnesses) was run natively before the page shipped; the design
  record docs/design/equilibrium-or-rate-based.md holds the table.

  WHERE EVERY NUMBER COMES FROM.  The impurities are the toluene mole
  fraction of the distillate stream the engine publishes; the efficiency
  curves are the sweep CSV each witness's outerDict writes.  The page divides
  two impurities, picks the smallest height on the grid that meets a target,
  and draws the measured points the tree carries.  The plot, the panel and
  the table wrapper are the isotherm page's, imported, not redrawn.
\*---------------------------------------------------------------------------*/

import { useEffect, useMemo, useState } from "react";
import {
  Alert, Badge, Box, Button, Group, Loader, SegmentedControl, Slider, Stack, Table, Text,
} from "@mantine/core";

import { useCaseFilesRun, useMethodRunSweep } from "../../case/methodRun.js";
import {
  ASSUMED_EFFICIENCY, COMPARE_FS, EFFICIENCY_STOPS, EFFICIENCY_WITNESSES, HETP_BED_WITNESS,
  MURPHREE_WITNESS, SPECS, SWEEP_CSV, TRAY_STOPS, YANAGI_14_34KPA, atFs, bedSingleRunCase,
  distillateToluene, hetpOverHog, murphreeOverrides, parseEfficiencySweep, readBedProfile,
  smallestMeeting, type SpecId,
} from "../../case/equilibriumOrRateBased.js";
import { Panel, Wide, XYPlot, fmt } from "./AdsorptionIsothermsTool.js";
import { TexText } from "./lessonStep.js";
import { openMethodToolAt } from "./registry.js";
import {
  DECISION_ROWS, EQ_RB_COSTS, EQ_RB_ENGINE_SCOPE, EQ_RB_LEAD, EQ_RB_LIMITS, EQ_RB_OPENING,
  EQ_RB_QUIZ, EQ_RB_STEPS, EQ_RB_TASK, REFERENCE_FINDINGS,
} from "./equilibriumOrRateBasedLesson.js";
import { LessonDocument, type LessonDoc } from "./lessonDocument.js";

type XY = readonly [number, number];
const MEASURED = "#444444";

/** A mole fraction in the unit a reader would quote it in. */
export function asImpurity(x: number): string {
  return x >= 1e-3 ? `${fmt(100 * x, 3)} %` : `${fmt(1e6 * x, 3)} ppm`;
}

/** The targets the tray count can be asked for (the page's own choice). */
const TARGETS: readonly { label: string; value: number }[] = [
  { label: "100 ppm", value: 1e-4 },
  { label: "10 ppm", value: 1e-5 },
  { label: "1 ppm", value: 1e-6 },
];

// ---- Demonstration 1 --------------------------------------------------------

function EfficiencySweepBlock(): JSX.Element {
  const [spec, setSpec] = useState<SpecId>("trace");
  const [guess, setGuess] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  const sets = useMemo(() => EFFICIENCY_STOPS.map((e) => murphreeOverrides(spec, e)), [spec]);
  const sweep = useMethodRunSweep(started ? MURPHREE_WITNESS : null, sets, `eff-${spec}`, "choupoSolve");
  const xs = sweep.results.map((r) => distillateToluene(r));
  const iAssumed = EFFICIENCY_STOPS.indexOf(ASSUMED_EFFICIENCY);
  const iLower = iAssumed - 1;
  const xA = xs[iAssumed] ?? null, xL = xs[iLower] ?? null;
  const ratio = xA !== null && xL !== null && xA > 0 ? xL / xA : null;
  const line: XY[] = EFFICIENCY_STOPS.flatMap((e, i): XY[] => (xs[i] != null ? [[e, xs[i]!]] : []));

  return (
    <Stack gap="md">
      <Panel title="predict before you calculate" origin="assumption"
        originNote="the two columns are the page's choice; no plant is described">
        <Text size="sm">
          You designed the column with a Murphree efficiency of 0.7, and the real trays give
          0.6.  How much more toluene leaves in the distillate?
        </Text>
        <SegmentedControl size="xs" value={guess ?? ""} onChange={setGuess}
          data={["about 20 % more", "about twice", "about four times"].map((g) => ({ value: g, label: g }))} />
        <SegmentedControl size="xs" value={spec} onChange={(v) => setSpec(v as SpecId)}
          data={(["trace", "bulk"] as const).map((k) => ({ value: k, label: SPECS[k].label }))} />
        <Text size="xs" c="dimmed">{SPECS[spec].what}</Text>
        <Group gap="sm">
          <Button size="xs" disabled={guess === null || started} onClick={() => setStarted(true)}>
            Run the column at seven efficiencies ({EFFICIENCY_STOPS.length} runs)
          </Button>
          {guess === null && <Text size="xs" c="dimmed">Choose a guess first.</Text>}
          {started && <Text size="xs" c="dimmed">Switch the column above to run the other one.</Text>}
        </Group>
      </Panel>

      {started && (
        <Panel title="the reveal: the engine at every efficiency" origin={["engine", "page"]}
          originNote={`${MURPHREE_WITNESS} with nStages, feedStage, refluxRatio, distillateRate and murphreeEfficiency written in; the page reads the distillate's toluene and divides two of them`}>
          {sweep.busy && <Group gap={6}><Loader size="xs" /><Text size="xs">{sweep.done} of {EFFICIENCY_STOPS.length} runs done…</Text></Group>}
          {sweep.errs.some((e) => e) && (
            <Alert color="red" variant="light" title="a run did not finish">
              <Text size="sm">{sweep.errs.find((e) => e)}</Text>
            </Alert>
          )}
          {!sweep.busy && sweep.results.some((r) => r) && xs.every((x) => x === null) && (
            <Alert color="gray" variant="light" title="nothing to compare">
              <Text size="sm">
                The runs finished but none publishes a distillate stream with toluene in it, so
                nothing is drawn rather than a number the engine did not publish.
              </Text>
            </Alert>
          )}
          {line.length > 1 && (
            <XYPlot ariaLabel="toluene in the distillate against the Murphree efficiency, logarithmic"
              xLabel="Murphree efficiency E_MV [-]" yLabel="toluene in the distillate [mole fraction]" ylog
              series={[{ name: `${SPECS[spec].label} (engine)`, color: "#2a78d6", line, points: line }]} />
          )}
          <Wide>
            <Table withTableBorder fz="xs" style={{ width: "auto" }}>
              <Table.Thead><Table.Tr><Table.Th>E_MV</Table.Th><Table.Th>toluene in the distillate</Table.Th>
                <Table.Th>against E_MV = {ASSUMED_EFFICIENCY}</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>
                {EFFICIENCY_STOPS.map((e, i) => (
                  <Table.Tr key={e}>
                    <Table.Td ff="monospace">{e.toFixed(1)}</Table.Td>
                    <Table.Td ff="monospace">{xs[i] != null ? asImpurity(xs[i]!)
                      : sweep.errs[i] ? "did not run" : "…"}</Table.Td>
                    <Table.Td ff="monospace">{xs[i] != null && xA ? `× ${fmt(xs[i]! / xA, 3)}` : ""}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Wide>
          {ratio !== null && (
            <Text size="sm">
              Your guess: <b>{guess}</b>.  The engine: at an efficiency of 0.6 the distillate
              carries <b>{fmt(ratio, 3)} times</b> the toluene it carries at 0.7
              ({asImpurity(xL!)} against {asImpurity(xA!)}).
              {spec === "trace"
                ? "  Now switch to the bulk column: the same 0.1 of efficiency moves it by about a fifth."
                : "  Now switch to the trace column: the same 0.1 of efficiency moves it by about four times."}
            </Text>
          )}
        </Panel>
      )}
    </Stack>
  );
}

function TrayCountBlock(): JSX.Element {
  const [ei, setEi] = useState(EFFICIENCY_STOPS.indexOf(ASSUMED_EFFICIENCY));
  const [target, setTarget] = useState("10 ppm");
  const [requested, setRequested] = useState<number | null>(null);
  const [done, setDone] = useState<Readonly<Record<string, readonly (number | null)[]>>>({});
  const e = EFFICIENCY_STOPS[ei]!;
  const sets = useMemo(() => (requested === null ? []
    : TRAY_STOPS.map((n) => murphreeOverrides("trace", requested, n))), [requested]);
  const sweep = useMethodRunSweep(requested === null ? null : MURPHREE_WITNESS, sets,
    `trays-${requested}`, "choupoSolve");
  //  Keep each efficiency's finished sweep, so the table grows as the student
  //  counts at one efficiency after another.
  useEffect(() => {
    if (requested === null || sweep.busy || sweep.done !== TRAY_STOPS.length) return;
    if (sweep.errs.some((x) => x)) return;
    const values = sweep.results.map((r) => distillateToluene(r));
    setDone((d) => (d[String(requested)] !== undefined ? d : { ...d, [String(requested)]: values }));
  }, [requested, sweep.busy, sweep.done, sweep.errs, sweep.results]);
  const spec = TARGETS.find((t) => t.label === target)!.value;

  return (
    <Panel title="how many trays a target needs, at each efficiency" origin={["engine", "page", "assumption"]}
      originNote="the trace column at every height from 16 to 80 stages (the feed held ten stages above the bottom); the page picks the smallest height on that grid that meets the target, which is the page's choice">
      <Box>
        <Group justify="space-between" gap={6}>
          <Text size="xs" c="dimmed">Murphree efficiency</Text>
          <Text size="xs" ff="monospace">E_MV = {e.toFixed(1)}</Text>
        </Group>
        <Slider size="xs" mt={4} value={ei} min={0} max={EFFICIENCY_STOPS.length - 1} step={1}
          label={null} onChange={setEi} marks={EFFICIENCY_STOPS.map((_, i) => ({ value: i }))} />
      </Box>
      <Group gap="sm" align="center" wrap="wrap">
        <SegmentedControl size="xs" value={target} onChange={setTarget}
          data={TARGETS.map((t) => ({ value: t.label, label: t.label }))} />
        <Button size="xs" variant="light"
          disabled={sweep.busy || done[String(e)] !== undefined}
          onClick={() => setRequested(e)}>
          Count the trays at E_MV = {e.toFixed(1)} ({TRAY_STOPS.length} runs)
        </Button>
      </Group>
      {sweep.busy && <Group gap={6}><Loader size="xs" /><Text size="xs">{sweep.done} of {TRAY_STOPS.length} runs done…</Text></Group>}
      {sweep.errs.some((x) => x) && (
        <Alert color="red" variant="light" title="a run did not finish">
          <Text size="sm">{sweep.errs.find((x) => x)}</Text>
        </Alert>
      )}
      {Object.keys(done).length > 0 && (
        <Wide>
          <Table withTableBorder fz="xs" style={{ width: "auto" }}>
            <Table.Thead><Table.Tr><Table.Th>E_MV</Table.Th>
              <Table.Th>stages for {target} (reboiler counted)</Table.Th><Table.Th>real trays</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              {EFFICIENCY_STOPS.filter((x) => done[String(x)] !== undefined).map((x) => {
                const n = smallestMeeting(TRAY_STOPS, done[String(x)]!, spec);
                return (
                  <Table.Tr key={x}>
                    <Table.Td ff="monospace">{x.toFixed(1)}</Table.Td>
                    <Table.Td ff="monospace">{n ?? `more than ${TRAY_STOPS[TRAY_STOPS.length - 1]}`}</Table.Td>
                    <Table.Td ff="monospace">{n !== null ? n - 1 : ""}</Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        </Wide>
      )}
      <Text size="sm">
        Count at 1.0, then at 0.7 and 0.4.  The stage count grows about as one over the
        efficiency; the impurity at a fixed height moved by decades.  The grid steps by two
        stages, so each count is good to two.
      </Text>
    </Panel>
  );
}

// ---- Demonstration 2 --------------------------------------------------------

function TrayEfficiencyBlock(): JSX.Element {
  const [guess, setGuess] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  const sets = useMemo(() => [[]], []);
  const [w0, w1, w2] = EFFICIENCY_WITNESSES;
  const runs = [
    useMethodRunSweep(started ? w0!.witness : null, sets, "tray-0", "choupoSolve"),
    useMethodRunSweep(started ? w1!.witness : null, sets, "tray-1", "choupoSolve"),
    useMethodRunSweep(started ? w2!.witness : null, sets, "tray-2", "choupoSolve"),
  ];
  const sweeps = runs.map((r) => parseEfficiencySweep(r.results[0]?.csvFiles?.[SWEEP_CSV]));
  const busy = runs.some((r) => r.busy);
  const err = runs.map((r) => r.errs[0]).find((x) => x);
  const at = sweeps.map((s) => (s ? atFs(s, COMPARE_FS) : null));
  const vals = at.flatMap((a) => (a ? [a.overall] : []));
  const spread = vals.length === EFFICIENCY_WITNESSES.length ? Math.max(...vals) - Math.min(...vals) : null;

  return (
    <Stack gap="md">
      <Panel title="predict before you calculate" origin="assumption"
        originNote="the guesses are the page's; the tray and its measurement are a test column's">
        <Text size="sm">
          Three published correlations compute the efficiency of the same sieve tray at an
          F-factor of {COMPARE_FS}.  How far apart are they?
        </Text>
        <SegmentedControl size="xs" value={guess ?? ""} onChange={setGuess}
          data={["within 5 points", "about 10 points", "more than 20 points"].map((g) => ({ value: g, label: g }))} />
        <Group gap="sm">
          <Button size="xs" disabled={guess === null || started} onClick={() => setStarted(true)}>
            Run the three correlations (3 runs, each sweeping 21 loads)
          </Button>
          {guess === null && <Text size="xs" c="dimmed">Choose a guess first.</Text>}
        </Group>
      </Panel>

      {started && (
        <Panel title="the reveal: three engine sweeps beside the measurement" origin={["engine", "reference"]}
          originNote="each line is the sweep CSV its witness's outerDict writes; the points are Yanagi and Sakata's measurements as the tree transcribes them">
          {busy && <Group gap={6}><Loader size="xs" /><Text size="xs">the engine is running…</Text></Group>}
          {err && (
            <Alert color="red" variant="light" title="a run did not finish">
              <Text size="sm">{err}</Text>
            </Alert>
          )}
          {!busy && !err && runs.every((r) => r.results[0]) && sweeps.every((s) => !s) && (
            <Alert color="gray" variant="light" title="nothing to compare">
              <Text size="sm">
                The runs finished but none carries the sweep file ({SWEEP_CSV}) this page draws,
                so nothing is drawn rather than a curve the engine did not publish.
              </Text>
            </Alert>
          )}
          {sweeps.some((s) => s) && (
            <XYPlot ariaLabel="overall tray efficiency against the F-factor, three correlations and the measurement"
              xLabel="F-factor F_s [(m/s)(kg/m³)^0.5]" yLabel="overall tray efficiency E_O [-]"
              series={[
                ...EFFICIENCY_WITNESSES.flatMap((w, i) => (sweeps[i] ? [{
                  name: `${w.model} (engine${w.inSample ? ", fitted on data that include this tray" : ""})`,
                  color: w.color,
                  line: sweeps[i]!.fs.map((f, k): XY => [f, sweeps[i]!.overall[k]!]),
                }] : [])),
                { name: "measured, Yanagi and Sakata (1982)", color: MEASURED,
                  points: YANAGI_14_34KPA.map((p): XY => [p.fs, p.overall]) },
              ]} />
          )}
          {spread !== null && (
            <>
              <Wide>
                <Table withTableBorder fz="xs" style={{ width: "auto" }}>
                  <Table.Thead><Table.Tr><Table.Th>at F_s = {COMPARE_FS}</Table.Th><Table.Th>E_O</Table.Th>
                    <Table.Th>mean E_MV</Table.Th><Table.Th>approach to flood</Table.Th><Table.Th>data include this tray</Table.Th></Table.Tr></Table.Thead>
                  <Table.Tbody>
                    {EFFICIENCY_WITNESSES.map((w, i) => (
                      <Table.Tr key={w.model}>
                        <Table.Td>{w.model}</Table.Td>
                        <Table.Td ff="monospace">{at[i] ? fmt(at[i]!.overall, 3) : "—"}</Table.Td>
                        <Table.Td ff="monospace">{at[i] ? fmt(at[i]!.murphreeMean, 3) : "—"}</Table.Td>
                        <Table.Td ff="monospace">{at[i] ? fmt(at[i]!.flood, 3) : "—"}</Table.Td>
                        <Table.Td>{w.inSample ? <Badge size="xs" color="orange" tt="none">yes</Badge>
                          : <Badge size="xs" color="gray" tt="none">no</Badge>}</Table.Td>
                      </Table.Tr>
                    ))}
                    <Table.Tr><Table.Td>measured, run 628 at F_s = 1.472</Table.Td>
                      <Table.Td ff="monospace">0.708</Table.Td><Table.Td /><Table.Td /><Table.Td /></Table.Tr>
                  </Table.Tbody>
                </Table>
              </Wide>
              <Text size="sm">
                Your guess: <b>{guess}</b>.  The engine: the three correlations span{" "}
                <b>{fmt(100 * spread, 3)} points</b> at F_s = {COMPARE_FS}.  The measured
                efficiency stays between 63 and 74 % from F_s = 1 to 2: one tray in its normal
                range is fairly summarised by one number, but which number is the uncertain
                part, and demonstration 1 showed what 0.1 of it is worth on a trace
                specification.
              </Text>
            </>
          )}
        </Panel>
      )}
    </Stack>
  );
}

// ---- Where HETP fails ---------------------------------------------------------

/** The HETP factor against lambda, with a slider on lambda.  The curve is the
 *  relation of Seader, Henley and Roper (Eq. 7-87) and nothing else: no run. */
function LambdaBlock(): JSX.Element {
  //  The slider is on log10(lambda), so 1/3 and 3 sit symmetrically about 1.
  const [e, setE] = useState(Math.log10(0.76));
  const lambda = Math.pow(10, e);
  const f = hetpOverHog(lambda);
  const curve: XY[] = Array.from({ length: 121 }, (_, k): XY => {
    const l = Math.pow(10, -1 + (2 * k) / 120);
    return [l, hetpOverHog(l)];
  });
  return (
    <Panel title="the factor between HETP and H_OG, against lambda" origin={["reference", "page"]}
      originNote="Seader, Henley and Roper (2016) Eq. 7-87, for straight equilibrium and operating lines; the page draws the relation and runs nothing">
      <Box>
        <Group justify="space-between" gap={6}>
          <Text size="xs" c="dimmed">lambda = m V / L</Text>
          <Text size="xs" ff="monospace">lambda = {fmt(lambda, 3)}</Text>
        </Group>
        <Slider size="xs" mt={4} value={e} min={-1} max={1} step={0.01} label={null} onChange={setE}
          marks={[{ value: -1, label: "0.1" }, { value: 0, label: "1" }, { value: 1, label: "10" }]} />
      </Box>
      <XYPlot ariaLabel="HETP over H_OG against lambda, logarithmic in lambda" xlog
        xLabel="lambda = m V / L [-]" yLabel="HETP / H_OG [-]" tight
        series={[
          { name: "HETP / H_OG = ln(lambda)/(lambda - 1)", color: "#2a78d6", line: curve },
          { name: "your lambda", color: "#d4572a", points: [[lambda, f]] },
        ]} />
      <Text size="sm">
        At lambda = {fmt(lambda, 3)} the HETP is <b>{fmt(f, 4)} times</b> H_OG.  Move the slider to
        1: the factor is exactly 1 and the HETP is the height of a transfer unit.  On either side
        it is not, though the packing and its H_OG have not changed.  The book's own worked case
        (Example 7.7, lambda = 0.76) gives HETP = {fmt(1.52 * hetpOverHog(0.76), 3)} ft from H_OG =
        1.52 ft, the 1.74 ft it prints.
      </Text>
    </Panel>
  );
}

/** The bed's own segment profile, run once, with lambda and the local HETP. */
function BedProfileBlock(): JSX.Element {
  const [guess, setGuess] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  const run = useCaseFilesRun(started ? bedSingleRunCase : null, `hetp-bed:${HETP_BED_WITNESS}`, "choupoSolve");
  const prof = useMemo(() => readBedProfile(run.result), [run.result]);
  const n = prof ? prof.z.length : 0;
  const hMin = prof ? Math.min(...prof.hetpLocal) : NaN, hMax = prof ? Math.max(...prof.hetpLocal) : NaN;
  const lMin = prof ? Math.min(...prof.lambda) : NaN, lMax = prof ? Math.max(...prof.lambda) : NaN;
  const hMean = prof ? prof.hetpLocal.reduce((a, b) => a + b, 0) / n : NaN;
  const spread = prof ? (hMax - hMin) / hMean : NaN;
  const pts = (ys: readonly number[]): XY[] => (prof ? prof.z.map((z, k): XY => [z, ys[k]!]) : []);

  return (
    <Stack gap="md">
      <Panel title="predict before you calculate" origin="assumption"
        originNote="the guesses are the page's; the bed is the engine's rate-based packed bed">
        <Text size="sm">
          A 2.2 m bed of structured packing separates p-xylene from o-xylene at total reflux.  One
          HETP is quoted for the whole bed.  Computed segment by segment from the relation, how
          much does the HETP differ between the bottom and the top of the bed?
        </Text>
        <SegmentedControl size="xs" value={guess ?? ""} onChange={setGuess}
          data={["under 2 %", "about 10 %", "more than 30 %"].map((g) => ({ value: g, label: g }))} />
        <Group gap="sm">
          <Button size="xs" disabled={guess === null || started} onClick={() => setStarted(true)}>
            Run the rate-based bed (1 run, 100 segments)
          </Button>
          {guess === null && <Text size="xs" c="dimmed">Choose a guess first.</Text>}
        </Group>
      </Panel>

      {started && (
        <Panel title="the reveal: lambda and the local HETP along the bed" origin={["engine", "page"]}
          originNote={`${HETP_BED_WITNESS} run at its declared F-factor, without its F-factor sweep; m, V, L and H_OG are the segment profile the engine publishes, lambda and the local HETP are the page's arithmetic on them`}>
          {run.busy && <Group gap={6}><Loader size="xs" /><Text size="xs">the engine is running…</Text></Group>}
          {run.err && (
            <Alert color="red" variant="light" title="the run did not finish">
              <Text size="sm">{run.err}</Text>
            </Alert>
          )}
          {!run.busy && !run.err && run.result && !prof && (
            <Alert color="gray" variant="light" title="nothing to draw">
              <Text size="sm">
                The run finished but publishes no segment profile with m, V, L and H_OG, so nothing
                is drawn rather than a curve the engine did not publish.
              </Text>
            </Alert>
          )}
          {prof && (
            <>
              <XYPlot ariaLabel="lambda against height in the bed" xLabel="height in the bed z [m]"
                yLabel="lambda = m V / L [-]" tight
                series={[{ name: "lambda (engine's m, V, L)", color: "#2a78d6", line: pts(prof.lambda) }]} />
              <XYPlot ariaLabel="H_OG and the local HETP against height in the bed" xLabel="height in the bed z [m]"
                yLabel="height [m]" tight
                series={[
                  { name: "H_OG (engine)", color: "#8a5cd6", line: pts(prof.hog) },
                  { name: "local HETP = H_OG ln(lambda)/(lambda - 1) (page)", color: "#d4572a", line: pts(prof.hetpLocal) },
                  ...(prof.hetpBed !== null ? [{
                    name: "the bed's HETP, height over Fenske stages (engine)", color: "#444444",
                    line: [[prof.z[0]!, prof.hetpBed], [prof.z[n - 1]!, prof.hetpBed]] as XY[],
                  }] : []),
                ]} />
              <Text size="sm">
                Your guess: <b>{guess}</b>.  The engine's m, V and L give lambda from <b>{fmt(lMin, 3)}</b> to{" "}
                <b>{fmt(lMax, 3)}</b> along the bed: it crosses 1 inside it.  H_OG goes from {fmt(prof.hog[0]!, 3)} m
                to {fmt(prof.hog[n - 1]!, 3)} m, and the local HETP from {fmt(prof.hetpLocal[0]!, 3)} m to{" "}
                {fmt(prof.hetpLocal[n - 1]!, 3)} m: a spread of <b>{fmt(100 * spread, 2)} %</b> of its mean.
                {prof.hetpBed !== null && <> The one number the engine reports for the bed is {fmt(prof.hetpBed, 3)} m.</>}
                {" "}Where H_OG rises the local HETP falls, because lambda has moved the other way.  One
                HETP is an average over a bed that works differently at its two ends.
              </Text>
            </>
          )}
        </Panel>
      )}
    </Stack>
  );
}

// ---- The page ---------------------------------------------------------------

/** The page as one lesson document (C535): the engine's scope and the task, then
 *  step 1; step 2 with its first bench; the tray count, step 3 and its bench;
 *  the published findings, the decision, HETP and the costs. */
export function EquilibriumOrRateBasedTool(): JSX.Element {
  const lead = EQ_RB_LEAD;
  const doc: LessonDoc = {
    title: "Equilibrium stages or a rate-based model?",
    lead: `The question. ${lead.question}  The one idea. ${lead.idea}  One number. ${lead.number}`,
    question: `\u201C${EQ_RB_TASK}\u201D`,
    steps: EQ_RB_STEPS, quiz: EQ_RB_QUIZ, limits: EQ_RB_LIMITS,
    sections: {
      question: [
        { kind: "bench", node: (
          <Stack gap="md">
            <Text size="md">{EQ_RB_OPENING}</Text>
            <Panel title="your task, and what the engine has" origin="page"
              originNote="text: the task, and the engine's scope; the lines it is read at are under Limits and sources">
              <Text size="sm" fs="italic">&ldquo;{EQ_RB_TASK}&rdquo;</Text>
              <Text size="sm">{EQ_RB_ENGINE_SCOPE}</Text>
            </Panel>
          </Stack>
        ) },
        { kind: "step", n: 1 },
      ],
      try: [
        { kind: "step", n: 2 },
        { kind: "bench", node: <EfficiencySweepBlock /> },
      ],
      see: [
        { kind: "heading", title: "How many trays a target needs" },
        { kind: "bench", node: <TrayCountBlock /> },
        { kind: "step", n: 3 },
        { kind: "bench", node: <TrayEfficiencyBlock /> },
      ],
      why: [
        { kind: "step", n: 4 },
        { kind: "bench", node: (
          <Panel title="taken from the references, not from the engine" origin="reference"
            originNote="each card was read in the paper it names, listed under References; the Pelkonen card was read by the project's coordinating session and not opened for this page">
            <Stack gap={8}>
              {REFERENCE_FINDINGS.map((f) => (
                <Box key={f.source} px="sm" py={6}
                  style={{ borderLeft: "3px solid var(--mantine-color-default-border)", overflowWrap: "anywhere" }}>
                  <Text size="sm" fw={600}>{f.source}</Text>
                  <Text size="sm"><Text span c="dimmed" size="xs">what was compared · </Text>{f.setting}</Text>
                  <Text size="sm"><Text span c="dimmed" size="xs">what was found · </Text>{f.found}</Text>
                  {f.quote && <Text size="sm" fs="italic">&ldquo;{f.quote}&rdquo;</Text>}
                </Box>
              ))}
            </Stack>
          </Panel>
        ) },
        { kind: "step", n: 5 },
        { kind: "bench", node: (
          <Panel title="the decision aid" origin={["engine", "reference"]}
            originNote="every row names its origin; a row with neither a demonstration nor a paper behind it was left out; papers read by the project's coordinating session are marked so">
            <Stack gap={8}>
              {DECISION_ROWS.map((r) => (
                <Box key={r.situation} px="sm" py={6}
                  style={{ borderLeft: "3px solid var(--mantine-color-default-border)", overflowWrap: "anywhere" }}>
                  <Text size="sm" fw={600}>{r.situation}</Text>
                  <Text size="sm"><Text span c="dimmed" size="xs">use · </Text>{r.use}</Text>
                  <Text size="sm"><Text span c="dimmed" size="xs">why · </Text>{r.why}</Text>
                  <Text size="sm"><Text span c="dimmed" size="xs">origin · </Text>{r.origin}</Text>
                </Box>
              ))}
            </Stack>
          </Panel>
        ) },
        { kind: "step", n: 6 },
        { kind: "bench", node: <LambdaBlock /> },
        { kind: "bench", node: <BedProfileBlock /> },
        { kind: "bench", node: (
          <Panel title="what each choice costs" origin={["engine", "reference"]}
            originNote="each sentence names its origin; papers read by the project's coordinating session, not opened for this page, are marked so">
            <Stack gap={6}>
              {EQ_RB_COSTS.map((c) => (
                <Text key={c.text} size="sm">
                  <TexText text={c.text} />{" "}
                  <Text span c="dimmed" size="xs">({c.origin})</Text>
                </Text>
              ))}
            </Stack>
          </Panel>
        ) },
        { kind: "bench", node: (
          <Text size="xs" c="dimmed">
            Before this page in the distillation sequence:{" "}
            <Text span component="a" href="#" c="accent" size="xs"
              onClick={(ev) => { ev.preventDefault(); openMethodToolAt("column-design", null); }}>
              choosing a column design
            </Text>.
          </Text>
        ) },
      ],
    },
  };
  return <LessonDocument tool="equilibrium-or-rate-based" doc={doc} />;
}
