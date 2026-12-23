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
  TwoRootsTool (EduTools): the chapter "Roots of a cubic equation of state" of
  the Phase equilibrium family, a handbook chapter with a live engine (C535,
  docs/design/c535-handbook-chapter.md): the isotherm of a cubic, its
  spinodals, the saturation pressure of the equation, the metastable states,
  and the root the engine returns.

  WHAT THE READER DOES, in one sentence: an engineer opens the chapter to
  learn, or to look up, what the roots of a cubic equation of state are at
  one temperature and pressure, finds the isotherm and its controls on the
  first screen, and reads the section titled by the quantity wanted.

  WHERE EVERY NUMBER COMES FROM.
    ENGINE, live: a `propertyScan1D` in pressure of pure propane with a
    Peng-Robinson vapour, synthesized and run by `choupoProps` in the browser
    at the chosen isotherm (Z and v under the vapour label).  Where the
    engine is not loaded the same points are read from the recorded run.
    ENGINE, recorded: `gui/src/case/twoRootsRecorded.json`, written by
    `bin/curate/c547_two_roots_table.py` (formulation phiPhi): the equation's
    own saturation pressure (P_bubble), the record's vapour-pressure
    correlation, the pseudo-root advisories verbatim, with the case's name
    and the engine's commit.
    PAGE, live: the same cubic written for one component in
    `case/twoRoots.ts` (closed-form algebra, two bisections), which draws the
    whole loop.  Every example says which is which, and tests/twoRoots.test.ts
    holds the page's vapour root, pseudo-root and saturation pressure to the
    engine's recorded numbers.

  Theory: \label{sec:cubic-two-roots} in docs/theoryGuide.tex.
\*---------------------------------------------------------------------------*/

import { Suspense, lazy, useMemo, useState, type ComponentProps, type ReactNode } from "react";
import {
  Badge, Box, Group, Loader, SegmentedControl, Stack, Table, Text, Title,
} from "@mantine/core";

import { useEngineCsv } from "./engineBench.js";
import { KnobSlider, type PanelKnob } from "./knobPanel.js";
import { OriginMark, type EngineRun, type OriginKind } from "./origin.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  TWO_ROOTS_LIMITS, TWO_ROOTS_OPENING, TWO_ROOTS_QUIZ, TWO_ROOTS_STEPS,
} from "./twoRootsLesson.js";
import type { ExploreSpec } from "../../case/exploreSynth.js";
import {
  AofP, BofP, FLUID, ISOTHERM_TEMPERATURES, OMEGA_A, OMEGA_B, R_GAS, RECORD, criticalOfCubic,
  cubicAt, isothermCurve, isothermRecord, labelledRoot, lnPhi, loopAreas, parseIsothermCsv,
  saturation, spinodals, stateKind, zRoots,
  type Cubic, type IsoPoint,
} from "../../case/twoRoots.js";

// ---- the knob ---------------------------------------------------------------------

const PRESSURE_KNOB: PanelKnob = {
  id: "pressure",
  label: "Pressure of the line of constant pressure",
  unit: "bar",
  min: 1, max: 60, step: 0.25,
  why: "The pressure at which the roots, the areas and the fugacity coefficients of the "
    + "examples are evaluated by the page's algebra. The engine's points are a scan over "
    + "the whole range and are independent of it.",
};

const DEFAULT_T = 320;

/** The scan the engine runs in the browser: the range and grid of the recorded run. */
const SCAN = { from: 1e5, to: 60e5, n: 119 } as const;
const LIVE_CASE = `scratch propertyScan1D in P, pure ${FLUID.name}, vapour model PengRobinson`;
const RECORDED: EngineRun = { mode: "recorded", case: RECORD.case, commit: RECORD.engineCommit };

// ---- small layout helpers -----------------------------------------------------------

const GRID = "var(--mantine-color-default-border)";

/** A worked example: its number, what it computes, and the origin of its numbers. */
function Example({ n, title, origin, run, originNote, children }: {
  n: number; title: string; origin: OriginKind | readonly OriginKind[];
  run?: EngineRun; originNote?: string; children: ReactNode;
}): JSX.Element {
  return (
    <Box px="sm" py="sm" data-example={n}
      style={{ border: `1px solid ${GRID}`, borderRadius: 6 }}>
      <Title order={5} mb={4}>Example {n}. {title}</Title>
      <Box mb={8}><OriginMark of={origin} note={originNote} run={run} /></Box>
      <Stack gap={10}>{children}</Stack>
    </Box>
  );
}

function Chip({ children, color = "cyan", filled = false }: {
  children: ReactNode; color?: string; filled?: boolean;
}): JSX.Element {
  return (
    <Badge variant={filled ? "filled" : "light"} color={color} size="lg"
      styles={{ root: { textTransform: "none", height: "auto", paddingBlock: 4,
        whiteSpace: "normal" } }}>
      {children}
    </Badge>
  );
}

function Wide({ children }: { children: ReactNode }): JSX.Element {
  return <Box style={{ overflowX: "auto", maxWidth: "100%" }}>{children}</Box>;
}

const f = (v: number, d = 3): string => v.toFixed(d);
const bar = (Pa: number): string => (Pa / 1e5).toFixed(2);
const litre = (m3: number): string => (m3 * 1000).toPrecision(4);
const pct = (v: number): string => `${(100 * v).toFixed(2)} %`;

// ---- the charts (plotly is deferred: it touches `self` at module load) --------------

interface ChartSpec { title: string; x: string; y: string; traces: object[]; shapes?: object[];
  annotations?: object[]; xRange?: [number, number]; yRange?: [number, number]; xLog?: boolean }

const Chart = lazy(async () => {
  const { Plot, PLOT_CONFIG, darkLayout } = await import("../plotting/plotly.js");
  type PlotData = ComponentProps<typeof Plot>["data"];
  function ChartInner({ spec }: { spec: ChartSpec }) {
    return (
      <Plot
        data={spec.traces as PlotData}
        layout={{
          ...darkLayout,
          margin: { ...darkLayout.margin, t: 44, l: 64 },
          title: { text: spec.title, font: { ...darkLayout.font, size: 13 } },
          xaxis: { ...darkLayout.xaxis, title: { text: spec.x },
            ...(spec.xLog ? { type: "log" as const } : {}),
            ...(spec.xRange ? { range: spec.xRange } : {}) },
          yaxis: { ...darkLayout.yaxis, title: { text: spec.y },
            ...(spec.yRange ? { range: spec.yRange } : {}) },
          legend: { ...darkLayout.legend, orientation: "h" as const, x: 0, y: -0.28,
            xanchor: "left" as const },
          shapes: spec.shapes ?? [], annotations: spec.annotations ?? [],
        }}
        config={PLOT_CONFIG}
        style={{ width: "100%", height: "100%" }}
        useResizeHandler
      />
    );
  }
  return { default: ChartInner };
});

const COL = {
  iso: "#26c6da", liq: "#64b5f6", vap: "#ffb74d", mid: "#9e9e9e", eng: "#a5d6a7",
  warm: "#ff8a65", line: "#ce93d8",
};

function ChartBox({ spec }: { spec: ChartSpec }): JSX.Element {
  return (
    <Box style={{ height: 360, minWidth: 0 }} data-two-roots-chart="">
      <Suspense fallback={<Group gap={8} p="md"><Loader size="sm" />
        <Text size="sm" c="dimmed">loading the plot…</Text></Group>}>
        <Chart spec={spec} />
      </Suspense>
    </Box>
  );
}

// ---- what the page computes at (T, P) ------------------------------------------------

export interface TwoRootsView {
  c: Cubic;
  P: number;
  roots: { Z: number; v: number; lnPhi: number; kind: string }[];
  sp: ReturnType<typeof spinodals>;
  sat: ReturnType<typeof saturation>;
  areas: ReturnType<typeof loopAreas>;
}

export function viewAt(T_K: number, P_Pa: number): TwoRootsView {
  const c = cubicAt(T_K);
  const A = AofP(c, P_Pa), B = BofP(c, P_Pa);
  const RT = R_GAS * T_K;
  const roots = zRoots(A, B).map((Z) => {
    const v = Z * RT / P_Pa;
    return { Z, v, lnPhi: lnPhi(A, B, Z), kind: stateKind(c, v) as string };
  });
  return { c, P: P_Pa, roots, sp: spinodals(c), sat: saturation(c), areas: loopAreas(c, P_Pa) };
}

// ---- chart builders (they lay numbers out; the numbers are made above) ----------------

const V_MAX = 0.02;   // m3/mol: the right edge of the isotherm plots (20 L/mol)

function isothermSpec(T: number, view: TwoRootsView, engine: readonly IsoPoint[], engineName: string): ChartSpec {
  const curve = isothermCurve(view.c, V_MAX);
  const yLo = Math.max(-40, Math.min(0, view.sp ? view.sp.PL / 1e5 * 1.15 : 0));
  const traces: object[] = [
    { type: "scatter", mode: "lines", name: "isotherm of the cubic (page algebra)",
      x: curve.map((p) => p.v * 1000), y: curve.map((p) => p.P / 1e5),
      line: { color: COL.iso, width: 2.5 } },
    { type: "scatter", mode: "markers", name: engineName,
      x: engine.map((p) => p.v_m3mol * 1000), y: engine.map((p) => p.P_Pa / 1e5),
      marker: { color: COL.eng, size: 6, symbol: "circle-open" } },
    { type: "scatter", mode: "markers", name: "roots at the set pressure (page algebra)",
      x: view.roots.map((r) => r.v * 1000), y: view.roots.map(() => view.P / 1e5),
      marker: { size: 13, symbol: "diamond", color: view.roots.map((r) =>
        r.kind === "unstable" ? COL.mid : r.kind.includes("liquid") ? COL.liq : COL.vap) },
      text: view.roots.map((r) => r.kind), hovertemplate: "v = %{x:.4g} L/mol<br>%{text}<extra></extra>" },
  ];
  const shapes: object[] = [
    { type: "line", x0: view.c.b * 1080, x1: V_MAX * 1000, y0: view.P / 1e5, y1: view.P / 1e5,
      line: { color: COL.line, width: 1.5, dash: "dash" } },
  ];
  if (view.sp) shapes.push({ type: "rect", x0: view.sp.vL * 1000, x1: view.sp.vV * 1000,
    y0: yLo, y1: 65, fillcolor: "rgba(158,158,158,0.18)", line: { width: 0 } });
  if (view.sat) shapes.push({ type: "line", x0: view.sat.vL * 1000, x1: view.sat.vV * 1000,
    y0: view.sat.P / 1e5, y1: view.sat.P / 1e5, line: { color: COL.warm, width: 2 } });
  return { title: `${FLUID.name} on ${RECORD.eos} at ${T} K`, x: "molar volume v [L/mol]",
    y: "pressure P [bar]", traces, shapes, xLog: true,
    xRange: [Math.log10(view.c.b * 1080), Math.log10(V_MAX * 1000)], yRange: [yLo, 65] };
}

function fugacitySpec(T: number, view: TwoRootsView): ChartSpec | null {
  const { c, sp, sat } = view;
  if (!sp || !sat) return null;
  const lo = Math.max(sp.PL, 0.02e5), hi = sp.PV;
  const P: number[] = [], L: number[] = [], V: number[] = [];
  for (let i = 1; i < 120; ++i) {
    const p = lo + (hi - lo) * i / 120;
    const A = AofP(c, p), B = BofP(c, p), z = zRoots(A, B);
    if (z.length < 3) continue;
    P.push(p / 1e5); L.push(lnPhi(A, B, z[0]!)); V.push(lnPhi(A, B, z[2]!));
  }
  return { title: `ln of the fugacity coefficient on the two roots at ${T} K`,
    x: "pressure P [bar]", y: "ln φ",
    traces: [
      { type: "scatter", mode: "lines", name: "liquid root", x: P, y: L, line: { color: COL.liq, width: 2.5 } },
      { type: "scatter", mode: "lines", name: "vapour root", x: P, y: V, line: { color: COL.vap, width: 2.5 } },
    ],
    shapes: [{ type: "line", x0: sat.P / 1e5, x1: sat.P / 1e5, y0: Math.min(...V, ...L), y1: Math.max(...V, ...L),
      line: { color: COL.warm, width: 2, dash: "dash" } }],
    annotations: [{ x: sat.P / 1e5, y: Math.max(...V, ...L), text: "saturation", showarrow: false,
      yanchor: "bottom", font: { color: COL.warm } }] };
}

function engineSpec(T: number, view: TwoRootsView, engine: readonly IsoPoint[], engineName: string): ChartSpec {
  const Ps = engine.map((p) => p.P_Pa);
  const lab = (liquid: boolean) => Ps.map((p) => labelledRoot(view.c, p, liquid));
  const vap = lab(false), liq = lab(true);
  const shapes: object[] = [];
  const annotations: object[] = [];
  const mark = (x: number, text: string, color: string): void => {
    shapes.push({ type: "line", x0: x, x1: x, y0: 0, y1: 1, line: { color, width: 1.5, dash: "dot" } });
    annotations.push({ x, y: 1, text, showarrow: false, yanchor: "bottom", font: { color } });
  };
  if (view.sat) mark(view.sat.P / 1e5, "saturation", COL.warm);
  if (view.sp) mark(view.sp.PV / 1e5, "vapour spinodal", COL.mid);
  return { title: `Z under each label along the ${T} K isotherm`, x: "pressure P [bar]", y: "Z",
    traces: [
      { type: "scatter", mode: "lines", name: "page: root selection rule, vapour label",
        x: Ps.map((p) => p / 1e5), y: vap.map((r) => r.Z), line: { color: COL.vap, width: 2 } },
      { type: "scatter", mode: "lines", name: "page: root selection rule, liquid label",
        x: Ps.map((p) => p / 1e5), y: liq.map((r) => r.Z), line: { color: COL.liq, width: 2 } },
      { type: "scatter", mode: "markers", name: engineName,
        x: Ps.map((p) => p / 1e5), y: engine.map((p) => p.Z),
        marker: { color: COL.eng, size: 7, symbol: "circle-open" } },
    ], shapes, annotations, yRange: [0, 1.05 * Math.max(1, ...vap.map((r) => r.Z))] };
}

// ---- the tool -------------------------------------------------------------------------

export function TwoRootsTool(): JSX.Element {
  const [T, setT] = useState<number>(DEFAULT_T);
  const [Pbar, setPbar] = useState(12);

  const view = useMemo(() => viewAt(T, Pbar * 1e5), [T, Pbar]);
  const rec = isothermRecord(T);
  const { c, sp, sat, areas, roots } = view;

  //  THE ENGINE, LIVE: the vapour-label Z and v along the chosen isotherm.
  const spec = useMemo<ExploreSpec>(() => ({
    components: [FLUID.name], properties: ["Z", "v_molar"],
    axis: { variable: "P", from: SCAN.from, to: SCAN.to, n: SCAN.n },
    state: { T, composition: { [FLUID.name]: 1 } },
    equationOfState: { model: "PengRobinson" },
  }), [T]);
  const live = useEngineCsv(spec);
  const livePoints = useMemo(() => (live.csv ? parseIsothermCsv(live.csv) : null), [live.csv]);
  const engine: readonly IsoPoint[] = livePoints ?? rec.points;
  const engineRun: EngineRun = livePoints
    ? { mode: "live", case: LIVE_CASE, responds: ["Isotherm"], busy: live.busy, runKey: T }
    : RECORDED;
  const engineName = livePoints ? "engine, vapour label (run now)" : "engine, vapour label (recorded run)";

  const nearest = engine.reduce((best, p) =>
    Math.abs(p.P_Pa - view.P) < Math.abs(best.P_Pa - view.P) ? p : best);
  const pageAtNearest = labelledRoot(c, nearest.P_Pa, false);
  const A = AofP(c, view.P), B = BofP(c, view.P);
  const crit = criticalOfCubic();

  // ---- the figure and its controls: first on the page -----------------------------------
  const figure = (
    <Box px="sm" py="sm" data-two-roots-figure="" style={{ border: `1px solid ${GRID}`, borderRadius: 6 }}>
      <Box style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
        <Stack gap={8}>
          <Group gap={10} align="center" wrap="wrap">
            <Text size="sm" fw={600}>Isotherm</Text>
            <SegmentedControl size="xs" value={String(T)} onChange={(v) => setT(Number(v))}
              data={ISOTHERM_TEMPERATURES.map((t) => ({ label: `${t} K`, value: String(t) }))} />
          </Group>
          <KnobSlider knob={PRESSURE_KNOB} value={Pbar} onChange={setPbar} showWhy />
        </Stack>
        <Stack gap={6}>
          <Group gap={8} wrap="wrap" data-two-roots-chips="roots">
            <Chip filled color="teal">
              {T} K, {f(Pbar, 2)} bar: {roots.length} real root{roots.length === 1 ? "" : "s"} above B
            </Chip>
            {roots.map((r, i) => (
              <Chip key={i} color={r.kind === "unstable" ? "gray" : r.kind.includes("liquid") ? "blue" : "orange"}>
                Z = {f(r.Z, 4)}, v = {litre(r.v)} L/mol: {r.kind}
              </Chip>))}
          </Group>
          <OriginMark of="page"
            note="the curve, the roots, the grey band and the tie line are the page's algebra on the Peng-Robinson cubic with the engine's constants" />
          <OriginMark of="engine" run={engineRun}
            note="the open circles: Z and v under the vapour label, a propertyScan1D in pressure run by choupoProps" />
        </Stack>
      </Box>
      <ChartBox spec={isothermSpec(T, view, engine, engineName)} />
      <Text size="xs" c="dimmed">
        Pure {FLUID.name}, Peng-Robinson; pressure in bar against molar volume in L/mol on a logarithmic
        axis. Grey band: the unstable interval between the spinodal volumes. Orange segment: the tie line at
        the saturation pressure of the cubic. Constants from <code>{FLUID.source}</code>: T_c ={" "}
        {f(FLUID.Tc_K, 2)} K, P_c = {bar(FLUID.Pc_Pa)} bar, acentric factor {f(FLUID.omega, 4)}.
        {live.err ? ` The engine did not run in the browser (${live.err}); the circles are the recorded run.` : ""}
      </Text>
    </Box>
  );

  const example1 = (
    <Example n={1} title="Roots of the cubic at one temperature and pressure"
      origin={["page", "engine"]} run={engineRun}
      originNote="a, b, A, B and the roots are the page's algebra; the last line sets the engine's vapour-label Z beside the page's at the nearest pressure of the scan">
      <Text size="sm" data-two-roots-summary="parameters">
        At {T} K: a = {c.a.toPrecision(5)} Pa m6/mol2, b = {(c.b * 1e6).toPrecision(5)} cm3/mol,
        β = a/(bRT) = {f(c.beta, 3)}. At {f(Pbar, 2)} bar: A = {A.toPrecision(5)}, B = {B.toPrecision(5)}.
        The cubic in Z has {roots.length} real root{roots.length === 1 ? "" : "s"} above B.
      </Text>
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" data-two-roots-table="roots">
          <Table.Thead><Table.Tr>
            <Table.Th>root</Table.Th><Table.Th>Z</Table.Th><Table.Th>v [L/mol]</Table.Th><Table.Th>u = Z/B</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {roots.map((r, i) => (
              <Table.Tr key={i}>
                <Table.Td>{roots.length === 1 ? "single" : ["smallest", "middle", "largest"][i]}</Table.Td>
                <Table.Td>{f(r.Z, 5)}</Table.Td><Table.Td>{litre(r.v)}</Table.Td><Table.Td>{f(r.Z / B, 3)}</Table.Td>
              </Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="sm" data-two-roots-summary="engine-point">
        Engine at {bar(nearest.P_Pa)} bar, vapour label: Z = {f(nearest.Z, 5)}; page, same rule, same
        pressure: Z = {f(pageAtNearest.Z, 5)}{pageAtNearest.pseudo ? " (a pseudo-root)" : ""}.
      </Text>
    </Example>
  );

  const example2 = (
    <Example n={2} title="Spinodals of propane on six isotherms"
      origin="page"
      originNote="the page's algebra: beta = h(u) solved by bisection on each side of the critical volume of the cubic, the minimum of h by a golden-section search">
      <Group gap={8} wrap="wrap" data-two-roots-chips="spinodals">
        {sp
          ? <>
              <Chip filled color="teal">
                {T} K: liquid spinodal at {bar(sp.PL)} bar ({litre(sp.vL)} L/mol), vapour spinodal at{" "}
                {bar(sp.PV)} bar ({litre(sp.vV)} L/mol)
              </Chip>
              {sp.PL < 0 && <Chip color="orange">negative liquid spinodal pressure: a liquid under tension</Chip>}
            </>
          : <Chip filled color="gray">{T} K is above the critical temperature: monotone isotherm</Chip>}
      </Group>
      <Text size="sm" data-two-roots-summary="critical">
        Critical point of the cubic, the minimum of h: u_c = {f(crit.u_c, 4)}, β_c = {f(crit.beta_c, 4)}. The
        ratio of the two constants as the engine writes them, {OMEGA_A} / {OMEGA_B} ={" "}
        {f(OMEGA_A / OMEGA_B, 4)}, is β at the critical temperature; the two agree to the rounding of the
        constants.
      </Text>
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" data-two-roots-table="spinodals">
          <Table.Thead><Table.Tr>
            <Table.Th>T [K]</Table.Th><Table.Th>T / T_c</Table.Th><Table.Th>β = a / (b R T)</Table.Th>
            <Table.Th>liquid spinodal [bar]</Table.Th><Table.Th>saturation [bar]</Table.Th>
            <Table.Th>vapour spinodal [bar]</Table.Th>
            <Table.Th>v: liquid spinodal, saturated liquid, saturated vapour, vapour spinodal [L/mol]</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {ISOTHERM_TEMPERATURES.map((t) => {
              const ct = cubicAt(t), s = spinodals(ct), st = saturation(ct);
              return (
                <Table.Tr key={t} fw={t === T ? 700 : undefined}>
                  <Table.Td>{t}</Table.Td><Table.Td>{f(t / FLUID.Tc_K, 3)}</Table.Td><Table.Td>{f(ct.beta, 3)}</Table.Td>
                  <Table.Td>{s ? bar(s.PL) : "none"}</Table.Td><Table.Td>{st ? bar(st.P) : "none"}</Table.Td>
                  <Table.Td>{s ? bar(s.PV) : "none"}</Table.Td>
                  <Table.Td>{s && st ? `${litre(s.vL)}, ${litre(st.vL)}, ${litre(st.vV)}, ${litre(s.vV)}` : "monotone isotherm"}</Table.Td>
                </Table.Tr>);
            })}
          </Table.Tbody>
        </Table>
      </Wide>
    </Example>
  );

  const fug = fugacitySpec(T, view);
  const example3 = (
    <Example n={3} title="Fugacity difference and loop areas at one pressure"
      origin="page"
      originNote="the page's algebra: ln phi on the smallest and largest roots, and the two areas in closed form from the integral of P dv">
      <Group gap={8} wrap="wrap" data-two-roots-chips="maxwell">
        {areas
          ? <>
              <Chip filled color="teal">
                {T} K, {f(Pbar, 2)} bar: area below the line {f(areas.below, 1)} J/mol, area above {f(areas.above, 1)} J/mol
              </Chip>
              <Chip color={Math.abs(areas.above - areas.below) < 1 ? "teal" : "orange"}>
                ln φ_L − ln φ_V = {f(roots[0]!.lnPhi - roots[2]!.lnPhi, 4)}; (area above − area below) / R T ={" "}
                {f((areas.above - areas.below) / (R_GAS * T), 4)}
              </Chip>
            </>
          : <Chip color="gray">{T} K, {f(Pbar, 2)} bar: one root, the line encloses nothing with the isotherm</Chip>}
        {sat && <Chip color="gray">both differences are zero at {bar(sat.P)} bar, the saturation pressure of the cubic</Chip>}
      </Group>
      {fug && <ChartBox spec={fug} />}
    </Example>
  );

  const example4 = (
    <Example n={4} title="Saturation pressure: page, engine and correlation"
      origin={["page", "engine"]} run={RECORDED}
      originNote="equal fugacity is the page's algebra; P_bubble is the engine's saturation pressure of the same cubic (formulation phiPhi); the correlation is the component record's own, as the engine evaluated it">
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" data-two-roots-table="saturation">
          <Table.Thead><Table.Tr>
            <Table.Th>T [K]</Table.Th><Table.Th>page: equal fugacity [bar]</Table.Th>
            <Table.Th>engine: P_bubble of the cubic [bar]</Table.Th><Table.Th>page against engine</Table.Th>
            <Table.Th>record&apos;s {FLUID.PsatModel} correlation [bar]</Table.Th><Table.Th>cubic against correlation</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {ISOTHERM_TEMPERATURES.map((t) => {
              const st = saturation(cubicAt(t)), r = isothermRecord(t);
              const eng = r.P_bubble_Pa, cor = r.Psat_corr_Pa;
              return (
                <Table.Tr key={t} fw={t === T ? 700 : undefined}>
                  <Table.Td>{t}</Table.Td><Table.Td>{st ? (st.P / 1e5).toFixed(4) : "none"}</Table.Td>
                  <Table.Td>{eng !== null ? (eng / 1e5).toFixed(4) : "none (supercritical)"}</Table.Td>
                  <Table.Td>{st && eng !== null ? (st.P / eng - 1).toExponential(1) : "n/a"}</Table.Td>
                  <Table.Td>{cor !== null ? (cor / 1e5).toFixed(4) : "none (supercritical)"}
                    {cor !== null && (t < FLUID.PsatRange_K[0] || t > FLUID.PsatRange_K[1])
                      ? " (outside its window)" : ""}</Table.Td>
                  <Table.Td>{eng !== null && cor !== null ? pct(eng / cor - 1) : "n/a"}</Table.Td>
                </Table.Tr>);
            })}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="xs" c="dimmed">
        The record&apos;s {FLUID.PsatModel} correlation is fitted between {f(FLUID.PsatRange_K[0], 1)} and{" "}
        {f(FLUID.PsatRange_K[1], 1)} K (<code>{FLUID.source}</code>). The last column is the difference between
        two models of one fluid; neither is a measurement.
      </Text>
    </Example>
  );

  const example5 = (
    <Example n={5} title="State of each root at one pressure"
      origin="page"
      originNote="the page's algebra: each root is classified by its volume against the saturation and spinodal volumes of the isotherm">
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" data-two-roots-table="states">
          <Table.Thead><Table.Tr>
            <Table.Th>root</Table.Th><Table.Th>Z</Table.Th><Table.Th>v [L/mol]</Table.Th>
            <Table.Th>ln φ</Table.Th><Table.Th>state</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {roots.map((r, i) => (
              <Table.Tr key={i}>
                <Table.Td>{roots.length === 1 ? "single" : ["smallest", "middle", "largest"][i]}</Table.Td>
                <Table.Td>{f(r.Z, 5)}</Table.Td><Table.Td>{litre(r.v)}</Table.Td>
                <Table.Td>{f(r.lnPhi, 4)}</Table.Td><Table.Td fw={700}>{r.kind}</Table.Td>
              </Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Wide>
      {sat && sp && (
        <Text size="sm" data-two-roots-summary="states">
          At {T} K and {f(Pbar, 2)} bar. On this isotherm the liquid is metastable (superheated) between{" "}
          {bar(Math.max(sp.PL, 0))} and {bar(sat.P)} bar
          {sp.PL < 0 ? ", and under tension down to the negative spinodal pressure" : ""}; the vapour is metastable
          (subcooled) between {bar(sat.P)} and {bar(sp.PV)} bar.
        </Text>
      )}
    </Example>
  );

  const example6 = (
    <Example n={6} title="Compressibility factor under the vapour label along an isotherm"
      origin={["engine", "page"]} run={engineRun}
      originNote="the open circles are the engine's Z under the vapour label; the lines are the page's statement of the root selection rule for each label, on the same cubic">
      <ChartBox spec={engineSpec(T, view, engine, engineName)} />
      <Text size="sm">
        Between the saturation pressure and the vapour spinodal pressure the engine&apos;s points follow the
        vapour branch: a metastable vapour, returned under the vapour label. Beyond the spinodal they follow
        the pseudo-root, a straight line through the origin.
      </Text>
      <Box><OriginMark of="engine" run={RECORDED}
        note="the advisory lines of the recorded run's log, verbatim, each label announced once" /></Box>
      {rec.advisories.length > 0
        ? <Box component="pre" p="xs" data-two-roots-advisory=""
            style={{ border: `1px solid ${GRID}`, borderRadius: 4, whiteSpace: "pre-wrap", fontSize: 12, margin: 0 }}>
            {rec.advisories.join("\n")}</Box>
        : <Text size="xs" c="dimmed" data-two-roots-advisory="">
            The scan at {T} K raised no pseudo-root advisory: every pressure of it has a vapour root.</Text>}
      <Text size="xs" c="dimmed">
        A liquid advisory, where one is printed, comes from the bubble-pressure search of the same recorded
        run, its only request for the liquid root: one trial pressure of the search lay below the liquid
        spinodal pressure.
      </Text>
    </Example>
  );

  // ---- the chapter: one section per quantity, titled by it -------------------------------
  const bench = (node: ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: TWO_ROOTS_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "isotherm", title: TWO_ROOTS_STEPS[0]!.title,
      pieces: [bench(figure), { kind: "step", n: 1 }, bench(example1)] },
    section("spinodals", 2, bench(example2)),
    section("saturation-pressure", 3, bench(example3), bench(example4)),
    section("metastable-states", 4, bench(example5)),
    section("root-selection", 5, bench(example6)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Roots of a cubic equation of state",
    question: TWO_ROOTS_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {FLUID.name} at {T} K:{" "}
          {sp && sat
            ? <>liquid spinodal {bar(sp.PL)} bar, saturation {bar(sat.P)} bar on the page
                {rec.P_bubble_Pa !== null ? ` and ${bar(rec.P_bubble_Pa)} bar in the engine's run` : ""}, vapour
                spinodal {bar(sp.PV)} bar.</>
            : <>above the critical temperature of {f(FLUID.Tc_K, 2)} K; one root at every pressure.</>}
        </Text>
        <OriginMark of={["page", "engine"]} run={RECORDED} />
      </Group>
    ),
    steps: TWO_ROOTS_STEPS, quiz: TWO_ROOTS_QUIZ, limits: TWO_ROOTS_LIMITS,
    blocks,
  };
  return <LessonDocument tool="two-roots" doc={doc} />;
}
