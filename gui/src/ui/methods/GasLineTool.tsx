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
  GasLineTool -- the chapter "Compressible flow of a gas in a pipe" (C506;
  handbook form, C535).

  THE TASK, in one sentence: an engineer sizing or checking a gas line reads
  off the pressure along it, the error of the mean-density formula, the
  choking limit and the longest line, and finds each relation stated as the
  engine's pipe evaluates it.

  The fixed inputs (nitrogen, 8 bar, 300 K, 50 mm steel pipe) are those of
  the engine's tutorial pipe09_isothermal_gas_line, whose golden run
  gasLine.test.ts holds the page's numbers to at the case's own flow and
  length.  The two sliders move the flow and the length; the curves and the
  worked examples are the algebra of gasLine.ts, the same arithmetic as
  Pipe::solveGasLine.  The page does not run the engine in the browser: every
  number is the page's own arithmetic, checked against the recorded engine
  run.  The adiabatic line and the wall's heat are the page's arithmetic on a
  perfect gas; the engine evaluates neither.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { Box, Group, Stack, Table, Text, Title } from "@mantine/core";

import { DryChart, type ChartGuide, type ChartSeries } from "./DryChart.js";
import {
  ADVISORY_DROP, PIPE09, PIPE09_FLOW_KMOLH, PIPE09_L_M, adiabaticLine, adiabaticMachAtChoke,
  errorCurve, gasLine, gasState, lengthAtDrop, machAt, profile, speedAt, wallHeat,
} from "./gasLine.js";
import { GAS_CITES, GAS_LIMITS, GAS_OPENING, GAS_QUIZ, GAS_STEPS } from "./gasLineLesson.js";
import { KnobSlider } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

const g4 = (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(4))) : "—";
const BOX = {
  border: "1px solid var(--mantine-color-default-border)", borderRadius: 4,
} as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const EXACT_COLOR = "#1c7ed6";
const MEAN_COLOR = "#e8590c";
const CHOKE_COLOR = "#c92a2a";
const FLAG_COLOR = "#868e96";
const BAR = 1e-5;
/** The case the page's fixed inputs and recorded numbers come from (bundled identifier). */
export const GAS_CASE = "steady/hydraulics/pipe09_isothermal_gas_line";

/** The flow slider, kmol/h.  The upper end stays below the flow at which the
 *  page's own inlet reaches the isothermal sonic limit (about 676 kmol/h at
 *  8 bar in 50 mm), where the engine stops the run at the entrance. */
export const FLOW_KNOB = {
  id: "flow", label: "flow of nitrogen", unit: "kmol/h",
  min: 5, max: 150, step: 1, def: PIPE09_FLOW_KMOLH,
  why: "the feed flow of the case; it sets the mass flux G, hence the Reynolds number, f, "
    + "the choking pressure and the longest line",
} as const;

/** The length slider, m: past L_max the engine stops the run, and the page shows that. */
export const LENGTH_KNOB = {
  id: "length", label: "length of the line", unit: "m",
  min: 10, max: 1000, step: 10, def: PIPE09_L_M,
  why: "the `L` of the case; beyond L_max the line is choked and the profile ends there",
} as const;

/** The lengths of the mean-density table: pipe09's README rows. */
export const TABLE_L: readonly number[] = [10, 100, 300, 500, 540, 548];

/** The heat-capacity ratio k the page assumes for the adiabatic line (a
 *  diatomic ideal gas near ambient temperature).  The engine's gas line is
 *  isothermal and takes no such number. */
export const GAMMA_ASSUMED = 1.4;

/** The two pressure drops, as fractions of the inlet pressure, of the example
 *  on the validity of the mean-density formula; the second is the engine's
 *  advisory level. */
export const DROP_LEVELS: readonly number[] = [0.1, ADVISORY_DROP];

const SET = ["flow of nitrogen", "length of the line"] as const;

function Readout({ label, value, unit, dataKey }: {
  label: string; value: string; unit: string; dataKey: string;
}): JSX.Element {
  return (
    <Box px="sm" py={4} style={BOX} data-readout={dataKey} miw={130}>
      <Text size="xs" c="dimmed">{label}</Text>
      <Text size="md" fw={600}>{value} <Text span size="xs" c="dimmed">{unit}</Text></Text>
    </Box>
  );
}

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={{ ...BOX, borderRadius: 6 }}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

/** The origin of an example's numbers: the page's arithmetic, at the two controls. */
const marks = (arithmetic: string, assumed?: string): JSX.Element => (
  <OriginMark of={["page", "assumption"]} arithmetic={arithmetic} set={SET}
    {...(assumed ? { assumed } : {})}
    note={assumed
      ? `the page's arithmetic at the flow and length set above; assumed: ${assumed}`
      : "the page's arithmetic (the engine's equations) at the flow and length set above"} />
);

const Code = ({ children }: { children: string }): JSX.Element => (
  <Text span ff="monospace" size="xs">{children}</Text>
);

export function GasLineTool(): JSX.Element {
  const [flow, setFlow] = useState<number>(FLOW_KNOB.def);
  const [len, setLen] = useState<number>(LENGTH_KNOB.def);
  const k = GAMMA_ASSUMED;

  const line = useMemo(() => gasLine(PIPE09, flow, len), [flow, len]);
  const st = useMemo(() => gasState(PIPE09, flow), [flow]);
  const L40 = useMemo(() => lengthAtDrop(PIPE09, flow, ADVISORY_DROP), [flow]);
  const adia = useMemo(() => adiabaticLine(PIPE09, flow, len, k), [flow, len, k]);
  const ok = line.verdict === "ok";
  const atCase = flow === PIPE09_FLOW_KMOLH && len === PIPE09_L_M;

  //  The profile.  The curve stops at L_max when the line is longer.
  const view = useMemo(() => {
    if (st.inletChoked) return null;
    const xLine = Math.min(len, st.Lmax * 0.999999);
    const xDom = st.Lmax > 3 * len ? len : Math.max(len, st.Lmax);
    const pr = profile(PIPE09, flow, xLine, 120);
    const toPts = (v: number[]): (readonly [number, number])[] =>
      v.map((P, i) => [pr.x[i]!, P * BAR] as const);
    return { xDom, xLine, exact: toPts(pr.exact), mean: toPts(pr.mean) };
  }, [flow, len, st]);

  const err = useMemo(() => errorCurve(PIPE09, flow, 0.98, 120), [flow]);
  const machPts = useMemo(() => {
    if (!view) return [] as (readonly [number, number])[];
    const pr = profile(PIPE09, flow, view.xLine, 120);
    return pr.x.map((x, i) => [x, machAt(st, pr.exact[i]!)] as const);
  }, [view, flow, st]);

  const profileSeries: ChartSeries[] = view ? [
    { id: "exact", label: "isothermal equation", color: EXACT_COLOR, pts: view.exact },
    { id: "mean", label: "mean-density formula", color: MEAN_COLOR, dash: "6 4", pts: view.mean },
  ] : [];
  const profileGuides: ChartGuide[] = view ? [
    { dir: "h", at: st.Pch * BAR, label: "P_ch", color: CHOKE_COLOR },
    { dir: "v", at: st.Lmax, label: "L_max", color: CHOKE_COLOR },
    ...(ok ? [{ dir: "v" as const, at: len, label: "L", color: "#212529", dash: "2 3" }] : []),
  ] : [];

  const errSeries: ChartSeries[] = err.L.length ? [
    { id: "errP2", label: "error of the mean-density outlet pressure", color: MEAN_COLOR,
      pts: err.L.map((x, i) => [x, 100 * err.errP2[i]!] as const) },
  ] : [];
  const errGuides: ChartGuide[] = [
    ...(L40 !== null ? [{ dir: "v" as const, at: L40,
      label: "40 % drop: the engine's advisory", color: FLAG_COLOR }] : []),
    ...(ok ? [{ dir: "v" as const, at: len, label: "L", color: "#212529", dash: "2 3" }] : []),
  ];

  const machSeries: ChartSeries[] = machPts.length ? [
    { id: "ma", label: "isothermal Mach number along the line", color: EXACT_COLOR, pts: machPts },
  ] : [];

  const rows = useMemo(() => TABLE_L.map((L) => ({ L, g: gasLine(PIPE09, flow, L) })), [flow]);

  const verdictText = line.verdict === "inletChoked"
    ? `The inlet is at or beyond the isothermal sonic limit: P_1 = ${g4(PIPE09.P1)} Pa is not above G sqrt(c) = ${g4(st.Pch)} Pa.  The engine stops the run at the entrance.`
    : line.verdict === "choked"
      ? `The line is choked.  f L/D = ${g4(line.K)} exceeds the ${g4(st.Kmax)} that brings the outlet to the sonic limit, so L = ${g4(len)} m is longer than L_max = ${g4(st.Lmax)} m at this flow.  The engine stops the run here ("${GAS_CITES.lineAdvice!.contains}"); the profile ends at L_max.`
      : null;
  const chokedNote = (
    <Text size="sm" c="dimmed" data-example-choked="">
      At this flow and length the line is choked; the example has numbers below L_max = {g4(st.Lmax)} m.
    </Text>
  );

  // ---- the figure and its controls: the first thing under the opening paragraph ----
  const figureCard = (
    <Box px="sm" py={8} style={BOX} data-card="controls">
      <OriginMark of={["engine", "page", "assumption"]} set={SET}
        note="Nitrogen at 8 bar and 300 K in a 50 mm steel pipe of roughness 0.046 mm: the inputs of the case pipe09_isothermal_gas_line, whose recorded engine run the page's numbers equal at the case's own flow and length.  The curves are the page's arithmetic (the engine's equations); the two sliders are inputs." />
      <Group gap="md" mt={6} align="flex-start" wrap="wrap">
        <Box style={{ flex: "2 1 380px", minWidth: 280 }} data-card="profile">
          <Box data-chart="profile">
            {view ? (
              <DryChart series={profileSeries} guides={profileGuides}
                xLabel="distance from the inlet x, m" yLabel="pressure P, bar" yZero xZero
                xDomain={[0, view.xDom]} yDomain={[0, PIPE09.P1 * BAR * 1.05]}
                aria="Pressure along an isothermal gas line, from the isothermal equation and from the mean-density formula, with the choking pressure and the longest line marked" />
            ) : <Text size="sm" c="dimmed">No profile: the inlet is choked.</Text>}
          </Box>
          <Text size="xs" c="dimmed">
            Pressure along the line, absolute, in bar, against the distance from the inlet in m.  Red: the
            choking pressure and the longest line at this flow.
          </Text>
        </Box>
        <Box style={{ flex: "1 1 250px", minWidth: 240 }}>
          <KnobSlider knob={FLOW_KNOB} value={flow} onChange={setFlow} showWhy />
          <Box mt={10}>
            <KnobSlider knob={LENGTH_KNOB} value={len} onChange={setLen} showWhy />
          </Box>
          <Group gap={6} wrap="wrap" mt={10} data-readouts="">
            <Readout dataKey="Pout" label="outlet pressure" unit="bar" value={g4(line.P2 * BAR)} />
            <Readout dataKey="PoutMean" label="by the mean-density formula" unit="bar"
              value={g4(line.P2mean * BAR)} />
            <Readout dataKey="Lmax" label="longest line L_max" unit="m" value={g4(st.Lmax)} />
            <Readout dataKey="Pchoke" label="choking pressure P_ch" unit="bar" value={g4(st.Pch * BAR)} />
            <Readout dataKey="MaIn" label="isothermal Mach number, in" unit="" value={g4(st.M1)} />
            <Readout dataKey="MaOut" label="isothermal Mach number, out" unit="" value={g4(line.M2)} />
          </Group>
        </Box>
      </Group>
      <Text size="xs" c="dimmed" mt={6} data-engine-facts="">
        G = {g4(st.G)} kg/(m2 s), Re = {g4(st.Re)} (the same at every section), f = {g4(st.f)} (Churchill).
        At {PIPE09_FLOW_KMOLH} kmol/h and {PIPE09_L_M} m these are the numbers of the recorded run of the case.
      </Text>
      {verdictText && (
        <Text size="sm" c="red" mt={8} data-verdict={line.verdict}>{verdictText}</Text>
      )}
    </Box>
  );

  // ---- Example 1: the outlet pressure -------------------------------------------
  const exampleOutlet = (
    <Example n={1} title="Outlet pressure of an isothermal line">
      {marks("mdot = F M;  G = mdot / (pi D^2 / 4);  c = Z R T / M;  f L/D;  P_2 from P_1^2 - P_2^2 = c G^2 [f L/D + 2 ln(P_1/P_2)] by bisection between P_ch and P_1")}
      <Text size="sm" data-example-text="outlet">
        Nitrogen (M = {g4(PIPE09.MW)} kg/kmol, Z = {g4(PIPE09.Z)}) enters a pipe of D = {g4(PIPE09.D * 1000)} mm
        at P_1 = {g4(PIPE09.P1 * BAR)} bar and T = {g4(PIPE09.T)} K; the flow is {flow} kmol/h and the line
        is {len} m long.  The mass flow is {g4(st.G * st.area)} kg/s and the cross-section {g4(st.area * 1e4)} cm2,
        so G = {g4(st.G)} kg/(m2 s).  c = Z R T / M = {g4(st.c)} m2/s2, whose square root, the isothermal
        speed of sound, is {g4(Math.sqrt(st.c))} m/s.  With f = {g4(st.f)} (Example 2) the resistance of the
        line is f L/D = {g4(line.K)}.{" "}
        {ok ? <>The isothermal equation gives P_2 = {g4(line.P2 * BAR)} bar: a drop of {g4(line.dP * BAR)} bar,
          {" "}{g4(100 * line.dropFrac)} % of the inlet pressure.  The logarithmic term is
          2 ln(P_1/P_2) = {g4(2 * Math.log(PIPE09.P1 / line.P2))}, against f L/D = {g4(line.K)}.  The velocity
          rises from {g4(speedAt(st, PIPE09.P1))} m/s at the inlet to {g4(speedAt(st, line.P2))} m/s at the
          outlet.</>
          : <>That exceeds the largest resistance the inlet state can feed, {g4(st.Kmax)}: the line is
            choked and the equation is without a root above the choking pressure.</>}
        {atCase && ok ? " These are the values of the recorded engine run of the case." : ""}
      </Text>
    </Example>
  );

  // ---- Example 2: Reynolds number and friction factor ---------------------------
  const frictionRows = [0.5, 1, 2].map((m) => ({ m, s: gasState(PIPE09, flow * m) }));
  const exampleFriction = (
    <Example n={2} title="Reynolds number and friction factor">
      {marks("Re = G D / mu;  f from Churchill's expression at Re and eps/D;  mu is the viscosity of the recorded run")}
      <Text size="sm">
        The viscosity of nitrogen at {g4(PIPE09.T)} K is {g4(PIPE09.mu * 1e6)} µPa s (the value the engine
        computed in the recorded run) and the relative roughness is eps/D = {g4(PIPE09.eps / PIPE09.D)}.
        The Reynolds number and the friction factor at half, once and twice the flow of the control:
      </Text>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-friction-table="">
          <Table.Thead><Table.Tr>
            <Table.Th>flow, kmol/h</Table.Th><Table.Th>G, kg/(m2 s)</Table.Th><Table.Th>Re</Table.Th>
            <Table.Th>f (Darcy)</Table.Th><Table.Th>f/4 (Fanning)</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {frictionRows.map(({ m, s }) => (
              <Table.Tr key={m} data-friction-row={m}>
                <Table.Td>{g4(flow * m)}</Table.Td><Table.Td>{g4(s.G)}</Table.Td>
                <Table.Td>{g4(s.Re)}</Table.Td><Table.Td>{g4(s.f)}</Table.Td><Table.Td>{g4(s.f / 4)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">
        Between the first row and the last G squared changes sixteenfold and f far less: the resistance
        f L/D of a given line depends weakly on the flow, and the flow acts on the pressure drop mainly
        through G squared.
      </Text>
    </Example>
  );

  // ---- the error of the mean-density formula: chart and Example 3 ----------------
  const errorCard = (
    <Box px="sm" py={8} style={BOX} data-card="shortcut">
      <Box data-chart="error">
        <DryChart series={errSeries} guides={errGuides}
          xLabel="length of the line L, m" yLabel="error of the mean-density P_2, %" yZero xZero
          aria="Error of the outlet pressure of the mean-density formula against the length of the line, with the engine's 40 percent advisory level marked" />
      </Box>
      <Text size="xs" c="dimmed" mt={4} data-flag-note="">
        Relative error of the outlet pressure of the mean-density formula against the length, at the flow
        of the control, up to 98 % of L_max.  The grey line is where the pressure has fallen by 40 % of the
        inlet pressure{L40 !== null ? ` (L = ${g4(L40)} m at this flow)` : ""}: the level at which the
        engine issues its advisory, a convention of the engine and not a bound derived from the equations.
      </Text>
    </Box>
  );
  const exampleTable = (
    <Example n={3} title="Mean-density formula against the isothermal equation, by length">
      {marks("P_2 as in Example 1;  P_2m = sqrt(P_1^2 - c G^2 f L/D);  errors relative to the isothermal values")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-error-table="">
          <Table.Thead><Table.Tr>
            <Table.Th>L, m</Table.Th><Table.Th>P_2 isothermal, bar</Table.Th>
            <Table.Th>P_2 mean-density, bar</Table.Th><Table.Th>drop / P_1, %</Table.Th>
            <Table.Th>error in P_2, %</Table.Th><Table.Th>error in the drop, %</Table.Th>
            <Table.Th>above the 40 % advisory</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {rows.map(({ L, g }) => (
              <Table.Tr key={L} data-error-row={L}>
                <Table.Td>{L}</Table.Td>
                {g.verdict === "ok" ? (
                  <>
                    <Table.Td>{g4(g.P2 * BAR)}</Table.Td>
                    <Table.Td>{g4(g.P2mean * BAR)}</Table.Td>
                    <Table.Td>{g4(100 * g.dropFrac)}</Table.Td>
                    <Table.Td>{g4(100 * g.errP2)}</Table.Td>
                    <Table.Td>{g4(100 * g.errDP)}</Table.Td>
                    <Table.Td>{g.dropFrac > ADVISORY_DROP ? "yes" : "no"}</Table.Td>
                  </>
                ) : (
                  <Table.Td colSpan={6}>choked at this flow: longer than L_max = {g4(st.Lmax)} m</Table.Td>
                )}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">
        At the flow of the case ({PIPE09_FLOW_KMOLH} kmol/h) the rows are the table of the case&apos;s README.
        The formula overstates the outlet pressure and understates the drop in every row.
      </Text>
    </Example>
  );

  // ---- Example 4: the formula at a 10 % and a 40 % drop ---------------------------
  const levelRows = DROP_LEVELS.map((frac) => {
    const L = lengthAtDrop(PIPE09, flow, frac);
    return { frac, L, g: L === null ? null : gasLine(PIPE09, flow, L) };
  });
  const exampleLevels = (
    <Example n={4} title="Mean-density formula at a pressure drop of 10 % and of 40 %">
      {marks("L from the isothermal equation at P_2 = (1 - drop) P_1;  the formula's errors at that length")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-level-table="">
          <Table.Thead><Table.Tr>
            <Table.Th>drop / P_1, %</Table.Th><Table.Th>L, m</Table.Th><Table.Th>f L/D</Table.Th>
            <Table.Th>2 ln(P_1/P_2)</Table.Th><Table.Th>error in P_2, %</Table.Th>
            <Table.Th>error in the drop, %</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {levelRows.map(({ frac, L, g }) => (
              <Table.Tr key={frac} data-level-row={frac}>
                <Table.Td>{g4(100 * frac)}</Table.Td>
                {g && L !== null && g.verdict === "ok" ? (
                  <>
                    <Table.Td>{g4(L)}</Table.Td><Table.Td>{g4(g.K)}</Table.Td>
                    <Table.Td>{g4(2 * Math.log(PIPE09.P1 / g.P2))}</Table.Td>
                    <Table.Td>{g4(100 * g.errP2)}</Table.Td><Table.Td>{g4(100 * g.errDP)}</Table.Td>
                  </>
                ) : <Table.Td colSpan={5}>the line chokes before this drop at this flow</Table.Td>}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">
        The error of the drop is of the order of the ratio of the neglected logarithm to f L/D.  The
        logarithm depends on the pressure ratio only, so the error at a given drop is set by the
        resistance f L/D at which that drop is reached: a higher flow reaches it in a shorter line, with
        a smaller f L/D and a larger error.
      </Text>
    </Example>
  );

  // ---- the Mach number: chart and Example 5 ---------------------------------------
  const machCard = (
    <Box px="sm" py={8} style={BOX} data-card="choking">
      <Box data-chart="mach">
        {machSeries.length ? (
          <DryChart series={machSeries}
            guides={[{ dir: "h", at: 1, label: "Ma_T = 1: choked", color: CHOKE_COLOR }]}
            xLabel="distance from the inlet x, m" yLabel="isothermal Mach number u / sqrt(c)"
            yZero xZero yDomain={[0, 1.05]}
            aria="Isothermal Mach number along the gas line, rising toward 1 at the longest line" />
        ) : <Text size="sm" c="dimmed">No profile: the inlet is choked.</Text>}
      </Box>
      <Text size="xs" c="dimmed" mt={4}>
        Isothermal Mach number P_ch / P along the line of the figure, at the flow and length of the controls.
      </Text>
    </Box>
  );
  const exampleChoke = (
    <Example n={5} title="Choking pressure and longest line">
      {marks("P_ch = G sqrt(c);  Ma_T,1 = P_ch / P_1;  (f L/D)_max = (1 - Ma_T,1^2)/Ma_T,1^2 + ln Ma_T,1^2;  L_max = (f L/D)_max D / f")}
      <Text size="sm" data-mach-note="">
        At {flow} kmol/h, P_ch = G sqrt(c) = {g4(st.Pch * BAR)} bar and the inlet isothermal Mach number is
        P_ch/P_1 = {g4(st.M1)}.{" "}
        {st.inletChoked ? <>The inlet is choked.</> : <>The largest resistance the inlet state can feed is
          (f L/D)_max = {g4(st.Kmax)} (1/Ma_T,1 squared is {g4(1 / (st.M1 * st.M1))}), so
          L_max = {g4(st.Kmax)} × {g4(PIPE09.D)} / {g4(st.f)} = {g4(st.Lmax)} m, or {g4(st.Lmax / PIPE09.D)} diameters.{" "}
          {ok ? <>The line of {len} m ends at an isothermal Mach number of {g4(line.M2)}, that is
            {" "}{g4(line.M2 * adiabaticMachAtChoke(k))} on the adiabatic speed of sound for k = {k}.</>
            : <>The line of {len} m is longer than that.</>}</>}
      </Text>
    </Example>
  );

  // ---- Example 6: the adiabatic line ----------------------------------------------
  const exampleAdiabatic = (
    <Example n={6} title="The same line with an adiabatic wall">
      {marks("Ma_1 = Ma_T,1 / sqrt(k);  f L*/D from the adiabatic friction relation;  Ma_2 from f L/D = (f L*/D)_1 - (f L*/D)_2 by bisection;  T_2 and P_2 from the two ratios",
        `a perfect gas with k = ${k} and the inlet friction factor held along the line`)}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-adiabatic-table="">
          <Table.Thead><Table.Tr>
            <Table.Th></Table.Th><Table.Th>isothermal (the engine&apos;s model)</Table.Th>
            <Table.Th>adiabatic (the page, k = {k})</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr data-adiabatic-row="lmax"><Table.Td>longest line, m</Table.Td>
              <Table.Td>{g4(st.Lmax)}</Table.Td><Table.Td>{g4(adia.Lstar)}</Table.Td></Table.Tr>
            <Table.Tr data-adiabatic-row="mach-choke"><Table.Td>Mach number at choking (adiabatic scale)</Table.Td>
              <Table.Td>{g4(adiabaticMachAtChoke(k))}</Table.Td><Table.Td>1</Table.Td></Table.Tr>
            <Table.Tr data-adiabatic-row="p2"><Table.Td>outlet pressure at L = {len} m, bar</Table.Td>
              <Table.Td>{ok ? g4(line.P2 * BAR) : "choked"}</Table.Td>
              <Table.Td>{adia.verdict === "ok" ? g4(adia.P2 * BAR) : "choked"}</Table.Td></Table.Tr>
            <Table.Tr data-adiabatic-row="t2"><Table.Td>outlet temperature, K</Table.Td>
              <Table.Td>{ok ? g4(PIPE09.T) : "choked"}</Table.Td>
              <Table.Td>{adia.verdict === "ok" ? String(Number(adia.T2.toPrecision(6))) : "choked"}</Table.Td></Table.Tr>
            <Table.Tr data-adiabatic-row="ma2"><Table.Td>outlet Mach number (adiabatic scale)</Table.Td>
              <Table.Td>{ok ? g4(line.M2 * adiabaticMachAtChoke(k)) : "choked"}</Table.Td>
              <Table.Td>{adia.verdict === "ok" ? g4(adia.Ma2) : "choked"}</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">
        The inlet Mach number is {g4(adia.Ma1)} on the adiabatic scale.  The adiabatic line is the longer
        of the two because its gas cools and stays denser.  While the outlet Mach number is low the two
        outlet pressures agree closely; lengthening the line toward L_max separates them.
      </Text>
    </Example>
  );

  // ---- Example 7: the heat of the isothermal wall -----------------------------------
  const Q = ok ? wallHeat(PIPE09, st, line.P2) : NaN;
  const exampleHeat = (
    <Example n={7} title="Heat supplied by the wall in isothermal flow">
      {marks("u = G c / P at each end;  q = (u_2^2 - u_1^2) / 2;  Q = mdot q", "an ideal gas (enthalpy a function of temperature only)")}
      {ok ? (
        <Text size="sm" data-example-text="heat">
          The velocity rises from {g4(speedAt(st, PIPE09.P1))} to {g4(speedAt(st, line.P2))} m/s, so the wall
          supplies q = {g4(Q / (st.G * st.area))} J/kg, or Q = {g4(Q)} W over the {len} m of the line
          ({g4(Q / len)} W/m).{adia.verdict === "ok" ? ` Without that heat the gas of Example 6 leaves `
            + `${g4(PIPE09.T - adia.T2)} K colder than it entered.` : ""}
        </Text>
      ) : chokedNote}
    </Example>
  );

  // ---- the validity checks of the engine's unit ------------------------------------
  const validityRows: readonly { out: string; does: string; cite: keyof typeof GAS_CITES }[] = [
    { out: "adiabatic and Joule-Thomson effects", does: "holds T at the inlet value; the result block says so", cite: "isothermalOnly" },
    { out: "a compressibility factor that varies along the line", does: "holds Z at its inlet value: c = P_1/rho_1 all along", cite: "ratio" },
    { out: "a slope", does: "stops a line with dz other than 0, by name", cite: "slopeStopped" },
    { out: "a gas with no viscosity model in the case", does: "stops, by name: Re needs the viscosity", cite: "transportNeeded" },
    { out: "an inlet at or beyond the sonic limit", does: "stops, by name, with P_ch and the Mach number", cite: "inletStopped" },
    { out: "a line longer than L_max", does: "stops, by name, and prints L_max", cite: "lineStopped" },
    { out: "a Reynolds number between 2300 and 4000", does: "announces that f is an interpolation", cite: "transitionBand" },
    { out: "a weakening isothermal assumption", does: "issues an advisory above a 40 % drop", cite: "flagLevel" },
  ];
  const validityCard = (
    <Box px="sm" py={8} style={BOX} data-card="validity">
      <OriginMark of="engine" note="statements of the engine's source, src/unitOperations/hydraulics/Pipe.cpp; each fragment is held to the file by the page's test" />
      <Box style={SCROLL} mt={4}>
        <Table withTableBorder withColumnBorders fz="xs" data-left-out="">
          <Table.Thead><Table.Tr>
            <Table.Th>outside the model</Table.Th><Table.Th>what the engine does</Table.Th>
            <Table.Th>fragment of Pipe.cpp</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {validityRows.map((r) => (
              <Table.Tr key={r.cite}><Table.Td>{r.out}</Table.Td><Table.Td>{r.does}</Table.Td>
                <Table.Td><Code>{GAS_CITES[r.cite]!.contains}</Code></Table.Td></Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );

  // ---- the chapter: one section per quantity or method, titled by it ---------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const title = (n: number): string => GAS_STEPS.find((s) => s.n === n)!.title;
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "isothermal", title: title(1), pieces: [bench(figureCard), { kind: "step", n: 1 }, bench(exampleOutlet)] },
    { id: "friction-factor", title: title(2), pieces: [{ kind: "step", n: 2 }, bench(exampleFriction)] },
    { id: "mean-density", title: title(3),
      pieces: [{ kind: "step", n: 3 }, bench(errorCard), bench(exampleTable), bench(exampleLevels)] },
    { id: "choking", title: title(4), pieces: [{ kind: "step", n: 4 }, bench(machCard), bench(exampleChoke)] },
    { id: "adiabatic", title: title(5), pieces: [{ kind: "step", n: 5 }, bench(exampleAdiabatic), bench(exampleHeat)] },
    { id: "validity", title: title(6), pieces: [{ kind: "step", n: 6 }, bench(validityCard)] },
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Compressible flow of a gas in a pipe",
    question: GAS_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          At {flow} kmol/h a line of {len} m delivers{" "}
          {ok ? <>{g4(line.P2 * BAR)} bar ({g4(line.P2mean * BAR)} bar by the mean-density formula)</>
            : <>no steady isothermal solution (it is choked)</>}; the longest line at this flow is
          L_max = {g4(st.Lmax)} m.
        </Text>
        <OriginMark of={["page", "assumption"]} set={SET}
          note="the page's arithmetic (the engine's equations) at the flow and length of the controls" />
      </Group>
    ),
    steps: GAS_STEPS, quiz: GAS_QUIZ, limits: GAS_LIMITS,
    blocks,
  };
  return <LessonDocument tool="gas-line" doc={doc} />;
}
