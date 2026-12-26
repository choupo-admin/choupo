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
  EquilibriumOrRateBasedTool -- the EduTool `equilibrium-or-rate-based`, the
  handbook chapter "Equilibrium-stage and rate-based models of a column"
  (C535, docs/design/c535-handbook-chapter.md).

  THE FORM.  The opening paragraph is the chapter's summary; the figure (the
  distillate impurity of one column against its declared Murphree efficiency,
  on a per-cent and on a ppm specification) and its control come next, drawn
  by the engine when the page opens; then one section per quantity or method,
  each with its worked example; the published comparisons and the choice of
  model; problems; limits and sources.  Nothing waits for an answer.

  WHERE EVERY NUMBER COMES FROM.  The impurities are the toluene mole
  fraction of the distillate stream the engine publishes (14 runs when the
  page opens, 33 more for each efficiency whose tray count is asked); the
  tray-efficiency curves are the sweep CSV each witness's outerDict writes;
  the bed's numbers are the segment profile and the KPIs of one run of the
  rate-based packed bed; the column with a feed and two products (section 7,
  BACKLOG C677) is recorded, feedColumnTable.json.  The page divides two impurities, picks the smallest
  height on a grid that meets a target, and computes lambda = m V/L and
  H_OG ln(lambda)/(lambda - 1) on published columns; each is marked as the
  page's.  The measured points are the tree's transcription of a paper.
  The plot, the panel and the table wrapper are the isotherm page's, imported.
\*---------------------------------------------------------------------------*/

import { useEffect, useMemo, useState } from "react";
import {
  Alert, Badge, Box, Group, Loader, SegmentedControl, Slider, Stack, Table, Text, Title,
} from "@mantine/core";

import { useCaseFilesRun, useMethodRunSweep, type MethodSweepState } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";
import {
  ASSUMED_EFFICIENCY, COMPARE_FS, EFFICIENCY_STOPS, EFFICIENCY_WITNESSES, HETP_BED_WITNESS,
  MURPHREE_WITNESS, SPECS, SWEEP_CSV, TRAY_STOPS, YANAGI_14_34KPA, atFs, bedKpi, bedSingleRunCase,
  distillateToluene, hetpOverHog, murphreeOverrides, parseEfficiencySweep, readBedProfile,
  readBedSegment, smallestMeeting,
} from "../../case/equilibriumOrRateBased.js";
import { Panel, Wide, XYPlot, fmt } from "./AdsorptionIsothermsTool.js";
import { TexText } from "./lessonStep.js";
import { FeedColumnCard, FeedColumnProblem } from "./FeedColumnCard.js";
import { PackingHetpSweep } from "./PackingHetpSweep.js";
import {
  DECISION_ROWS, EQ_RB_COSTS, EQ_RB_LIMITS, EQ_RB_OPENING, EQ_RB_QUIZ, EQ_RB_STEPS,
  REFERENCE_FINDINGS,
} from "./equilibriumOrRateBasedLesson.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark, type EngineRun } from "./origin.js";

type XY = readonly [number, number];
const MEASURED = "#444444";
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;
const MONO = { size: "xs", ff: "monospace" } as const;

/** A mole fraction in the unit a reader would quote it in. */
export function asImpurity(x: number): string {
  return x >= 1e-3 ? `${fmt(100 * x, 3)} %` : `${fmt(1e6 * x, 3)} ppm`;
}

/** The targets the tray count can be asked for (the chapter's own choice). */
const TARGETS: readonly { label: string; value: number }[] = [
  { label: "100 ppm", value: 1e-4 },
  { label: "10 ppm", value: 1e-5 },
  { label: "1 ppm", value: 1e-6 },
];

/** The design efficiencies the first control offers: every stop that has a stop
 *  0.1 below it to be compared with. */
const DESIGN_STOPS: readonly number[] = EFFICIENCY_STOPS.slice(1);

/** A worked example: headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

function Pending({ busy, err, what }: { busy: boolean; err?: string | null | undefined; what: string }): JSX.Element {
  return (
    <Group gap={6} data-example-pending="">
      {busy && <Loader size="xs" />}
      <Text size="sm" c={err ? "red" : "dimmed"}>
        {err ?? `${what} are read from the engine's run and appear when it has finished.`}
      </Text>
    </Group>
  );
}

const firstErr = (s: MethodSweepState): string | null => s.errs.find((e) => e) ?? null;

// ---- Example 2: real trays for a ppm specification ------------------------------

function TrayCountBlock(): JSX.Element {
  const [ei, setEi] = useState(EFFICIENCY_STOPS.indexOf(ASSUMED_EFFICIENCY));
  const [target, setTarget] = useState("10 ppm");
  const [done, setDone] = useState<Readonly<Record<string, readonly (number | null)[]>>>({});
  const e = EFFICIENCY_STOPS[ei]!;
  //  The engine counts at the efficiency of the control as soon as it is set;
  //  an efficiency already counted is kept and is not run again.
  const requested = done[String(e)] === undefined ? e : null;
  const sets = useMemo(() => (requested === null ? []
    : TRAY_STOPS.map((n) => murphreeOverrides("trace", requested, n))), [requested]);
  const sweep = useMethodRunSweep(requested === null ? null : MURPHREE_WITNESS, sets,
    `trays-${requested}`, "choupoSolve");
  useEffect(() => {
    if (requested === null || sweep.busy || sweep.done !== TRAY_STOPS.length) return;
    if (sweep.errs.some((x) => x)) return;
    if (sweep.results.length !== TRAY_STOPS.length) return;
    const values = sweep.results.map((r) => distillateToluene(r));
    setDone((d) => (d[String(requested)] !== undefined ? d : { ...d, [String(requested)]: values }));
  }, [requested, sweep.busy, sweep.done, sweep.errs, sweep.results]);
  const spec = TARGETS.find((t) => t.label === target)!.value;
  const run: EngineRun = { mode: "live", case: MURPHREE_WITNESS, busy: sweep.busy };

  return (
    <Example n={2} title="Real trays for a ppm specification">
      <Group gap={6} wrap="wrap">
        <OriginMark of="engine" run={run}
          note={`${MURPHREE_WITNESS} as the trace column at every height from ${TRAY_STOPS[0]} to ${TRAY_STOPS[TRAY_STOPS.length - 1]} stages, the feed held ten stages above the bottom`} />
        <OriginMark of="page" arithmetic="the smallest height of the grid whose distillate meets the target; real trays = stages − 1 (the reboiler)" />
        <OriginMark of="assumption" assumed="the trace column, the grid of heights and the targets are the chapter's choices"
          set={["Murphree efficiency", "target"]} />
      </Group>
      <Box>
        <Group justify="space-between" gap={6}>
          <Text size="xs" c="dimmed">Murphree efficiency</Text>
          <Text size="xs" ff="monospace">E_MV = {e.toFixed(1)}</Text>
        </Group>
        <Slider size="xs" mt={4} value={ei} min={0} max={EFFICIENCY_STOPS.length - 1} step={1}
          label={null} onChange={setEi} marks={EFFICIENCY_STOPS.map((_, i) => ({ value: i }))} />
      </Box>
      <SegmentedControl size="xs" value={target} onChange={setTarget} style={{ alignSelf: "flex-start" }}
        data={TARGETS.map((t) => ({ value: t.label, label: t.label }))} />
      {sweep.busy && <Group gap={6}><Loader size="xs" /><Text size="xs">{sweep.done} of {TRAY_STOPS.length} runs done…</Text></Group>}
      {firstErr(sweep) && (
        <Alert color="red" variant="light" title="a run did not finish">
          <Text size="sm">{firstErr(sweep)}</Text>
        </Alert>
      )}
      {Object.keys(done).length === 0
        ? <Pending busy={false} what="The stage counts" />
        : (
          <Wide>
            <Table withTableBorder fz="xs" style={{ width: "auto" }}>
              <Table.Thead><Table.Tr><Table.Th>E_MV</Table.Th>
                <Table.Th>stages for {target} (reboiler counted)</Table.Th><Table.Th>real trays</Table.Th>
                <Table.Th>real trays × E_MV</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>
                {EFFICIENCY_STOPS.filter((x) => done[String(x)] !== undefined).map((x) => {
                  const n = smallestMeeting(TRAY_STOPS, done[String(x)]!, spec);
                  return (
                    <Table.Tr key={x}>
                      <Table.Td ff="monospace">{x.toFixed(1)}</Table.Td>
                      <Table.Td ff="monospace">{n ?? `more than ${TRAY_STOPS[TRAY_STOPS.length - 1]}`}</Table.Td>
                      <Table.Td ff="monospace">{n !== null ? n - 1 : ""}</Table.Td>
                      <Table.Td ff="monospace">{n !== null ? fmt((n - 1) * x, 3) : ""}</Table.Td>
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </Table>
          </Wide>
        )}
      <Text size="sm">
        Each efficiency set on the control adds a row. The last column is the product of the real
        trays and the efficiency: if the overall efficiency equaled the Murphree efficiency it
        would be the same in every row. The grid steps by two stages, so each count is good to two.
      </Text>
    </Example>
  );
}

// ---- Example 3: three correlations on one sieve tray -------------------------

function TrayEfficiencyBlock(): JSX.Element {
  const sets = useMemo(() => [[]], []);
  const [w0, w1, w2] = EFFICIENCY_WITNESSES;
  const runs = [
    useMethodRunSweep(w0!.witness, sets, "tray-0", "choupoSolve"),
    useMethodRunSweep(w1!.witness, sets, "tray-1", "choupoSolve"),
    useMethodRunSweep(w2!.witness, sets, "tray-2", "choupoSolve"),
  ];
  const sweeps = runs.map((r) => parseEfficiencySweep(r.results[0]?.csvFiles?.[SWEEP_CSV]));
  const busy = runs.some((r) => r.busy);
  const err = runs.map((r) => r.errs[0]).find((x) => x) ?? null;
  const at = sweeps.map((s) => (s ? atFs(s, COMPARE_FS) : null));
  const vals = at.flatMap((a) => (a ? [a.overall] : []));
  const spread = vals.length === EFFICIENCY_WITNESSES.length ? Math.max(...vals) - Math.min(...vals) : null;
  const inRange = YANAGI_14_34KPA.filter((p) => p.fs >= 1 && p.fs <= 2.05).map((p) => p.overall);
  const tabulated = YANAGI_14_34KPA.find((p) => p.source.includes("run 628"))!;
  const run: EngineRun = { mode: "live", case: EFFICIENCY_WITNESSES.map((w) => w.witness).join(", "), busy };
  const noFile = !busy && !err && runs.every((r) => r.results[0]) && sweeps.every((s) => !s);

  return (
    <Example n={3} title="Three correlations on one sieve tray">
      <Group gap={6} wrap="wrap">
        <OriginMark of="engine" run={run}
          note={`each line is the file ${SWEEP_CSV} its case writes: the tray column at total reflux at 21 vapor loads`} />
        <OriginMark of="reference"
          note="the points are the measurements of Yanagi and Sakata (1982)" />
        <OriginMark of="page" arithmetic="spread = largest − smallest E_O of the three correlations at one load" />
      </Group>
      <Text size="sm">
        A sieve tray with 14 % hole area in a 1.2 m test column, cyclohexane and n-heptane at
        34 kPa and total reflux. The engine computes the tray efficiency by each of the three
        correlations over the load range; the overall efficiency was measured on the same tray.
      </Text>
      {noFile && (
        <Alert color="gray" variant="light" title="nothing to compare">
          <Text size="sm">
            The runs finished and none carries the sweep file ({SWEEP_CSV}), so no curve is drawn.
          </Text>
        </Alert>
      )}
      {!sweeps.some((s) => s) && !noFile && <Pending busy={busy} err={err} what="The three efficiency curves" />}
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
                <Table.Tr><Table.Td>measured, {tabulated.source} at F_s = {tabulated.fs}</Table.Td>
                  <Table.Td ff="monospace">{fmt(tabulated.overall, 3)}</Table.Td><Table.Td /><Table.Td /><Table.Td /></Table.Tr>
              </Table.Tbody>
            </Table>
          </Wide>
          <Text {...MONO} data-example-arithmetic="">
            spread of E_O at F_s = {COMPARE_FS}: {fmt(Math.max(...vals), 3)} − {fmt(Math.min(...vals), 3)} ={" "}
            {fmt(spread, 2)};  measured range for F_s from 1 to 2: {fmt(Math.min(...inRange), 3)} to{" "}
            {fmt(Math.max(...inRange), 3)}.
          </Text>
          <Text size="sm">
            Within its normal load range the measured efficiency of this binary tray varies by less
            than the three correlations differ from one another at one load, and it falls only near
            flood. One efficiency is an adequate description of the tray; its value is the uncertain
            quantity. In each row the engine&rsquo;s overall efficiency lies below the mean Murphree
            efficiency of the trays.
          </Text>
        </>
      )}
    </Example>
  );
}

// ---- Example 4: the factor between HETP and H_OG -------------------------------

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
    <Example n={4} title="HETP from the height of a transfer unit">
      <Group gap={6} wrap="wrap">
        <OriginMark of={["reference", "page"]}
          note="Seader, Henley and Roper (2016) Eq. 7-87, for straight equilibrium and operating lines; the page evaluates the relation and runs nothing"
          arithmetic="HETP/H_OG = ln λ/(λ − 1)" set={["stripping factor λ"]} />
      </Group>
      <Box>
        <Group justify="space-between" gap={6}>
          <Text size="xs" c="dimmed">stripping factor λ = m V / L</Text>
          <Text size="xs" ff="monospace">λ = {fmt(lambda, 3)}</Text>
        </Group>
        <Slider size="xs" mt={4} mb="lg" value={e} min={-1} max={1} step={0.01} label={null} onChange={setE}
          marks={[{ value: -1, label: "0.1" }, { value: 0, label: "1" }, { value: 1, label: "10" }]} />
      </Box>
      <XYPlot ariaLabel="HETP over H_OG against lambda, logarithmic in lambda" xlog
        xLabel="stripping factor λ = m V / L [-]" yLabel="HETP / H_OG [-]" tight
        series={[
          { name: "HETP / H_OG = ln(λ)/(λ − 1)", color: "#2a78d6", line: curve },
          { name: "λ of the control", color: "#d4572a", points: [[lambda, f]] },
        ]} />
      <Text {...MONO} data-example-arithmetic="">
        λ = {fmt(lambda, 3)};  HETP/H_OG = ln λ/(λ − 1) = {fmt(f, 4)}.  Seader, Henley and Roper,
        Example 7.7: λ = 0.76, H_OG = 1.52 ft, HETP = 1.52 × {fmt(hetpOverHog(0.76), 4)} ={" "}
        {fmt(1.52 * hetpOverHog(0.76), 3)} ft (printed: 1.74 ft).
      </Text>
      <Text size="sm">
        At λ = 1 the HETP equals the height of a transfer unit. On either side the two differ,
        with the packing and its H<sub>OG</sub> unchanged.
      </Text>
    </Example>
  );
}

// ---- The page ---------------------------------------------------------------

export function EquilibriumOrRateBasedTool(): JSX.Element {
  // ---- the engine runs when the page opens: nothing waits for a button -----------
  const [design, setDesign] = useState(ASSUMED_EFFICIENCY.toFixed(1));
  const bulkSets = useMemo(() => EFFICIENCY_STOPS.map((e) => murphreeOverrides("bulk", e)), []);
  const traceSets = useMemo(() => EFFICIENCY_STOPS.map((e) => murphreeOverrides("trace", e)), []);
  const bulk = useMethodRunSweep(MURPHREE_WITNESS, bulkSets, "eff-bulk", "choupoSolve");
  const trace = useMethodRunSweep(MURPHREE_WITNESS, traceSets, "eff-trace", "choupoSolve");
  const bed = useCaseFilesRun(bedSingleRunCase, `hetp-bed:${HETP_BED_WITNESS}`, "choupoSolve");

  const colRun: EngineRun = { mode: "live", case: MURPHREE_WITNESS, busy: bulk.busy || trace.busy };
  const bedRun: EngineRun = { mode: "live", case: HETP_BED_WITNESS, busy: bed.busy };
  const xsOf = (s: MethodSweepState): (number | null)[] =>
    EFFICIENCY_STOPS.map((_, i) => distillateToluene(s.results[i] as RunResult | null | undefined));
  const xb = xsOf(bulk), xt = xsOf(trace);
  const lineOf = (xs: readonly (number | null)[]): XY[] =>
    EFFICIENCY_STOPS.flatMap((e, i): XY[] => (xs[i] != null ? [[e, xs[i]!]] : []));
  const iD = Math.max(1, EFFICIENCY_STOPS.findIndex((e) => e.toFixed(1) === design));
  const eD = EFFICIENCY_STOPS[iD]!, eLow = EFFICIENCY_STOPS[iD - 1]!;
  const ratioOf = (xs: readonly (number | null)[]): number | null => {
    const a = xs[iD], l = xs[iD - 1];
    return a != null && l != null && a > 0 ? l / a : null;
  };
  const rB = ratioOf(xb), rT = ratioOf(xt);
  const colErr = firstErr(bulk) ?? firstErr(trace);
  const colPending = <Pending busy={colRun.busy ?? false} err={colErr} what="The impurities" />;
  const columnMarks = (
    <Group gap={6} wrap="wrap">
      <OriginMark of="engine" run={colRun}
        note={`${MURPHREE_WITNESS} with nStages, feedStage, refluxRatio, distillateRate and murphreeEfficiency written in; the toluene mole fraction of the distillate stream`} />
      <OriginMark of="page" arithmetic={`ratio = x(E_MV = ${eLow.toFixed(1)})/x(E_MV = ${eD.toFixed(1)})`} />
      <OriginMark of="assumption" assumed="the two columns are the chapter's choices; they describe no plant"
        set={["design efficiency"]} />
    </Group>
  );

  // ---- the figure and its control, on the first screen ----------------------------
  const figure = (
    <Box data-demo="impurity-against-efficiency" p="xs" style={CARD}>
      {columnMarks}
      <Group align="flex-start" gap="md" wrap="wrap" mt={6}>
        <Stack gap={6} style={{ flex: "1 1 220px", minWidth: 200, maxWidth: 300 }}>
          <Text size="xs" c="dimmed">Design efficiency E_MV (compared with the value 0.1 below it)</Text>
          <SegmentedControl size="xs" value={design} onChange={setDesign}
            data={DESIGN_STOPS.map((e) => ({ value: e.toFixed(1), label: e.toFixed(1) }))} />
          <Text size="xs" c="dimmed">
            Benzene and toluene at 1.01325 bar, Wang-Henke method (constant molar overflow).
            Per-cent column: {SPECS.bulk.what}
          </Text>
          <Text size="xs" c="dimmed">Ppm column: {SPECS.trace.what}</Text>
        </Stack>
        <Box style={{ flex: "3 1 320px", minWidth: 0 }}>
          {lineOf(xb).length > 1 || lineOf(xt).length > 1 ? (
            <XYPlot ariaLabel="toluene in the distillate against the Murphree efficiency, logarithmic, two columns"
              xLabel="Murphree vapor efficiency E_MV [-]" yLabel="toluene in the distillate [mole fraction]" ylog
              series={[
                { name: "per-cent column (engine)", color: "#2a78d6", line: lineOf(xb), points: lineOf(xb) },
                { name: "ppm column (engine)", color: "#d4572a", line: lineOf(xt), points: lineOf(xt) },
              ]} />
          ) : colPending}
        </Box>
      </Group>
    </Box>
  );

  // ---- Example 1: the impurity for 0.1 of efficiency -------------------------------
  const exampleImpurity = (
    <Example n={1} title="Distillate impurity for 0.1 of efficiency">
      {columnMarks}
      {xb.every((x) => x === null) && xt.every((x) => x === null) ? colPending : (
        <>
          <Wide>
            <Table withTableBorder fz="xs" style={{ width: "auto" }}>
              <Table.Thead><Table.Tr><Table.Th>E_MV</Table.Th><Table.Th>per-cent column</Table.Th>
                <Table.Th>ppm column</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>
                {EFFICIENCY_STOPS.map((e, i) => (
                  <Table.Tr key={e}>
                    <Table.Td ff="monospace">{e.toFixed(1)}</Table.Td>
                    <Table.Td ff="monospace">{xb[i] != null ? asImpurity(xb[i]!) : bulk.errs[i] ? "did not run" : "…"}</Table.Td>
                    <Table.Td ff="monospace">{xt[i] != null ? asImpurity(xt[i]!) : trace.errs[i] ? "did not run" : "…"}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Wide>
          {rB !== null && rT !== null && (
            <Text {...MONO} data-example-arithmetic="">
              design E_MV = {eD.toFixed(1)}, actual {eLow.toFixed(1)}.  Per-cent column:{" "}
              {asImpurity(xb[iD - 1]!)} / {asImpurity(xb[iD]!)} = {fmt(rB, 3)}.  Ppm column:{" "}
              {asImpurity(xt[iD - 1]!)} / {asImpurity(xt[iD]!)} = {fmt(rT, 3)}.
            </Text>
          )}
          <Text size="sm">
            The toluene mole fraction of the distillate at each declared efficiency, and the factor
            by which it rises when the trays deliver 0.1 less than the design value. The equations
            are the same in the two columns; the ppm column has twice the stages, so the efficiency
            acts on more trays between the feed and the distillate.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Examples 5 and 6: the engine's rate-based bed ---------------------------------
  const prof = readBedProfile(bed.result);
  const seg = readBedSegment(bed.result);
  const bedPending = (
    <Pending busy={bed.busy} what="The numbers of this example"
      err={bed.err ?? (!bed.busy && bed.result && !prof ? "The run published no segment profile with m, V, L and H_OG." : null)} />
  );
  const fluxMin = bedKpi(bed.result, "fluxRatio_min"), fluxMax = bedKpi(bed.result, "fluxRatio_max");
  const shareMin = bedKpi(bed.result, "liquidFilmShare_min"), shareMax = bedKpi(bed.result, "liquidFilmShare_max");
  const exampleFilms = (
    <Example n={5} title="Interface and film resistances of the engine's bed">
      <Group gap={6} wrap="wrap">
        <OriginMark of="engine" run={bedRun}
          note={`${HETP_BED_WITNESS} run at its declared F-factor, without its F-factor sweep: the segment profile and the KPIs`} />
        <OriginMark of="page" arithmetic="λ = m V/L;  H_G + λ H_L;  differences of published mole fractions and temperatures" />
      </Group>
      <Text size="sm">
        A packed bed of 2.2 m in 100 segments, separating p-xylene from o-xylene at total
        reflux and 0.10 bar at the top. The segment at mid-height is read from the engine&rsquo;s profile.
      </Text>
      {!seg || !prof ? bedPending : (
        <>
          <Wide>
            <Table withTableBorder fz="xs" style={{ width: "auto" }}>
              <Table.Thead><Table.Tr><Table.Th>at z = {fmt(seg.z, 3)} m from the top</Table.Th>
                <Table.Th>vapor</Table.Th><Table.Th>interface</Table.Th><Table.Th>liquid</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>
                <Table.Tr><Table.Td>mole fraction of {seg.light}, vapor side</Table.Td>
                  <Table.Td ff="monospace">{fmt(seg.y, 4)}</Table.Td><Table.Td ff="monospace">{fmt(seg.yI, 4)}</Table.Td><Table.Td /></Table.Tr>
                <Table.Tr><Table.Td>mole fraction of {seg.light}, liquid side</Table.Td>
                  <Table.Td /><Table.Td ff="monospace">{fmt(seg.xI, 4)}</Table.Td><Table.Td ff="monospace">{fmt(seg.x, 4)}</Table.Td></Table.Tr>
                <Table.Tr><Table.Td>temperature [K]</Table.Td>
                  <Table.Td ff="monospace">{fmt(seg.TV, 6)}</Table.Td><Table.Td ff="monospace">{fmt(seg.TI, 6)}</Table.Td>
                  <Table.Td ff="monospace">{fmt(seg.TL, 6)}</Table.Td></Table.Tr>
              </Table.Tbody>
            </Table>
          </Wide>
          <Text {...MONO} data-example-arithmetic="">
            vapor-film driving force y_I − y = {fmt(seg.yI - seg.y, 3)};  liquid-film driving force
            {" "}x − x_I = {fmt(seg.x - seg.xI, 3)};  m = {fmt(seg.m, 4)};  H_G = {fmt(seg.HG, 4)} m;
            {" "}H_L = {fmt(seg.HL, 4)} m;  H_OG = {fmt(seg.HOG, 4)} m;  liquid-film share
            {" "}λ H_L/H_OG = {fmt(seg.share, 3)}.
          </Text>
          <Text size="sm">
            The liquid film carries {fmt(100 * seg.share, 3)} % of the resistance in this segment
            {shareMin !== null && shareMax !== null && <> ({fmt(100 * shareMin, 3)} to {fmt(100 * shareMax, 3)} % along the bed)</>}:
            the separation is controlled by the vapor film.
            {fluxMin !== null && fluxMax !== null && (
              <> The ratio of the two molar fluxes, −N(heavy)/N(light), runs from {fmt(fluxMin, 4)} to{" "}
                {fmt(fluxMax, 4)}: the interface energy balance gives a transfer close to, and different
                from, equimolar counter-diffusion.</>
            )}
          </Text>
        </>
      )}
    </Example>
  );

  const n = prof ? prof.z.length : 0;
  const hMin = prof ? Math.min(...prof.hetpLocal) : NaN, hMax = prof ? Math.max(...prof.hetpLocal) : NaN;
  const lMin = prof ? Math.min(...prof.lambda) : NaN, lMax = prof ? Math.max(...prof.lambda) : NaN;
  const hMean = prof ? prof.hetpLocal.reduce((a, b) => a + b, 0) / n : NaN;
  const pts = (ys: readonly number[]): XY[] => (prof ? prof.z.map((z, k): XY => [z, ys[k]!]) : []);
  const exampleProfile = (
    <Example n={6} title="Stripping factor and local HETP along the bed">
      <Group gap={6} wrap="wrap">
        <OriginMark of="engine" run={bedRun}
          note={`${HETP_BED_WITNESS}: the columns m, V, L and HOG of the segment profile, and the KPI HETP`} />
        <OriginMark of="page" arithmetic="λ_k = m_k V_k/L_k;  HETP_k = H_OG,k ln λ_k/(λ_k − 1);  spread = (max − min)/mean" />
      </Group>
      {!prof ? bedPending : (
        <>
          <XYPlot ariaLabel="stripping factor against distance from the top of the bed"
            xLabel="distance from the top of the bed z [m]" yLabel="stripping factor λ = m V / L [-]" tight
            series={[{ name: "λ (engine's m, V, L)", color: "#2a78d6", line: pts(prof.lambda) }]} />
          <XYPlot ariaLabel="H_OG and the local HETP against distance from the top of the bed"
            xLabel="distance from the top of the bed z [m]" yLabel="height [m]" tight
            series={[
              { name: "H_OG (engine)", color: "#8a5cd6", line: pts(prof.hog) },
              { name: "local HETP = H_OG ln(λ)/(λ − 1) (page)", color: "#d4572a", line: pts(prof.hetpLocal) },
              ...(prof.hetpBed !== null ? [{
                name: "HETP of the bed, height over Fenske stages (engine)", color: "var(--mantine-color-gray-7)",
                line: [[prof.z[0]!, prof.hetpBed], [prof.z[n - 1]!, prof.hetpBed]] as XY[],
              }] : []),
            ]} />
          <Text {...MONO} data-example-arithmetic="">
            λ from {fmt(lMin, 3)} to {fmt(lMax, 3)};  H_OG from {fmt(prof.hog[0]!, 4)} m (top) to{" "}
            {fmt(prof.hog[n - 1]!, 4)} m (bottom);  local HETP from {fmt(prof.hetpLocal[0]!, 4)} m (top) to{" "}
            {fmt(prof.hetpLocal[n - 1]!, 4)} m (bottom);  spread (max − min)/mean ={" "}
            {fmt(100 * (hMax - hMin) / hMean, 3)} %
            {prof.hetpBed !== null && <>;  HETP of the bed = {fmt(prof.hetpBed, 4)} m</>}.
          </Text>
          <Text size="sm">
            {lMin < 1 && lMax > 1
              ? "The stripping factor crosses 1 inside the bed. "
              : "The stripping factor stays on one side of 1 in this bed. "}
            From the top to the bottom H<sub>OG</sub> rises and the local HETP falls, because the
            factor ln λ/(λ − 1) falls faster than H<sub>OG</sub> rises. The single HETP the engine
            reports for the bed is an average over these local values.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- the published comparisons and the choice of model -----------------------------
  const findings = (
    <Panel title="published comparisons" origin="reference"
      originNote="each entry was read in the paper it names, listed under References; the Pelkonen paper was not opened for this page and is cited from reading notes">
      <Stack gap={8}>
        {REFERENCE_FINDINGS.map((f) => (
          <Box key={f.source} px="sm" py={6}
            style={{ borderLeft: "3px solid var(--mantine-color-default-border)", overflowWrap: "anywhere" }}>
            <Text size="sm" fw={600}>{f.source}</Text>
            <Text size="sm"><Text span c="dimmed" size="xs">compared · </Text>{f.setting}</Text>
            <Text size="sm"><Text span c="dimmed" size="xs">found · </Text>{f.found}</Text>
            {f.quote && <Text size="sm" fs="italic">&ldquo;{f.quote}&rdquo;</Text>}
          </Box>
        ))}
      </Stack>
    </Panel>
  );
  const selection = (
    <Panel title="selection table" origin={["engine", "reference"]}
      originNote="every row names its origin: an example of this chapter or a paper; papers cited from reading notes are marked so">
      <Stack gap={8}>
        {DECISION_ROWS.map((r) => (
          <Box key={r.situation} px="sm" py={6}
            style={{ borderLeft: "3px solid var(--mantine-color-default-border)", overflowWrap: "anywhere" }}>
            <Text size="sm" fw={600}>{r.situation}</Text>
            <Text size="sm"><Text span c="dimmed" size="xs">model · </Text>{r.use}</Text>
            <Text size="sm"><Text span c="dimmed" size="xs">basis · </Text>{r.why}</Text>
            <Text size="sm"><Text span c="dimmed" size="xs">origin · </Text>{r.origin}</Text>
          </Box>
        ))}
      </Stack>
    </Panel>
  );
  const costs = (
    <Panel title="requirements and cost of each model" origin={["engine", "reference"]}
      originNote="each sentence names its origin; papers cited from reading notes, not opened for this page, are marked so">
      <Stack gap={6}>
        {EQ_RB_COSTS.map((c) => (
          <Text key={c.text} size="sm">
            <TexText text={c.text} />{" "}
            <Text span c="dimmed" size="xs">({c.origin})</Text>
          </Text>
        ))}
      </Stack>
    </Panel>
  );

  // ---- the chapter: one section per quantity or method, titled by it ------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, k: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: EQ_RB_STEPS.find((s) => s.n === k)!.title, pieces: [{ kind: "step", n: k }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "murphree", title: EQ_RB_STEPS[0]!.title,
      pieces: [bench(figure), { kind: "step", n: 1 }, bench(exampleImpurity)] },
    section("overall", 2, bench(<TrayCountBlock />)),
    section("point", 3, bench(<TrayEfficiencyBlock />)),
    section("hetp", 4, bench(<LambdaBlock />), bench(<PackingHetpSweep />)),
    section("rate-based", 5, bench(exampleFilms)),
    section("local-hetp", 6, bench(exampleProfile)),
    section("feed-products", 7, bench(<FeedColumnCard />)),
    section("published", 8, bench(findings)),
    section("choice", 9, bench(selection), bench(costs)),
    { id: "worked-problem", title: "Worked problem", pieces: [bench(<FeedColumnProblem />)] },
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Equilibrium-stage and rate-based models of a column",
    question: EQ_RB_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Trays delivering E<sub>MV</sub> = {eLow.toFixed(1)} in a column designed with {eD.toFixed(1)}:
          the toluene in the distillate is multiplied by{" "}
          {rB === null ? "…" : fmt(rB, 3)} on the per-cent column and by {rT === null ? "…" : fmt(rT, 3)} on
          the ppm column.
        </Text>
        <OriginMark of="engine" run={colRun} note={`${MURPHREE_WITNESS}, two columns at two declared efficiencies`} />
        <OriginMark of="page" arithmetic="the ratio of two published mole fractions" />
      </Group>
    ),
    steps: EQ_RB_STEPS, quiz: EQ_RB_QUIZ, limits: EQ_RB_LIMITS,
    blocks,
  };
  return <LessonDocument tool="equilibrium-or-rate-based" doc={doc} />;
}
