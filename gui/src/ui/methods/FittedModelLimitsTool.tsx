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
  FittedModelLimitsTool (EduTools, family Mixtures): the chapter "Validity of
  fitted activity-coefficient models", in the handbook form (C535,
  docs/design/c535-handbook-chapter.md).

  WHAT THE READER DOES, in one sentence: an engineer holding an activity model
  with regressed parameters looks up which uses its data support, and by which
  test or relation each use is judged.

  WHERE EVERY NUMBER COMES FROM.
    engine, live      two shipped cases run unchanged by choupoProps when the
                      page opens: props/compare/compare_vle_etoh_water (its
                      vleConsistency operation: diagnostics and consistency.csv)
                      and props/scan/nrtl_ternary_ethanol_water_benzene (five
                      tie-line flashes of the shipped extended-NRTL set).
                      Until a run finishes, the stored result of the SAME case
                      is drawn (same columns, engine commit recorded), and the
                      origin mark says which is on screen.
    engine, recorded  gui/src/case/fittedModelLimitsRecorded.json, block
                      `engine`, written by
                      bin/curate/c551_fitted_model_limits_table.py: activity
                      coefficients at x = 0.001 and a liquid-liquid scan on the
                      catalogue pairs (scratch copies of shipped cases with the
                      model replaced), and the windows the pair records declare.
    reference         the measured layers of five tie lines (read by the script
                      from the header of the shipped case) and the architect's
                      note on the fit (block `measurement`).
    page              percent deviations, ratios, kelvin outside a window, the
                      excess enthalpy two activity coefficients imply:
                      case/fittedModelLimits.ts, no physics.
  The selector of Example 7 walks the recorded table; it runs nothing.

  Theory: \label{ch:fitted-model-limits} in docs/theoryGuide.tex.
\*---------------------------------------------------------------------------*/

import { useMemo, useState, type ReactNode } from "react";
import { Box, Group, SegmentedControl, Stack, Table, Text, Title } from "@mantine/core";

import { OriginMark, type OriginKind } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { XYPlot } from "./AdsorptionIsothermsTool.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  FITTED_LIMITS_LIMITS, FITTED_LIMITS_OPENING, FITTED_LIMITS_QUIZ, FITTED_LIMITS_STEPS,
} from "./fittedModelLimitsLesson.js";
import {
  ENGINE, MEASUREMENT, PAIR_IDS, alphaRow, alphaRows, deviationPercent, impliedExcessEnthalpy,
  outsideWindowBy, pairWindow, parseConsistencyCsv, parseTieLineCsv, partitionFromTrace, partitionOf,
  recordedPoints, recordedTieLines, spreadPercent, traceGammaNeeded,
  type ConsistencyPoint, type TieLine,
} from "../../case/fittedModelLimits.js";
import { useMethodRun, type DictOverride } from "../../case/methodRun.js";

const GRID = "var(--mantine-color-default-border)";
const NO_OVERRIDES: readonly DictOverride[] = [];

const f = (v: number, d: number): string => v.toFixed(d);
const signed = (v: number, d = 0): string => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(d)} %`;
const band = (b: readonly number[]): string => `${signed(b[0]!)} to ${signed(b[1]!)}`;

/** A worked example: headed "Example n", standing where its quantity is
 *  defined, with the origin of its numbers at its head. */
function Example({ n, title, origin, run, note, arithmetic, children }: {
  n: number; title: string; origin: OriginKind | readonly OriginKind[];
  run?: EngineRun; note?: ReactNode; arithmetic?: ReactNode; children: ReactNode;
}): JSX.Element {
  return (
    <Box px="sm" py="sm" data-example={n} data-fitted-limits-card={n}
      style={{ border: `1px solid ${GRID}`, borderRadius: 6 }}>
      <Title order={5} mb={4}>Example {n}. {title}</Title>
      <Box mb={8}><OriginMark of={origin} run={run} note={note} arithmetic={arithmetic} /></Box>
      <Stack gap={10}>{children}</Stack>
    </Box>
  );
}

/** The live run of a shipped case when it has finished, the stored run of the
 *  same case until then. */
function runOf(caseId: string, live: boolean, busy: boolean): EngineRun {
  return live || busy
    ? { mode: "live", case: caseId, busy, runKey: live ? "done" : "pending" }
    : { mode: "recorded", case: caseId, commit: ENGINE.engineCommit };
}

function RunStatus({ err }: { err: string | null }): JSX.Element | null {
  if (!err) return null;
  return (
    <Text size="xs" c="dimmed" data-fitted-limits-run-error="">
      The live run did not finish ({err}); the stored result of the same case is shown.
    </Text>
  );
}

const BH = "var(--mantine-color-blue-7)", VF = "var(--mantine-color-orange-8)", PAIRS = "var(--mantine-color-gray-6)", SET = "var(--mantine-color-green-8)";

export function FittedModelLimitsTool(): JSX.Element {
  const [alpha, setAlpha] = useState<string>(String(MEASUREMENT.chosenAlphaEB));

  // ---- the two live runs (shipped cases, unchanged) ---------------------------
  const cons = ENGINE.consistency;
  const ship = ENGINE.shippedSet;
  const consRun = useMethodRun(cons.case, NO_OVERRIDES, "fitted-model-limits", "choupoProps");
  const shipRun = useMethodRun(ship.case, NO_OVERRIDES, "fitted-model-limits", "choupoProps");

  const liveCons = useMemo(() => {
    const d = consRun.result?.operationResults?.find((o) => o.name === cons.operation)?.diagnostics;
    const csv = consRun.result?.csvFiles?.[cons.csv];
    const pts = csv ? parseConsistencyCsv(csv) : null;
    const need = ["n_points", "herington_D", "herington_J", "herington_pass", "gd_max_resid",
      "gd_mean_resid", "gamma1_inf", "gamma2_inf"];
    if (!d || !pts || need.some((k) => typeof d[k] !== "number")) return null;
    return { d: d as Record<string, number>, pts };
  }, [consRun.result, cons.operation, cons.csv]);

  const liveTies = useMemo((): TieLine[] | null => {
    const files = shipRun.result?.csvFiles;
    if (!files) return null;
    const out: TieLine[] = [];
    for (const t of recordedTieLines()) {
      const csv = files[`${t.name}.csv`];
      const layers = csv ? parseTieLineCsv(csv) : null;
      if (!layers) return null;
      out.push({ ...t, engine: layers });
    }
    return out;
  }, [shipRun.result]);

  const c = liveCons
    ? { nPoints: liveCons.d["n_points"]!, D: liveCons.d["herington_D"]!, J: liveCons.d["herington_J"]!,
        pass: liveCons.d["herington_pass"]! > 0.5, gdMax: liveCons.d["gd_max_resid"]!,
        gdMean: liveCons.d["gd_mean_resid"]!, g1: liveCons.d["gamma1_inf"]!, g2: liveCons.d["gamma2_inf"]! }
    : { nPoints: cons.nPoints, D: cons.heringtonD, J: cons.heringtonJ, pass: cons.heringtonPass,
        gdMax: cons.gdMaxResid, gdMean: cons.gdMeanResid, g1: cons.gammaInfEthanol, g2: cons.gammaInfWater };
  const pts: readonly ConsistencyPoint[] = liveCons?.pts ?? recordedPoints();
  const ties: readonly TieLine[] = liveTies ?? recordedTieLines();
  const consEngine = runOf(cons.case, liveCons !== null, consRun.busy);
  const shipEngine = runOf(ship.case, liveTies !== null, shipRun.busy);

  const T = ENGINE.T_K;
  const g = ENGINE.traceGamma;
  const scan = ENGINE.ternaryPairsOnly;
  const fam = scan.families;
  const dTrace = partitionFromTrace(g.ethanolInWater, g.ethanolInBenzene);
  const recordedRun = (caseId: string): EngineRun => ({ mode: "recorded", case: caseId, commit: ENGINE.engineCommit });

  // ---- the chapter's figure: the partition of ethanol, measured and computed ---
  const fitted = ties.filter((t) => t.role === "fitted");
  const heldOut = ties.filter((t) => t.role !== "fitted");
  const xy = (ls: readonly TieLine[], which: "measured" | "engine"): [number, number][] =>
    ls.map((t) => [t[which].aqueous[0]!, partitionOf(t[which])]);
  const tieRows = ties.map((t) => {
    const dm = partitionOf(t.measured), de = partitionOf(t.engine);
    return { t, dm, de, dev: deviationPercent(de, dm) };
  });
  const devBand = (role: "fitted" | "heldOut"): number[] => {
    const v = tieRows.filter((r) => (r.t.role === "fitted") === (role === "fitted")).map((r) => r.dev);
    return [Math.min(...v), Math.max(...v)];
  };
  const figure = (
    <Box data-fitted-limits-figure="">
      <OriginMark of={["engine", "reference"]} run={shipEngine}
        note={`points of the shipped set: ${ship.case}; grey line: stored liquid-liquid scan of a scratch copy of ${scan.case} with NRTL on the three catalogue pairs (engine commit ${ENGINE.engineCommit}); measured layers: ${ship.measuredFrom}`} />
      <Box mt={6}>
        <XYPlot ariaLabel="Partition of ethanol between the benzene-rich and the water-rich liquid against the mole fraction of ethanol in the water-rich liquid"
          xLabel="mole fraction of ethanol in the water-rich liquid"
          yLabel="partition of ethanol D (mole fraction, benzene-rich over water-rich)"
          series={[
            { name: "measured, Bancroft and Hubard (fitted set)", color: BH, points: xy(fitted, "measured") },
            { name: "measured, Varteressian and Fenske (held out)", color: VF, points: xy(heldOut, "measured") },
            { name: "engine, three catalogue pairs", color: PAIRS,
              line: scan.diluteFamily.points.map((p): [number, number] => [p.xAq, p.D]) },
            { name: "engine, shipped set with ternary terms", color: SET, points: xy(ties, "engine") },
          ]} />
      </Box>
      <Text size="xs" c="dimmed" mt={4}>
        {f(T, 2)} K. The line of the catalogue pairs ends at {f(scan.diluteFamily.xAqMax, 3)}: beyond
        it the scan on those pairs finds tie lines to a third liquid (Example 5). The measured points are
        the five tie lines the shipped case prints in its header, of the twelve and thirteen the two
        papers report.
      </Text>
      <RunStatus err={shipRun.err} />
    </Box>
  );

  // ---- Example 1: the windows ------------------------------------------------
  const example1 = (
    <Example n={1} title={`Fit windows of the three pair records against ${f(T, 2)} K`}
      origin={["reference", "page"]}
      note="method and window: the provenance and validity blocks of the pair records under data/standards/parameters/NRTL/ (the set a case reads by default); kelvin outside the window: this page's subtraction"
      arithmetic="outside by = T_min − T below the window, T − T_max above it, 0 inside">
      <Table withTableBorder withColumnBorders fz="xs" data-fitted-limits-table="windows">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>pair</Table.Th><Table.Th>regression, as the record names it</Table.Th>
            <Table.Th>declared window</Table.Th><Table.Th>α</Table.Th><Table.Th>{f(T, 2)} K</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {PAIR_IDS.map((id) => {
            const w = pairWindow(id);
            const out = outsideWindowBy(T, w.Tmin_K, w.Tmax_K);
            return (
              <Table.Tr key={id} data-pair={id}>
                <Table.Td>{id}</Table.Td>
                <Table.Td>{w.method}</Table.Td>
                <Table.Td>{f(w.Tmin_K, 2)} to {f(w.Tmax_K, 2)} K</Table.Td>
                <Table.Td>{f(w.alpha, 2)}</Table.Td>
                <Table.Td>{out === 0 ? "inside" : `${f(out, 1)} K outside`}</Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </Table>
      <Text size="sm">
        T_bubble is a regression to bubble temperatures, HE adds measured excess enthalpies and LLE
        liquid-liquid tie lines. A tie line of the ternary at {f(T, 2)} K uses the ethanol-benzene pair
        {" "}{f(outsideWindowBy(T, pairWindow("ethanol-benzene").Tmin_K, pairWindow("ethanol-benzene").Tmax_K), 1)} K
        below its window, with a third component present, for a kind of equilibrium other than the one
        regressed. The other two pairs are inside their windows.
      </Text>
    </Example>
  );

  // ---- Example 2: the area test (live) ---------------------------------------
  const example2 = (
    <Example n={2} title="Area test of a measured ethanol-water set at 101.325 kPa" origin="engine"
      run={consEngine}
      note={`operation ${cons.operation} of ${cons.case}; measured set: ${cons.datasetSource}`}>
      <XYPlot ariaLabel="Logarithm of the ratio of the two activity coefficients computed from the measured points, against the liquid mole fraction of ethanol"
        xLabel="liquid mole fraction of ethanol, x₁" yLabel="ln(γ₁/γ₂), ethanol over water" yZero
        series={[{ name: "from the measured points", color: BH,
          points: pts.map((p): [number, number] => [p.x1, p.lnRatio]),
          line: pts.map((p): [number, number] => [p.x1, p.lnRatio]) }]} />
      <Table withTableBorder withColumnBorders fz="xs" data-fitted-limits-table="consistency">
        <Table.Tbody>
          <Table.Tr><Table.Td>measured points used (0 &lt; x₁ &lt; 1)</Table.Td><Table.Td>{f(c.nPoints, 0)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>net area D</Table.Td><Table.Td>{f(c.D, 1)} %</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>allowance for the temperature range J</Table.Td><Table.Td>{f(c.J, 1)} %</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>|D − J| (criterion: below 10)</Table.Td>
            <Table.Td>{f(Math.abs(c.D - c.J), 1)}: {c.pass ? "passes" : "fails"}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>slope residual of the point test, mean and largest</Table.Td>
            <Table.Td>{f(c.gdMean, 3)} and {f(c.gdMax, 3)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>γ at the most dilute measured point: ethanol, water</Table.Td>
            <Table.Td>{f(c.g1, 2)} and {f(c.g2, 2)}</Table.Td></Table.Tr>
        </Table.Tbody>
      </Table>
      <Text size="sm">
        The positive and the negative lobe of the curve nearly cancel: the net area is {f(c.D, 1)} % of the
        total, against an allowance of {f(c.J, 1)} % for the temperature range of the isobar. The slope
        residual is in units of ln γ per unit mole fraction and would be zero for exact isothermal data.
        The most dilute ethanol point is at x₁ = {f(pts[0]!.x1, 3)}, so the first γ of the last row is a
        value near infinite dilution at the bubble temperature of that point, a measured one.
      </Text>
      <RunStatus err={consRun.err} />
    </Example>
  );

  // ---- Example 3: the two dilute-end activity coefficients (recorded) ---------
  const example3 = (
    <Example n={3} title={`Activity coefficient of ethanol at a mole fraction of ${g.x}`} origin="engine"
      run={recordedRun(g.case)}
      note="scratch copies of the case with the components and the model replaced: ethanol with water and ethanol with benzene, NRTL on the catalogue pair; γ = activity / mole fraction on the scan's grid">
      <Table withTableBorder withColumnBorders fz="xs" data-fitted-limits-table="trace">
        <Table.Thead>
          <Table.Tr><Table.Th>solvent</Table.Th><Table.Th>γ of ethanol at x = {g.x}, {f(T, 2)} K</Table.Th>
            <Table.Th>pair at {f(T, 2)} K</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          <Table.Tr><Table.Td>water</Table.Td><Table.Td>{f(g.ethanolInWater, 2)}</Table.Td><Table.Td>inside its window</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>benzene</Table.Td><Table.Td>{f(g.ethanolInBenzene, 2)}</Table.Td>
            <Table.Td>below its window (Example 1)</Table.Td></Table.Tr>
        </Table.Tbody>
      </Table>
      <Text size="sm">
        Both values are read at a mole fraction of {g.x}, the first node of the scan&apos;s grid, and stand
        for the infinite-dilution limit. Neither regression contained a measurement of the dilute end
        itself.
      </Text>
    </Example>
  );

  // ---- Example 4: the temperature slope the pair carries (recorded + page) -----
  const [lo, hi] = g.overWindow;
  const hE = impliedExcessEnthalpy(lo!.ethanolInBenzene, lo!.T_K, hi!.ethanolInBenzene, hi!.T_K);
  const hEdown = impliedExcessEnthalpy(g.ethanolInBenzene, T, lo!.ethanolInBenzene, lo!.T_K);
  const example4 = (
    <Example n={4} title="Temperature slope carried by the ethanol-benzene pair" origin={["engine", "page"]}
      run={recordedRun(g.case)}
      note="γ: the scratch copy of Example 3 at three temperatures; the excess enthalpy is this page's arithmetic on two of them"
      arithmetic="h̄ᴱ = R ln[γ(T₁)/γ(T₂)] / (1/T₁ − 1/T₂), R = 8.314462618 J/(mol K)">
      <Table withTableBorder withColumnBorders fz="xs" data-fitted-limits-table="slope">
        <Table.Thead>
          <Table.Tr><Table.Th>T, K</Table.Th><Table.Th>γ of ethanol at x = {g.x} in benzene</Table.Th><Table.Th>position</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          <Table.Tr><Table.Td>{f(T, 2)}</Table.Td><Table.Td>{f(g.ethanolInBenzene, 2)}</Table.Td>
            <Table.Td>{f(lo!.T_K - T, 1)} K below the window</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>{f(lo!.T_K, 2)}</Table.Td><Table.Td>{f(lo!.ethanolInBenzene, 2)}</Table.Td><Table.Td>lower end of the window</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>{f(hi!.T_K, 2)}</Table.Td><Table.Td>{f(hi!.ethanolInBenzene, 2)}</Table.Td><Table.Td>upper end of the window</Table.Td></Table.Tr>
        </Table.Tbody>
      </Table>
      <Text size="sm" data-fitted-limits-slope="">
        Across the window the two values imply a partial molar excess enthalpy of ethanol at high dilution
        in benzene of {f(hE / 1000, 1)} kJ/mol; from {f(T, 2)} K to the lower end of the window, {" "}
        {f(hEdown / 1000, 1)} kJ/mol. This record holds a_ij = a_ji = 0, so τ = b/T and the slope is fixed
        by the same two numbers that set the magnitude of τ on the isobar. The regression contained
        bubble temperatures over {f(hi!.T_K - lo!.T_K, 1)} K and no calorimetric data: the factor of{" "}
        {f(g.ethanolInBenzene / lo!.ethanolInBenzene, 2)} between the value at {f(T, 2)} K and the value at
        the lower end of the window is produced by the model form, and a measured excess enthalpy at high
        dilution is the datum that would confirm or correct it.
      </Text>
    </Example>
  );

  // ---- Example 5: the dilute partition from the catalogue pairs ---------------
  const example5 = (
    <Example n={5} title="Dilute partition of ethanol from the three catalogue pairs"
      origin={["engine", "page", "reference"]} run={recordedRun(scan.case)}
      note={`scan: scratch copy of the case with NRTL on the three catalogue pairs (${scan.scan}); activity coefficients: Example 3; ratios and percentages: this page; measured partitions: the two cited papers, as the architect's note gives them`}
      arithmetic="D from the limit = γ(in water) / γ(in benzene); deviation = 100 (D engine / D measured − 1); γ required = γ(in water) / D measured">
      <Text size="sm">
        Ratio of the two values of Example 3: D = {f(g.ethanolInWater, 2)} / {f(g.ethanolInBenzene, 2)} ={" "}
        {f(dTrace, 2)}.
      </Text>
      <Table withTableBorder withColumnBorders fz="xs" data-fitted-limits-table="dilute">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>measured set</Table.Th><Table.Th>ethanol in the water-rich liquid</Table.Th>
            <Table.Th>measured D</Table.Th><Table.Th>engine, catalogue pairs, ternary scan</Table.Th>
            <Table.Th>deviation</Table.Th><Table.Th>γ of ethanol in benzene that gives the measured D</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {MEASUREMENT.diluteEnd.map((m) => {
            const e = scan.DAt.find((r) => Math.abs(r.xAq - m.xAq) < 1e-9)?.D ?? null;
            return (
              <Table.Tr key={m.source} data-dilute={m.xAq}>
                <Table.Td>{m.source}</Table.Td>
                <Table.Td>{f(m.xAq, 3)}</Table.Td>
                <Table.Td>{f(m.D, 3)}</Table.Td>
                <Table.Td>{e === null ? "outside this family of tie lines" : f(e, 3)}</Table.Td>
                <Table.Td>{e === null ? "" : signed(deviationPercent(e, m.D))}</Table.Td>
                <Table.Td>{f(traceGammaNeeded(g.ethanolInWater, m.D), 1)}</Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </Table>
      <Text size="sm">
        The scan of the ternary at {f(T, 2)} K draws {fam["aqueous-organic"]} tie lines between a
        water-rich and a benzene-rich liquid, up to {f(scan.diluteFamily.xAqMax, 3)} of ethanol in the
        water-rich liquid; along them D runs from {f(scan.diluteFamily.DAtMin, 2)} to{" "}
        {f(scan.diluteFamily.DAtMax, 2)}, close to the ratio of the two dilute-end values. Beyond that
        composition the scan draws {fam["aqueous-middle"]} and {fam["middle-organic"]} tie lines that end
        on a liquid of intermediate composition: a third liquid, where the measured diagram has one
        two-liquid region up to the plait point. The partition the three pairs give together is too high
        at both measured points, and the last column
        gives the dilute-end activity coefficient in benzene that the measurements require, against{" "}
        {f(g.ethanolInBenzene, 2)} from the pair.
      </Text>
    </Example>
  );

  // ---- Example 6: the shipped set on five tie lines (live) --------------------
  const example6 = (
    <Example n={6} title="Five tie lines with the shipped set of pairs and ternary terms"
      origin={["engine", "page", "reference"]} run={shipEngine}
      note={`liquid-liquid flashes b01, b06, b12, v01, v09 of ${ship.case}, each at the midpoint of a measured tie line; measured layers: ${ship.measuredFrom}; D and its deviation: this page`}
      arithmetic="D = x(ethanol, benzene-rich) / x(ethanol, water-rich); deviation = 100 (D engine / D measured − 1)">
      <Table withTableBorder withColumnBorders fz="xs" data-fitted-limits-table="tielines">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>tie line</Table.Th><Table.Th>measured by</Table.Th><Table.Th>in the regression</Table.Th>
            <Table.Th>ethanol in the water-rich liquid: measured, engine</Table.Th>
            <Table.Th>D measured</Table.Th><Table.Th>D engine</Table.Th><Table.Th>deviation</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {tieRows.map(({ t, dm, de, dev }) => (
            <Table.Tr key={t.name} data-tieline={t.name}>
              <Table.Td>{t.name}</Table.Td>
              <Table.Td>{t.source}</Table.Td>
              <Table.Td>{t.role === "fitted" ? "fitted" : "held out"}</Table.Td>
              <Table.Td>{f(t.measured.aqueous[0]!, 4)}, {f(t.engine.aqueous[0]!, 4)}</Table.Td>
              <Table.Td>{f(dm, 3)}</Table.Td>
              <Table.Td>{f(de, 3)}</Table.Td>
              <Table.Td>{signed(dev, 1)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      <Text size="sm">
        On these three fitted lines the deviation of D is {band(devBand("fitted"))}; on the two held out,{" "}
        {band(devBand("heldOut"))}. The most dilute held-out line carries the largest error, and the two
        laboratories differ from each other by{" "}
        {f(spreadPercent(MEASUREMENT.diluteEnd[0]!.D, MEASUREMENT.diluteEnd[1]!.D), 0)} % in D at that end
        (Example 5, measured column; its values are those of the architect&apos;s note, and D measured
        here is the ratio of the layers the case prints to four decimals). The engine evaluates the set
        and flashes the feeds; the regression of the set was made outside it.
      </Text>
      <RunStatus err={shipRun.err} />
    </Example>
  );

  // ---- Example 7: the non-randomness factor tried in the fit (reference) ------
  const row = alphaRow(Number(alpha)) ?? alphaRows()[0]!;
  const pp = MEASUREMENT.plaitPoint;
  const example7 = (
    <Example n={7} title="Non-randomness factor of ethanol-benzene in the ternary regression"
      origin="reference"
      note={`${MEASUREMENT.origin} Fitted tie lines: ${MEASUREMENT.sources.fitted}. Held out: ${MEASUREMENT.sources.notFitted}.`}>
      <Text size="sm" data-fitted-limits-reference="">
        A record of the regression, transcribed from the architect&apos;s note; the page evaluates only the
        value that was kept (Example 6). Held: {MEASUREMENT.held}. Free: {MEASUREMENT.free}. Regressed to:{" "}
        {MEASUREMENT.residuals}. Pairs alone, before the ternary terms were added, left the partition of
        ethanol in error by {band([MEASUREMENT.pairsOnly.DdevMin_pct, MEASUREMENT.pairsOnly.DdevMax_pct])}.
      </Text>
      <Group gap={10} align="center" wrap="wrap">
        <Text size="sm" fw={600}>α of ethanol-benzene</Text>
        <SegmentedControl size="xs" value={alpha} onChange={setAlpha} data-fitted-limits-alpha=""
          data={alphaRows().map((r) => ({ label: f(r.alphaEB, 2), value: String(r.alphaEB) }))} />
        <Text size="sm">
          α = {f(row.alphaEB, 2)}: D within {band(row.fitted)} on the fitted set, {band(row.notFitted)} on
          the held-out set; third liquid {row.thirdLiquid ? "predicted" : "absent"}.
        </Text>
      </Group>
      <Table withTableBorder withColumnBorders fz="xs" data-fitted-limits-table="alpha">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>α</Table.Th><Table.Th>D deviation, fitted set</Table.Th>
            <Table.Th>D deviation, held-out set</Table.Th>
            <Table.Th>bubble temperature, mean and largest error</Table.Th>
            <Table.Th>third liquid between {MEASUREMENT.thirdLiquidSearched_K[0]} and {MEASUREMENT.thirdLiquidSearched_K[1]} K</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {alphaRows().map((r) => (
            <Table.Tr key={r.alphaEB} data-alpha={r.alphaEB}
              style={r.alphaEB === row.alphaEB ? { fontWeight: 700 } : undefined}>
              <Table.Td>{f(r.alphaEB, 2)}</Table.Td>
              <Table.Td>{band(r.fitted)}</Table.Td>
              <Table.Td>{band(r.notFitted)}</Table.Td>
              <Table.Td>{f(r.bubbleAAD_K, 2)} and {f(r.bubbleMax_K, 2)} K</Table.Td>
              <Table.Td>{r.thirdLiquid ? "predicted (unmeasured)" : "none"}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      <Table withTableBorder withColumnBorders fz="xs" data-fitted-limits-table="plait">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>plait point, mole fractions</Table.Th>
            {pp.order.map((s) => <Table.Th key={s}>{s}</Table.Th>)}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          <Table.Tr><Table.Td>regression with ternary terms, α = {f(MEASUREMENT.chosenAlphaEB, 2)}</Table.Td>
            {pp.model.map((v, i) => <Table.Td key={i}>{f(v, 3)}</Table.Td>)}</Table.Tr>
          <Table.Tr><Table.Td>measured ({pp.measuredSource})</Table.Td>
            {pp.measured.map((v, i) => <Table.Td key={i}>{f(v, 3)}</Table.Td>)}</Table.Tr>
        </Table.Tbody>
      </Table>
      <Text size="sm">
        Down the table a larger α removes the unmeasured third liquid and raises the error of the bubble
        temperatures. The regression kept α = {f(MEASUREMENT.chosenAlphaEB, 2)}.
      </Text>
    </Example>
  );

  // ---- the chapter: one section per quantity or method, titled by it ----------
  const bench = (node: ReactNode): Piece => ({ kind: "bench", node });
  const step = (n: number): Piece => ({ kind: "step", n });
  const titleOf = (n: number): string => FITTED_LIMITS_STEPS.find((s) => s.n === n)!.title;
  const section = (id: string, n: number, ...examples: ReactNode[]): LessonBlock =>
    ({ id, title: titleOf(n), pieces: [step(n), ...examples.map(bench)] });

  const b01 = tieRows.find((r) => r.t.name === "b01");
  const pairsAtB01 = scan.DAt.find((r) => b01 && Math.abs(r.xAq - Number(f(b01.t.measured.aqueous[0]!, 3))) < 1e-9)?.D ?? null;
  const blocks: LessonBlock[] = [
    { id: "partition-figure", title: `Partition of ethanol between water and benzene at ${f(T, 2)} K`, pieces: [bench(figure)] },
    section("fitted-parameters", 1, example1),
    section("consistency", 2, example2),
    section("composition", 3, example3),
    section("temperature", 4, example4),
    section("ternary", 5),
    section("partition", 6, example5),
    section("ternary-terms", 7, example6, example7),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Validity of fitted activity-coefficient models",
    question: FITTED_LIMITS_OPENING,
    openingNumber: b01 && (
      <Box data-fitted-limits-opening-number="">
        <Text size="sm">
          Partition of ethanol on the most dilute fitted tie line ({f(b01.t.measured.aqueous[0]!, 3)} of
          ethanol in the water-rich liquid): measured {f(b01.dm, 3)}
          {pairsAtB01 !== null && <>; three catalogue pairs {f(pairsAtB01, 3)} ({signed(deviationPercent(pairsAtB01, b01.dm))})</>}
          ; shipped set with ternary terms {f(b01.de, 3)} ({signed(b01.dev, 1)}).
        </Text>
        <OriginMark of={["engine", "reference"]} run={shipEngine}
          note="measured: Bancroft and Hubard (1942), as the shipped case prints it; catalogue pairs: stored scan (Example 5); shipped set: Example 6" />
      </Box>
    ),
    steps: FITTED_LIMITS_STEPS, quiz: FITTED_LIMITS_QUIZ, limits: FITTED_LIMITS_LIMITS,
    blocks,
  };
  return <LessonDocument tool="fitted-model-limits" doc={doc} />;
}
