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
  TwoRootsTool (EduTools): "Why does a fluid have two roots?" -- the loop of a
  cubic equation of state, its spinodals, Maxwell's equal areas, metastable
  states, and which root the engine takes.  A chapter of the Phase equilibrium
  family.

  THE TASK, in one sentence: at one temperature and pressure the cubic gives
  me a liquid volume and a vapour volume; which is the fluid, what are the
  others, and which does the engine take?

  WHERE EVERY NUMBER COMES FROM.
    ENGINE, recorded: `gui/src/case/twoRootsRecorded.json`, written by
    `bin/curate/c547_two_roots_table.py` from `choupoProps` scans of pure
    propane on Peng-Robinson: Z and v under the vapour label along each
    isotherm, the equation's own saturation pressure (P_bubble), the record's
    vapour-pressure correlation, and the pseudo-root advisories verbatim.
    PAGE, live: the same cubic written for one component in
    `case/twoRoots.ts` (closed-form algebra, two bisections), which draws the
    whole loop.  Every card says which is which, and tests/twoRoots.test.ts
    holds the page's vapour root, pseudo-root and saturation pressure to the
    engine's recorded numbers.

  Theory: \label{sec:cubic-two-roots} in docs/theoryGuide.tex.
\*---------------------------------------------------------------------------*/

import { Suspense, lazy, useMemo, useState, type ComponentProps, type ReactNode } from "react";
import {
  Badge, Box, Group, Loader, SegmentedControl, Stack, Table, Text, Title,
} from "@mantine/core";

import { KnobSlider, type PanelKnob } from "./knobPanel.js";
import { OriginMark, type OriginKind } from "./origin.js";
import { LessonDocument, type LessonDoc } from "./lessonDocument.js";
import { TWO_ROOTS_LIMITS, TWO_ROOTS_QUIZ, TWO_ROOTS_STEPS } from "./twoRootsLesson.js";
import {
  AofP, BofP, FLUID, ISOTHERM_TEMPERATURES, R_GAS, RECORD, cubicAt, isothermCurve,
  isothermRecord, labelledRoot, lnPhi, loopAreas, saturation, spinodals, stateKind, zRoots,
  type Cubic,
} from "../../case/twoRoots.js";

// ---- the knob ---------------------------------------------------------------------

const PRESSURE_KNOB: PanelKnob = {
  id: "pressure",
  label: "Pressure of the horizontal line",
  unit: "bar",
  min: 1, max: 60, step: 0.25,
  why: "Moves the line of constant pressure across the isotherm. The roots, the areas and "
    + "the fugacities are recomputed by the page's algebra at every move; the engine's "
    + "recorded points do not move.",
};

const DEFAULT_T = 320;

// ---- small layout helpers -----------------------------------------------------------

const GRID = "var(--mantine-color-default-border)";

function Panel({ n, title, origin, originNote, children }: {
  n: number; title: string; origin: OriginKind | readonly OriginKind[];
  originNote?: string; children: ReactNode;
}): JSX.Element {
  return (
    <Box px="sm" py="sm" data-two-roots-card={n}
      style={{ border: `1px solid ${GRID}`, borderRadius: 6 }}>
      <Title order={5} mb={4}>{title}</Title>
      <Box mb={8}><OriginMark of={origin} note={originNote} /></Box>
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
    <Box style={{ height: 400, minWidth: 0 }} data-two-roots-chart="">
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

function isothermSpec(T: number, view: TwoRootsView, shade: boolean): ChartSpec {
  const rec = isothermRecord(T);
  const curve = isothermCurve(view.c, V_MAX);
  const yLo = Math.max(-40, Math.min(0, view.sp ? view.sp.PL / 1e5 * 1.15 : 0));
  const traces: object[] = [
    { type: "scatter", mode: "lines", name: "isotherm of the cubic (page algebra)",
      x: curve.map((p) => p.v * 1000), y: curve.map((p) => p.P / 1e5),
      line: { color: COL.iso, width: 2.5 } },
    { type: "scatter", mode: "markers", name: "engine, vapour label (recorded)",
      x: rec.points.map((p) => p.v_m3mol * 1000), y: rec.points.map((p) => p.P_Pa / 1e5),
      marker: { color: COL.eng, size: 6, symbol: "circle-open" } },
    { type: "scatter", mode: "markers", name: "roots at the slider's pressure (page algebra)",
      x: view.roots.map((r) => r.v * 1000), y: view.roots.map(() => view.P / 1e5),
      marker: { size: 13, symbol: "diamond", color: view.roots.map((r) =>
        r.kind === "unstable" ? COL.mid : r.kind.includes("liquid") ? COL.liq : COL.vap) },
      text: view.roots.map((r) => r.kind), hovertemplate: "v = %{x:.4g} L/mol<br>%{text}<extra></extra>" },
  ];
  const shapes: object[] = [
    { type: "line", x0: view.c.b * 1080, x1: V_MAX * 1000, y0: view.P / 1e5, y1: view.P / 1e5,
      line: { color: COL.line, width: 1.5, dash: "dash" } },
  ];
  if (shade && view.sp) shapes.push({ type: "rect", x0: view.sp.vL * 1000, x1: view.sp.vV * 1000,
    y0: yLo, y1: 65, fillcolor: "rgba(158,158,158,0.18)", line: { width: 0 } });
  if (shade && view.sat) shapes.push({ type: "line", x0: view.sat.vL * 1000, x1: view.sat.vV * 1000,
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

function engineSpec(T: number, view: TwoRootsView): ChartSpec {
  const rec = isothermRecord(T);
  const Ps = rec.points.map((p) => p.P_Pa);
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
      { type: "scatter", mode: "lines", name: "page: the picker's rule, vapour label",
        x: Ps.map((p) => p / 1e5), y: vap.map((r) => r.Z), line: { color: COL.vap, width: 2 } },
      { type: "scatter", mode: "lines", name: "page: the picker's rule, liquid label",
        x: Ps.map((p) => p / 1e5), y: liq.map((r) => r.Z), line: { color: COL.liq, width: 2 } },
      { type: "scatter", mode: "markers", name: "engine, vapour label (recorded)",
        x: Ps.map((p) => p / 1e5), y: rec.points.map((p) => p.Z),
        marker: { color: COL.eng, size: 7, symbol: "circle-open" } },
    ], shapes, annotations, yRange: [0, 1.05] };
}

// ---- the tool -------------------------------------------------------------------------

export function TwoRootsTool(): JSX.Element {
  const [T, setT] = useState<number>(DEFAULT_T);
  const [Pbar, setPbar] = useState(12);

  const view = useMemo(() => viewAt(T, Pbar * 1e5), [T, Pbar]);
  const rec = isothermRecord(T);
  const { sp, sat, areas, roots } = view;
  const nearest = rec.points.reduce((best, p) =>
    Math.abs(p.P_Pa - view.P) < Math.abs(best.P_Pa - view.P) ? p : best);
  const pageAtNearest = labelledRoot(view.c, nearest.P_Pa, false);

  const card1 = (
    <Panel n={1} title="Try it: count the crossings"
      origin={["page", "engine"]}
      originNote="the curve and the diamonds are this page's algebra on the Peng-Robinson cubic with the engine's constants; the open circles are a RECORDED engine run (choupoProps, vapour label)">
      <Box style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
        <Stack gap={8}><KnobSlider knob={PRESSURE_KNOB} value={Pbar} onChange={setPbar} showWhy /></Stack>
        <Stack gap={8}>
          <Group gap={8} wrap="wrap" data-two-roots-chips="roots">
            <Chip filled color="teal">
              {T} K, {f(Pbar, 2)} bar: {roots.length} real root{roots.length === 1 ? "" : "s"} above B
            </Chip>
            {roots.map((r, i) => (
              <Chip key={i} color={r.kind === "unstable" ? "gray" : r.kind.includes("liquid") ? "blue" : "orange"}>
                Z = {f(r.Z, 4)}, v = {litre(r.v)} L/mol: {r.kind}
              </Chip>))}
            <Chip color="green">
              engine at {bar(nearest.P_Pa)} bar, vapour label: Z = {f(nearest.Z, 4)} (page: {f(pageAtNearest.Z, 4)}
              {pageAtNearest.pseudo ? ", a pseudo-root" : ""})
            </Chip>
          </Group>
        </Stack>
      </Box>
      <ChartBox spec={isothermSpec(T, view, false)} />
      <Text size="xs" c="dimmed">
        Recorded run: <code>bin/curate/c547_two_roots_table.py</code> writes a <code>propertyScan1D</code>{" "}
        case per isotherm (pure {FLUID.name}, <code>formulation phiPhi</code>, <code>model PengRobinson</code>)
        and runs <code>choupoProps</code>. Constants from {FLUID.source}: T_c = {f(FLUID.Tc_K, 2)} K,
        P_c = {bar(FLUID.Pc_Pa)} bar, acentric factor {f(FLUID.omega, 4)}.
      </Text>
    </Panel>
  );

  const card2 = (
    <Panel n={2} title="The spinodals of every recorded isotherm"
      origin="page"
      originNote="the page's algebra: beta = h(u) solved by bisection on each side of the cubic's critical volume">
      <Group gap={8} wrap="wrap" data-two-roots-chips="spinodals">
        {sp
          ? <>
              <Chip filled color="teal">
                {T} K: liquid spinodal at {bar(sp.PL)} bar ({litre(sp.vL)} L/mol), vapour spinodal at{" "}
                {bar(sp.PV)} bar ({litre(sp.vV)} L/mol)
              </Chip>
              {sp.PL < 0 && <Chip color="orange">the liquid spinodal pressure is negative: a liquid under tension</Chip>}
            </>
          : <Chip filled color="gray">{T} K is above the critical temperature: the isotherm is monotone, no spinodal</Chip>}
      </Group>
      <ChartBox spec={isothermSpec(T, view, true)} />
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
              const c = cubicAt(t), s = spinodals(c), st = saturation(c);
              return (
                <Table.Tr key={t} fw={t === T ? 700 : undefined}>
                  <Table.Td>{t}</Table.Td><Table.Td>{f(t / FLUID.Tc_K, 3)}</Table.Td><Table.Td>{f(c.beta, 3)}</Table.Td>
                  <Table.Td>{s ? bar(s.PL) : "none"}</Table.Td><Table.Td>{st ? bar(st.P) : "none"}</Table.Td>
                  <Table.Td>{s ? bar(s.PV) : "none"}</Table.Td>
                  <Table.Td>{s && st ? `${litre(s.vL)}, ${litre(st.vL)}, ${litre(st.vV)}, ${litre(s.vV)}` : "monotone isotherm"}</Table.Td>
                </Table.Tr>);
            })}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="xs" c="dimmed">
        The grey band is the unstable stretch between the two spinodal volumes; the orange segment is the
        tie line at the saturation pressure of step 3.
      </Text>
    </Panel>
  );

  const fug = fugacitySpec(T, view);
  const card3 = (
    <Panel n={3} title="Equal fugacities and equal areas"
      origin={["page", "engine"]}
      originNote="the areas and the fugacity curves are the page's algebra; P_bubble is the engine's recorded saturation pressure of the same cubic; the correlation is the component record's own, with its fitted window">
      <Group gap={8} wrap="wrap" data-two-roots-chips="maxwell">
        {areas
          ? <>
              <Chip filled color="teal">
                at {f(Pbar, 2)} bar: area below the line {f(areas.below, 1)} J/mol, area above {f(areas.above, 1)} J/mol
              </Chip>
              <Chip color={Math.abs(areas.above - areas.below) < 1 ? "teal" : "orange"}>
                ln φ_L − ln φ_V = {f(roots[0]!.lnPhi - roots[2]!.lnPhi, 4)}; (area above − area below) / R T ={" "}
                {f((areas.above - areas.below) / (R_GAS * T), 4)}
              </Chip>
            </>
          : <Chip color="gray">at {f(Pbar, 2)} bar the line cuts the isotherm once: no areas to compare</Chip>}
        {sat && <Chip color="gray">the two vanish together at {bar(sat.P)} bar; set the slider there</Chip>}
      </Group>
      {fug && <ChartBox spec={fug} />}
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
                  <Table.Td>{eng !== null ? (eng / 1e5).toFixed(4) : "not recorded"}</Table.Td>
                  <Table.Td>{st && eng !== null ? (st.P / eng - 1).toExponential(1) : "n/a"}</Table.Td>
                  <Table.Td>{cor !== null ? (cor / 1e5).toFixed(4) : "not recorded"}
                    {cor !== null && (t < FLUID.PsatRange_K[0] || t > FLUID.PsatRange_K[1])
                      ? " (outside its window)" : ""}</Table.Td>
                  <Table.Td>{eng !== null && cor !== null ? pct(eng / cor - 1) : "n/a"}</Table.Td>
                </Table.Tr>);
            })}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="xs" c="dimmed">
        The record&apos;s {FLUID.PsatModel} correlation was fitted between {f(FLUID.PsatRange_K[0], 1)} and{" "}
        {f(FLUID.PsatRange_K[1], 1)} K ({FLUID.source}). The last column is the distance between two models of
        one fluid; neither is the measurement.
      </Text>
    </Panel>
  );

  const card4 = (
    <Panel n={4} title="What each root is at the slider's pressure"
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
                <Table.Td>{roots.length === 1 ? "the one root" : ["smallest", "middle", "largest"][i]}</Table.Td>
                <Table.Td>{f(r.Z, 5)}</Table.Td><Table.Td>{litre(r.v)}</Table.Td>
                <Table.Td>{f(r.lnPhi, 4)}</Table.Td><Table.Td fw={700}>{r.kind}</Table.Td>
              </Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Wide>
      {sat && sp && (
        <Text size="sm" data-two-roots-summary="states">
          At {T} K the liquid is metastable (superheated) between {bar(Math.max(sp.PL, 0))} and {bar(sat.P)} bar
          {sp.PL < 0 ? ", and under tension down to the negative spinodal pressure" : ""}; the vapour is metastable
          (subcooled) between {bar(sat.P)} and {bar(sp.PV)} bar. Move the slider through those windows and read the
          state column.
        </Text>
      )}
    </Panel>
  );

  const card5 = (
    <Panel n={5} title="The root the engine returned, along the isotherm"
      origin={["engine", "page"]}
      originNote="the open circles are the engine's recorded Z under the vapour label; the lines are the page's statement of the picker's rule for each label, on the same cubic">
      <ChartBox spec={engineSpec(T, view)} />
      {rec.advisories.length > 0
        ? <Box component="pre" p="xs" data-two-roots-advisory=""
            style={{ border: `1px solid ${GRID}`, borderRadius: 4, whiteSpace: "pre-wrap", fontSize: 12, margin: 0 }}>
            {rec.advisories.join("\n")}</Box>
        : <Text size="xs" c="dimmed" data-two-roots-advisory="">
            The engine raised no pseudo-root advisory on this scan.</Text>}
      <Text size="xs" c="dimmed">
        The advisories are quoted from the log of the recorded run, each label announced once. Between the
        saturation line and the vapour spinodal the engine&apos;s circles stay on the vapour branch: a metastable
        vapour, returned because the vapour was asked for. Beyond the spinodal they follow the straight
        pseudo-root. A LIQUID advisory, where one is printed, comes from the same run&apos;s bubble-pressure
        search, the only request of this case that asks for the liquid root: on its way to the saturation
        pressure it tried a pressure below the liquid spinodal.
      </Text>
    </Panel>
  );

  const c0 = cubicAt(DEFAULT_T), sat0 = saturation(c0), sp0 = spinodals(c0);
  const rec0 = isothermRecord(DEFAULT_T);
  const lead = (
    <>
      The question: at one temperature and pressure a cubic equation of state can return a liquid
      volume and a vapour volume, so which one is the fluid? The one idea: below the critical
      temperature the isotherm has a loop; its two turning points (the spinodals) bound the states
      that cannot exist, one pressure inside the loop makes liquid and vapour equal in fugacity (the
      vapour pressure), and between that pressure and each spinodal a root is metastable. The first
      number: for {FLUID.name} at {DEFAULT_T} K the loop runs from {bar(sp0!.PL)} to {bar(sp0!.PV)} bar
      and the cubic&apos;s vapour pressure is {bar(sat0!.P)} bar on the page
      {rec0.P_bubble_Pa !== null ? ` and ${bar(rec0.P_bubble_Pa)} bar in the engine's run` : ""}.
    </>
  );

  const isotherm = (
    <Group gap={10} align="center" wrap="wrap">
      <Text size="sm" fw={600}>Recorded isotherm</Text>
      <SegmentedControl size="xs" value={String(T)} onChange={(v) => setT(Number(v))}
        data={ISOTHERM_TEMPERATURES.map((t) => ({ label: `${t} K`, value: String(t) }))} />
    </Group>
  );

  const doc: LessonDoc = {
    title: "Why does a fluid have two roots?",
    lead,
    question: "Five questions in the order a calculation meets them: why one pressure gives "
      + "three volumes, which of them cannot exist, which pressure is the vapour pressure, what "
      + "the states in between are, and which root the engine returns.",
    steps: TWO_ROOTS_STEPS, quiz: TWO_ROOTS_QUIZ, limits: TWO_ROOTS_LIMITS,
    sections: {
      question: [{ kind: "step", n: 1 }],
      try: [{ kind: "bench", node: card1 }],
      see: [
        { kind: "step", n: 2 }, { kind: "bench", node: card2 },
        { kind: "step", n: 3 }, { kind: "bench", node: card3 },
      ],
      why: [
        { kind: "step", n: 4 }, { kind: "bench", node: card4 },
        { kind: "step", n: 5 }, { kind: "bench", node: card5 },
      ],
    },
  };
  return <LessonDocument tool="two-roots" doc={doc} alerts={isotherm} />;
}
