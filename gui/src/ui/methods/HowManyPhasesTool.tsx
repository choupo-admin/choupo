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
  HowManyPhasesTool -- the chapter "Phase stability and the tangent plane"
  (a handbook chapter, docs/design/c535-handbook-chapter.md).

  Every curve is a table of the engine's own run (in the browser) of the
  bundled case props/scan/binary04_tangent_plane_water_nbutanol, which is
  propertyScanBinary with its `stability` block: g_mix, the two coexisting
  liquids of the liquid-liquid flash, the activities of both components, the
  activities in the two liquids, and the tangent-plane distance of the
  declared feed with the verdict of the engine's own Michelsen test.  The page
  adds the lever rule, the tangents, the second differences of g and the
  tangent-plane distance for the feed of the control, as arithmetic on the
  engine's activities (phaseTangent.ts); no activity model is evaluated here.
  The figure and its control stand first; one section per quantity follows,
  each with its worked example on the same run.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import { DryChart, type ChartGuide, type ChartSeries } from "./DryChart.js";
import {
  PHASES_LIMITS, PHASES_OPENING, PHASES_QUIZ, PHASES_STEPS, PHASES_T_K,
} from "./howManyPhasesLesson.js";
import {
  CERT_BINARY_CASE, CERT_DECANTER_CASE, CERT_TERNARY_CASE, certificatePieces, flashWhyPieces,
  parseStabilityRoute, type CertificateRuns,
} from "./HowManyPhasesCertificateFigures.js";
import { KnobSlider } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark, type EngineRun } from "./origin.js";
import {
  commonTangent, curvatureAt, feedClass, gOverRT, isoActivityPairs, lever, lnA1, lnA2, nodeOf,
  phasesFromViews, spinodalBrackets, stationaryPoints, tangentAt, tmCurve, verdictAt, type PhasesData,
} from "./phaseTangent.js";

const g4 = (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(4))) : "—";
const e2 = (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? (v === 0 ? "0" : v.toExponential(1)) : "—";
const BOX = {
  border: "1px solid var(--mantine-color-default-border)", borderRadius: 4,
} as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const CURVE = "#1c7ed6";
const LINE = "#e8590c";
const OK = "#2f9e44";
const BAD = "#c92a2a";
const FLAG = "#868e96";

/** The shipped flash whose default route the page reads live beside the stored minimisation. */
export const ROUTE_CASE = "steady/flash/vlle01_waterButanol";

/** The bundled case (its bundled identifier). */
export const PHASES_WITNESS = "props/scan/binary04_tangent_plane_water_nbutanol";
/** The case's temperature, K (the test holds it to the propsDict). */
export const CASE_T_K = PHASES_T_K;
/** The feed the case declares for the engine's own Michelsen test. */
export const ENGINE_FEED = 0.8;
/** The gas constant of the engine, J/(mol K) (src/core/Constants.H). */
export const R_GAS = 8.314462618;
/** The decision threshold of the engine's test (the default of michelsenTPD, StabilityTest.H). */
export const TM_THRESHOLD = -1.0e-3;

/** The feed control: mole fraction of water, stepping on the engine's nodes. */
export const FEED_KNOB = {
  id: "feed", label: "feed composition z (mole fraction of water)", unit: "-",
  min: 0.02, max: 0.98, step: 0.01, def: ENGINE_FEED,
  why: "the feed of the lever rule and of the tangent-plane distance; it steps on the "
    + "engine's own composition nodes, so its activities are the engine's numbers",
} as const;

function Readout({ label, value, unit, dataKey }: {
  label: string; value: string; unit: string; dataKey: string;
}): JSX.Element {
  return (
    <Box px="sm" py={6} style={BOX} data-readout={dataKey} miw={150}>
      <Text size="xs" c="dimmed">{label}</Text>
      <Text size="lg" fw={600}>{value} <Text span size="xs" c="dimmed">{unit}</Text></Text>
    </Box>
  );
}

/** A worked example: headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box px="sm" py={8} data-example={n} style={BOX}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

/** The lines of the engine's log the chapter quotes (Example 7). */
export function quotedLines(log: string | null | undefined): string[] {
  if (!log) return [];
  const keep = new RegExp("Michelsen TPD stability test|tm_min|LL flash via Gibbs minimisation|evaluations\\s*:"
    + "|LL model tpdNewton: stability-driven route|^[123] (tangent-plane test|incipient phase|verification)|NOTE: LL flash"
    + "|best start|G\\(LL split\\)|G\\(feed only\\)|G_LL|equal-activity Newton|\\[binaryLLE\\]|\\[tangentPlane\\]");
  return log.split(/\r?\n/).map((l) => l.trim()).filter((l) => keep.test(l));
}

/** What the flash printed about its minimisation: G/RT of the feed as one
 *  liquid and of the pair found, the starts and the evaluations.  Null when
 *  the log does not carry the lines. */
export function flashNumbers(log: string | null | undefined): {
  gSplit: number; gFeed: number; starts: number | null; evaluations: number | null;
} | null {
  if (!log) return null;
  const num = (re: RegExp): number | null => {
    const m = re.exec(log);
    return m ? Number(m[1]) : null;
  };
  const gSplit = num(/G\(LL split\)\s*:\s*([-+0-9.eE]+)/), gFeed = num(/G\(feed only\)\s*:\s*([-+0-9.eE]+)/);
  if (gSplit === null || gFeed === null || !Number.isFinite(gSplit) || !Number.isFinite(gFeed)) return null;
  return { gSplit, gFeed, starts: num(/Nelder-Mead,\s*(\d+)\s*multi-starts/), evaluations: num(/evaluations\s*:\s*(\d+)/) };
}

/** A straight line through (0, y0) and (1, y1), cut to the band [lo, hi]. */
export function clipLine(y0: number, y1: number, lo: number, hi: number): [number, number][] {
  const at = (x: number): number => y0 + (y1 - y0) * x;
  const xs = [0, 1];
  if (y1 !== y0) for (const y of [lo, hi]) {
    const x = (y - y0) / (y1 - y0);
    if (x > 0 && x < 1) xs.push(x);
  }
  const pts = xs.sort((a, b) => a - b).filter((x) => at(x) >= lo - 1e-12 && at(x) <= hi + 1e-12);
  return pts.length >= 2 ? [[pts[0]!, at(pts[0]!)], [pts[pts.length - 1]!, at(pts[pts.length - 1]!)]] : [];
}

/** The page: runs the bundled case in the browser and hands its tables to the view. */
export function HowManyPhasesTool(): JSX.Element {
  const run = useMethodRun(PHASES_WITNESS, [], "", "choupoProps");
  const files = run.result?.csvFiles;
  const d: PhasesData | null = useMemo(() => {
    if (!files) return null;
    const keys = Object.keys(files);
    const get = (view: string): string | undefined => {
      const k = keys.find((p) => p.endsWith(`/${view}.csv`));
      return k === undefined ? undefined : files[k];
    };
    return phasesFromViews(get, CASE_T_K);
  }, [files]);
  //  The section "One feed judged three ways": the engine's own runs of three shipped cases.
  const bin = useMethodRun(CERT_BINARY_CASE, [], "", "choupoProps");
  const ter = useMethodRun(CERT_TERNARY_CASE, [], "", "choupoProps");
  const dec = useMethodRun(CERT_DECANTER_CASE, [], "", "choupoSolve");
  const route = useMethodRun(ROUTE_CASE, [], "", "choupoSolve");
  const certRuns: CertificateRuns = {
    binary: bin.log ?? bin.result?.log ?? null, ternary: ter.log ?? ter.result?.log ?? null,
    decanter: dec.log ?? dec.result?.log ?? null,
  };
  return (
    <HowManyPhasesView d={d} log={run.log ?? run.result?.log ?? null}
      busy={run.busy} err={run.err} ran={!!run.result}
      certRuns={certRuns} routeLog={route.log ?? route.result?.log ?? null} />
  );
}

/** What the chapter draws from the engine's tables (separate so it can be rendered
 *  from a recorded run without a browser engine). */
export function HowManyPhasesView({ d, log: rawLog, busy, err, ran, initialFeed = FEED_KNOB.def,
  certRuns = { binary: null, ternary: null, decanter: null }, routeLog = null }: {
  d: PhasesData | null; log: string | null; busy: boolean; err: string | null; ran: boolean;
  /** The logs of the three runs of the section "One feed judged three ways". */
  certRuns?: CertificateRuns;
  /** The log of the flash run that the part "Why this route" reads. */
  routeLog?: string | null;
  /** The feed the control starts at (a recorded-run render starts it elsewhere). */
  initialFeed?: number;
}): JSX.Element {
  const [z, setZ] = useState<number>(initialFeed);
  const live: EngineRun = { mode: "live", case: PHASES_WITNESS, busy };

  const k = d ? nodeOf(d, z) : 0;
  const zNode = d ? d.x[k]! : z;
  const kE = d ? nodeOf(d, ENGINE_FEED) : 0;
  const view = useMemo(() => {
    if (!d) return null;
    const ct = commonTangent(d);
    const lv = lever(d, zNode);
    const tm = tmCurve(d, k);
    const verdict = verdictAt(d, k);
    const stat = stationaryPoints(d, k);
    const tan = tangentAt(d, k);
    const gz = gOverRT(d, k);
    const RT = d.gJ[k]! / gz;
    const gLine = ct ? ct.intercept + ct.slope * zNode : NaN;
    const pairs = isoActivityPairs(d);
    const spin = spinodalBrackets(d);
    const cls = feedClass(d, zNode);
    const curv = curvatureAt(d, k);
    //  For the feed the case declares: the page's distance against the engine's own table.
    const own = tmCurve(d, kE).filter((p) => !p.binodal);
    let tpdGap = 0;
    for (let j = 0; j < Math.min(own.length, d.tpd.length); j++)
      tpdGap = Math.max(tpdGap, Math.abs(own[j]!.tm - d.tpd[j]!.tm));
    const vE = verdictAt(d, kE);
    const gzE = gOverRT(d, kE);
    const gLineE = ct ? ct.intercept + ct.slope * d.x[kE]! : NaN;
    const gLo = Math.min(...d.x.map((_, j) => gOverRT(d, j)));
    return { ct, lv, tm, verdict, stat, tan, gz, RT, gLine, pairs, spin, cls, curv, tpdGap, vE, gzE, gLineE, gLo };
  }, [d, k, kE, zNode]);
  const flash = flashNumbers(rawLog);

  const yBand: [number, number] | undefined = view ? [1.3 * view.gLo, -0.12 * view.gLo] : undefined;
  const gSeries: ChartSeries[] = d && view ? [
    { id: "g", label: "g = g_mix / RT (the engine's gmix table)", color: CURVE,
      pts: d.x.map((x, j) => [x, d.gJ[j]! / view.RT] as const) },
    ...(view.ct ? [
      { id: "tangent", label: "common tangent through the two coexisting liquids", color: LINE,
        pts: [[view.ct.xa, view.ct.ga], [view.ct.xb, view.ct.gb]] as const },
      { id: "binodal", label: "coexisting liquids x', x'' (the flash)", color: LINE, dots: true, noLine: true,
        pts: [[view.ct.xa, view.ct.ga], [view.ct.xb, view.ct.gb]] as const },
    ] : []),
  ] : [];
  const feedSeries: ChartSeries[] = d && view && yBand ? [
    { id: "feed-tangent", label: "tangent at the feed, g_z", color: FLAG, dash: "5 4",
      pts: clipLine(view.tan.intercept, view.tan.intercept + view.tan.slope, yBand[0], yBand[1]) },
    { id: "feed", label: "the feed on the curve", color: "#212529", dots: true, noLine: true,
      pts: [[zNode, view.gz] as const] },
    ...(view.lv?.inside ? [{
      id: "split", label: "the feed as two liquids, on the common tangent", color: OK, dots: true, noLine: true,
      pts: [[zNode, view.gLine] as const],
    }] : []),
  ] : [];

  const aSeries: ChartSeries[] = d ? [
    { id: "a1", label: "a1, activity of water", color: CURVE, pts: d.x.map((x, j) => [x, d.a1[j]!] as const) },
    { id: "a2", label: "a2, activity of 1-butanol", color: LINE, pts: d.x.map((x, j) => [x, d.a2[j]!] as const) },
    ...(d.binAct.length === 2 ? [
      { id: "iso1", label: "the two liquids on a1", color: CURVE, dots: true, noLine: true,
        pts: d.binAct.map((b) => [b.x, b.a1] as const) },
      { id: "iso2", label: "the two liquids on a2", color: LINE, dots: true, noLine: true,
        pts: d.binAct.map((b) => [b.x, b.a2] as const) },
    ] : []),
  ] : [];
  const aGuides: ChartGuide[] = d && d.binAct.length === 2 ? [
    { dir: "h", at: d.binAct[0]!.a1, label: "equal a1", color: CURVE, dash: "2 4" },
    { dir: "h", at: d.binAct[0]!.a2, label: "equal a2", color: LINE, dash: "2 4" },
    { dir: "v", at: d.binAct[0]!.x, label: "x'", color: FLAG },
    { dir: "v", at: d.binAct[1]!.x, label: "x''", color: FLAG },
  ] : [];

  const tmSeries: ChartSeries[] = view ? [
    { id: "tm", label: "tm(y) for the feed of the control", color: CURVE,
      pts: view.tm.filter((p) => !p.binodal).map((p) => [p.y, p.tm] as const) },
    { id: "stationary", label: "stationary points on the sampled curve", color: BAD, dots: true, noLine: true,
      dotColors: view.stat.map((s) => (s.kind === "trivial" ? FLAG : s.tm < 0 ? BAD : OK)),
      pts: view.stat.map((s) => [s.y, s.tm] as const) },
    ...(view.tm.some((p) => p.binodal) ? [{
      id: "binodal-tm", label: "the two coexisting liquids as trial phases", color: LINE, dots: true, noLine: true,
      pts: view.tm.filter((p) => p.binodal).map((p) => [p.y, p.tm] as const),
    }] : []),
  ] : [];
  const log = quotedLines(rawLog);
  const waiting = <Text size="sm" c="dimmed">The example is evaluated when the engine&apos;s run is in hand.</Text>;

  // ---- the figure and its control: first on the page --------------------------
  const figureBench = (
    <Stack gap="xs" data-card="figure">
      <Text size="xs" c="dimmed">
        Water (1) and 1-butanol (2), liquid, {CASE_T_K} K and 1 bar, UNIQUAC.  Abscissa: mole fraction of
        water x1 (mol/mol).  Ordinate: molar Gibbs energy of mixing over RT (dimensionless).  The curve, the two
        coexisting liquids and the activities behind the tangents are the engine&apos;s run; the control moves the
        feed along the engine&apos;s nodes.
      </Text>
      <Group gap="md" align="flex-start" wrap="wrap">
        <Box w={280} maw="100%">
          <KnobSlider knob={FEED_KNOB} value={zNode} onChange={setZ} showWhy />
          {d && view?.lv && (
            <Group gap="sm" wrap="wrap" mt={8} data-readouts="figure">
              <Readout dataKey="verdict" label="the feed" unit=""
                value={view.lv.inside ? "splits into two liquids" : "stays one liquid"} />
              <Readout dataKey="betaLo" label="butanol-rich liquid, fraction β′"
                value={g4(view.lv.betaLo)} unit="-" />
              <Readout dataKey="betaHi" label="water-rich liquid, fraction β″"
                value={g4(view.lv.betaHi)} unit="-" />
              <Readout dataKey="tmMinTop" label="lowest tm over the trial compositions"
                value={g4(view.verdict.tmMin)} unit="-" />
            </Group>
          )}
        </Box>
        <Box style={{ flex: 1, minWidth: 280 }} data-chart="gmix">
          <OriginMark of={["engine", "page"]} run={live}
            arithmetic="tangent at z: the line through (0, ln a2(z)) and (1, ln a1(z)); lever rule β″ = (z − x′)/(x″ − x′)"
            note="the curve, the two liquids and the activities are the engine's tables; the tangents and the lever rule are the page's arithmetic on them" />
          <DryChart series={[...gSeries, ...feedSeries]} xLabel="mole fraction of water, x1"
            yLabel="g_mix / RT" xDomain={[0, 1]} yDomain={yBand}
            aria="Molar Gibbs energy of mixing of water and 1-butanol over RT against composition, with the common tangent through the two coexisting liquids, the feed on the curve and the tangent at the feed" />
        </Box>
      </Group>
    </Stack>
  );

  // ---- Example 1: g_mix at the feed -------------------------------------------
  const example1 = (
    <Example n={1} title="Gibbs energy of mixing at the feed">
      <OriginMark of={["engine", "page"]} run={live}
        arithmetic="g = z ln a1 + (1 − z) ln a2; g_mix = R T g"
        note="a1, a2 and the gmix value are the engine's tables at the node of the feed; the sum is the page's" />
      {d && view ? (
        <Text size="sm" data-example-gmix="">
          Feed z = {g4(zNode)}.  The engine&apos;s activity table gives a1 = {g4(d.a1[k])} and a2 = {g4(d.a2[k])},
          so ln a1 = {g4(lnA1(d, k))} and ln a2 = {g4(lnA2(d, k))}.  Then g = {g4(zNode)} × ({g4(lnA1(d, k))})
          + {g4(1 - zNode)} × ({g4(lnA2(d, k))}) = {g4(view.gz)}, and with R = {R_GAS} J/(mol K) and
          T = {CASE_T_K} K, g_mix = {g4(R_GAS * CASE_T_K * view.gz)} J/mol.  The engine&apos;s gmix table at the
          same node: {g4(d.gJ[k])} J/mol.
        </Text>
      ) : waiting}
    </Example>
  );

  // ---- Example 2: lever rule and the fall of G ---------------------------------
  const example2 = (
    <Example n={2} title="Phase fractions and the fall of the Gibbs energy">
      <OriginMark of={["engine", "page"]} run={live}
        arithmetic="β″ = (z − x′)/(x″ − x′); β′ = 1 − β″; g_line(z) = β′ g(x′) + β″ g(x″); Δg = g(z) − g_line(z)"
        note="x′, x″, their activities, the flash's own fractions and the G/RT values of its log are the engine's; the lever rule and the line are the page's" />
      {d && view?.lv && view.ct ? (
        <>
          <Text size="sm" data-example-lever="">
            Coexisting liquids from the engine&apos;s flash: x′ = {g4(view.ct.xa)}, x″ = {g4(view.ct.xb)}.
            Feed z = {g4(zNode)}: β″ = ({g4(zNode)} − {g4(view.ct.xa)}) / ({g4(view.ct.xb)} − {g4(view.ct.xa)})
            = {g4(view.lv.betaHi)}, β′ = {g4(view.lv.betaLo)}.{" "}
            {view.lv.inside
              ? <>Both fractions lie between 0 and 1.  On the common tangent g_line(z) = {g4(view.gLine)} against
                g(z) = {g4(view.gz)} on the curve: Δg = {g4(view.gz - view.gLine)}, a fall
                of {g4((view.gz - view.gLine) * R_GAS * CASE_T_K)} J per mole of feed.</>
              : <>One fraction lies outside the interval from 0 to 1: this feed is one liquid, g(z) = {g4(view.gz)},
                and Δg is zero.</>}
          </Text>
          {d.binodal.length === 2 && (
            <Text size="sm" data-engine-betas="">
              The engine&apos;s flash, at its declared feed z = {g4(ENGINE_FEED)}, reports the
              fractions {g4(d.binodal[0]!.beta)} and {g4(d.binodal[1]!.beta)}
              {flash && <> and prints G/RT = {g4(flash.gFeed)} for the feed as one liquid and {g4(flash.gSplit)} for
                the pair; the page&apos;s g(z) and g_line(z) at that feed are {g4(view.gzE)} and {g4(view.gLineE)}</>}.
            </Text>
          )}
        </>
      ) : waiting}
    </Example>
  );

  // ---- the activities, and Example 3 -------------------------------------------
  const activityBench = (
    <Box data-card="isoactivity">
      <OriginMark of="engine" run={live}
        note="a1, a2 along composition (table activity) and in the two liquids of the flash (table binodalActivity)" />
      <Box mt={6} data-chart="activity">
        <DryChart series={aSeries} guides={aGuides} xLabel="mole fraction of water, x1"
          yLabel="activity" xDomain={[0, 1]}
          aria="Activities of water and 1-butanol against composition, with the two liquids of the flash at equal activity levels" />
      </Box>
    </Box>
  );
  const example3 = (
    <Example n={3} title="Solutions of the equal-activity conditions">
      <OriginMark of={["engine", "page"]} run={live}
        arithmetic="pairs on the sampled curves: compositions of equal a1 by linear interpolation between nodes, then the sign change of a2(x″) − a2(x′)"
        note="the activities in the two liquids are the engine's; the pair read on the sampled curves and the lever fractions are the page's" />
      {d && view && d.binAct.length === 2 ? (
        <Box style={SCROLL}>
          <Table withTableBorder withColumnBorders fz="xs" data-iso-table="">
            <Table.Thead><Table.Tr>
              <Table.Th>solution</Table.Th><Table.Th>x′</Table.Th><Table.Th>x″</Table.Th>
              <Table.Th>a1(x″) − a1(x′)</Table.Th><Table.Th>a2(x″) − a2(x′)</Table.Th>
              <Table.Th>status</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              <Table.Tr data-iso-row="trivial">
                <Table.Td>trivial pair</Table.Td><Table.Td>any</Table.Td><Table.Td>= x′</Table.Td>
                <Table.Td>0</Table.Td><Table.Td>0</Table.Td>
                <Table.Td>identical compositions, K = 1, at every composition; a saddle of G</Table.Td>
              </Table.Tr>
              <Table.Tr data-iso-row="true">
                <Table.Td>pair of the engine&apos;s flash</Table.Td>
                <Table.Td>{g4(d.binAct[0]!.x)}</Table.Td><Table.Td>{g4(d.binAct[1]!.x)}</Table.Td>
                <Table.Td>{e2(d.binAct[1]!.a1 - d.binAct[0]!.a1)}</Table.Td>
                <Table.Td>{e2(d.binAct[1]!.a2 - d.binAct[0]!.a2)}</Table.Td>
                <Table.Td>the common tangent: the lowest G of any feed between x′ and x″</Table.Td>
              </Table.Tr>
              <Table.Tr data-iso-row="found">
                <Table.Td>read on the sampled curves</Table.Td>
                <Table.Td>{view.pairs.length ? g4(view.pairs[0]!.lo) : "—"}</Table.Td>
                <Table.Td>{view.pairs.length ? g4(view.pairs[0]!.hi) : "—"}</Table.Td>
                <Table.Td>0 by construction</Table.Td><Table.Td>sign change</Table.Td>
                <Table.Td>{view.pairs.length} non-trivial pair{view.pairs.length === 1 ? "" : "s"}
                  {" "}on the grid, to its resolution</Table.Td>
              </Table.Tr>
              <Table.Tr data-iso-row="wrong-number">
                <Table.Td>the same pair, feed z = {g4(zNode)}</Table.Td>
                <Table.Td>{g4(d.binAct[0]!.x)}</Table.Td><Table.Td>{g4(d.binAct[1]!.x)}</Table.Td>
                <Table.Td>{e2(d.binAct[1]!.a1 - d.binAct[0]!.a1)}</Table.Td>
                <Table.Td>{e2(d.binAct[1]!.a2 - d.binAct[0]!.a2)}</Table.Td>
                <Table.Td>
                  {view.lv?.inside
                    ? `lever fractions ${g4(view.lv.betaLo)} and ${g4(view.lv.betaHi)}: the equilibrium of this feed`
                    : `lever fractions ${g4(view.lv?.betaLo)} and ${g4(view.lv?.betaHi)}, one outside the interval from 0 to 1: the equations hold and the feed is one liquid`}
                </Table.Td>
              </Table.Tr>
            </Table.Tbody>
          </Table>
        </Box>
      ) : waiting}
    </Example>
  );

  // ---- Example 4: the spinodal --------------------------------------------------
  const example4 = (
    <Example n={4} title="Spinodal compositions and the class of the feed">
      <OriginMark of={["engine", "page"]} run={live}
        arithmetic="curvature at node k: (g[k+1] − 2 g[k] + g[k−1]) / h², h the node spacing; a spinodal composition lies where it changes sign"
        note="g on the nodes and the binodal pair are the engine's; the second differences and the class are the page's reading, to one grid interval" />
      {d && view && view.ct ? (
        <Text size="sm" data-example-spinodal="">
          {view.spin.length === 2
            ? <>The second difference of g changes sign between x1 = {g4(view.spin[0]!.lo)} and {g4(view.spin[0]!.hi)}{" "}
              ({g4(view.spin[0]!.d2lo)} to {g4(view.spin[0]!.d2hi)}) and between x1 = {g4(view.spin[1]!.lo)} and{" "}
              {g4(view.spin[1]!.hi)} ({g4(view.spin[1]!.d2lo)} to {g4(view.spin[1]!.d2hi)}): the two spinodal
              compositions lie in these intervals, inside the binodal pair x′ = {g4(view.ct.xa)},
              x″ = {g4(view.ct.xb)}.  Feeds between x′ and {g4(view.spin[0]!.lo)}, and
              between {g4(view.spin[1]!.hi)} and x″, are metastable.</>
            : <>The second difference of g changes sign in {view.spin.length} intervals of this grid.</>}
          {" "}At the feed z = {g4(zNode)} the second difference is {g4(view.curv)}
          {view.cls === null
            ? <>; the feed lies within one grid interval of a spinodal composition and is left unclassified.</>
            : <>: the feed is {view.cls}
              {view.cls === "metastable" && <>, convex locally and with lowest tm = {g4(view.verdict.tmMin)} at
                y = {g4(view.verdict.y)}</>}
              {view.cls === "unstable" && <>, with lowest tm = {g4(view.verdict.tmMin)}</>}
              {view.cls === "stable" && <>, with lowest tm = {g4(view.verdict.tmMin)}</>}.</>}
        </Text>
      ) : waiting}
    </Example>
  );

  // ---- the distance, and Example 5 ----------------------------------------------
  const tpdBench = (
    <Box data-card="tpd">
      <OriginMark of={["engine", "page"]} run={live}
        arithmetic="tm(y) = y [ln a1(y) − ln a1(z)] + (1 − y) [ln a2(y) − ln a2(z)], at every node y and at x′, x″"
        note="arithmetic on the engine's activity table for the feed of the control; for the feed the case declares it is compared with the engine's own tpd table in Example 5" />
      <Group gap="md" mt={6} align="flex-start" wrap="wrap">
        <Box w={280} maw="100%">
          <KnobSlider knob={FEED_KNOB} value={zNode} onChange={setZ} />
        </Box>
        <Box style={{ flex: 1, minWidth: 260 }}>
          {d && view && (
            <Group gap="sm" wrap="wrap" data-readouts="tpd">
              <Readout dataKey="tmVerdict" label="the feed of the control is" unit=""
                value={view.verdict.unstable ? "unstable as one liquid" : "stable as one liquid"} />
              <Readout dataKey="tmMin" label="lowest tm over the trial compositions"
                value={g4(view.verdict.tmMin)} unit="-" />
              <Readout dataKey="tmAt" label="at the trial composition y ="
                value={g4(view.verdict.y)} unit="-" />
            </Group>
          )}
        </Box>
      </Group>
      <Box mt={8} data-chart="tpd">
        <DryChart series={tmSeries}
          guides={[{ dir: "h", at: 0, label: "tm = 0 (the tangent at the feed)", color: FLAG, dash: "2 4" },
            { dir: "v", at: zNode, label: "z", color: "#212529", dash: "2 4" }]}
          xLabel="trial mole fraction of water, y" yLabel="tm(y)" xDomain={[0, 1]}
          aria="Tangent-plane distance of the feed against the trial composition, with its stationary points marked" />
      </Box>
    </Box>
  );
  const example5 = (
    <Example n={5} title="Tangent-plane distance of the feed">
      <OriginMark of={["engine", "page"]} run={live}
        arithmetic="lowest tm over the nodes and the two binodal compositions; stationary points as local extrema of the sampled curve"
        note="the activities and the tpd table of the declared feed are the engine's; the distance for the feed of the control and its extrema are the page's" />
      {d && view ? (
        <>
          <Text size="sm" data-summary="tpd">
            Feed z = {g4(zNode)}.{" "}
            {view.verdict.unstable
              ? <>The distance is negative over part of the range, down to {g4(view.verdict.tmMin)} at
                y = {g4(view.verdict.y)}: a small amount of that composition lowers the Gibbs energy, and
                one liquid is unstable.</>
              : <>The distance is nowhere below zero (lowest value {g4(view.verdict.tmMin)}, at
                y = {g4(view.verdict.y)}): one liquid is stable.</>}
            {" "}Stationary points on the sampled curve: {view.stat.map((s) => `${s.kind} at y = ${g4(s.y)}, tm = ${g4(s.tm)}`).join("; ") || "none"}.
          </Text>
          <Text size="sm" data-tpd-check="">
            For the feed the case declares, z = {g4(ENGINE_FEED)}, the engine tabulates the same distance (table tpd);
            the largest difference between the page&apos;s values and the engine&apos;s over the {d.tpd.length} nodes
            is {e2(view.tpdGap)}.
          </Text>
        </>
      ) : waiting}
    </Example>
  );

  // ---- Example 6: the engine's test ----------------------------------------------
  const st = d?.stationary ?? null;
  const example6 = (
    <Example n={6} title="Engine's test on the declared feed">
      <OriginMark of={["engine", "page"]} run={live}
        arithmetic="at a stationary point S = 1 − tm_eng and tm(y) = −ln S; bound from a composition y: 1 − exp[−tm(y)]"
        note="the verdict, tm_eng and the trial composition are the engine's michelsenTPD on the declared feed; the conversion and the bound from the grid are the page's" />
      {d && view && st ? (
        <Text size="sm" data-engine-verdict="">
          The engine&apos;s test on its declared feed z = {g4(st.feed)} returns
          tm_eng = {g4(st.tmMin)} at the trial composition y1 = {g4(st.y1)}: {st.unstable ? "unstable" : "stable"},
          the value being {st.tmMin < TM_THRESHOLD ? "below" : "above"} the threshold {TM_THRESHOLD}.
          If that iterate is a stationary point, S = 1 − tm_eng = {g4(1 - st.tmMin)} and
          tm(y1) = −ln S = {g4(-Math.log(1 - st.tmMin))}.  The page&apos;s lowest distance for the same feed, over
          the nodes and the two binodal compositions, is {g4(view.vE.tmMin)} at y = {g4(view.vE.y)}, which gives
          1 − exp(−tm) = {g4(1 - Math.exp(-view.vE.tmMin))}.  The two values of the modified distance differ
          by {e2(Math.abs(st.tmMin - (1 - Math.exp(-view.vE.tmMin))))}: the engine&apos;s trial composition is
          distinct from every composition the page samples.
        </Text>
      ) : waiting}
    </Example>
  );

  // ---- Example 7: the flash's log -------------------------------------------------
  const example7 = (
    <Example n={7} title="Log of the liquid-liquid flash">
      <OriginMark of="engine" run={live} note="the log of the engine's run of the case, quoted line by line" />
      {log.length > 0
        ? <Box component="pre" p="xs" style={{ ...BOX, overflowX: "auto", fontSize: 12, margin: 0 }}
            data-engine-log="">{log.join("\n")}</Box>
        : <Text size="xs" c="dimmed">The log of the run is empty.</Text>}
      {d && d.binodal.length === 2 && (
        <Text size="sm" data-summary="engine">
          The lines follow the order of the section: the test of the feed
          {log.some((l) => /stability-driven route/.test(l))
            && <>, the split from the incipient phase that the test names (Rachford-Rice, successive substitution, Newton&apos;s method), with no minimisation</>}
          {flash && flash.starts !== null && flash.evaluations !== null
            && <>, the minimisation ({flash.starts} starts, {flash.evaluations} evaluations of G)</>}
          {flash && <>, G/RT of the pair ({g4(flash.gSplit)}) below that of the feed as one liquid ({g4(flash.gFeed)})</>},
          the equal-activity residual before and after Newton&apos;s method, and the two liquids
          at x1 = {g4(d.binodal[0]!.x)} and {g4(d.binodal[1]!.x)}, the ends of the common tangent of the figure.
        </Text>
      )}
    </Example>
  );

  const alerts = (
    <>
          {busy && <Group gap={6} mt={4}><Loader size="xs" /><Text size="xs" c="dimmed">running the engine</Text></Group>}
          {err && <Text size="xs" c="red" ff="monospace">{err}</Text>}
          {!busy && !err && ran && !d && (
            <Text size="xs" c="red" data-no-tables="">
              The run finished and its outputs lack the tables of the case (lleMap, activity, tpd): the
              figures stay empty.
            </Text>
          )}
    </>
  );

  // ---- the chapter: one section per quantity, titled by it ------------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const cert = certificatePieces(certRuns);
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: PHASES_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "gibbs-energy", title: PHASES_STEPS[0]!.title,
      pieces: [bench(figureBench), { kind: "step", n: 1 }, bench(example1)] },
    section("common-tangent", 2, bench(example2)),
    section("equal-activities", 3, bench(activityBench), bench(example3)),
    section("spinodal", 4, bench(example4)),
    section("tangent-plane-distance", 5, bench(tpdBench), bench(example5)),
    section("engine-test", 6, bench(example6)),
    { id: "one-feed-three-ways", title: PHASES_STEPS.find((s) => s.n === 7)!.title, pieces: [
      ...cert.plain, { kind: "step", n: 7 }, ...cert.byHand,
      { kind: "check", ids: ["search-vs-proof", "box-split", "exhibit-not-lowest"] },
      ...cert.engine, ...cert.tricks] },
    section("ll-flash", 8, bench(example7), ...flashWhyPieces(parseStabilityRoute(routeLog)),
      { kind: "check", ids: ["why-route"] }),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Phase stability and the tangent plane",
    question: PHASES_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {d && view?.ct
            ? <>Coexisting liquids at x1 = {g4(view.ct.xa)} and {g4(view.ct.xb)}; for the feed z = {g4(zNode)} the
              lowest tangent-plane distance is {g4(view.verdict.tmMin)} at y = {g4(view.verdict.y)}.</>
            : <>The compositions of the coexisting liquids appear here when the engine&apos;s run is in hand.</>}
        </Text>
        <OriginMark of={["engine", "page"]} run={live} />
      </Group>
    ),
    steps: PHASES_STEPS, quiz: PHASES_QUIZ, limits: PHASES_LIMITS,
    blocks,
  };
  return <LessonDocument tool="how-many-phases" doc={doc} alerts={alerts} />;
}
