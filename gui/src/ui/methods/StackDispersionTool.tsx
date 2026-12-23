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
  StackDispersionTool -- the `stack-dispersion` chapter, in the handbook form
  (C535): the Gaussian plume and its image source, Pasquill's classes from
  Turner's key, Briggs' spreads and plume rise, the ground maximum and the
  least stack height for a declared limit (DEV.md 4c C247, Vitor 2026-11-08:
  the design of chimneys, Gaussian equations with dispersion coefficients and
  the tables as a function of the weather, day or night).

  FOUR LIVE FIGURES: (i) Turner's key with the cell of the declared weather
  marked and a picker, the class it lands on colouring the other figures;
  (ii) the plume in side view with its sigma envelope and the image source
  below ground; (iii) the ground-level concentration along x, log axes, the six
  classes, the limit and the maximum marked; (iv) a plan view of ground
  isopleths with a fence of declared radius.  Seven worked examples stand where
  their quantities are defined; the last reads the flue gas of a Gibbs reactor
  from an engine run.

  The dispersion is the chapter's own arithmetic (stackDispersionMath.ts); the
  engine has no dispersion model.  Class colours run warm (unstable) to cool
  (stable); each class is also named in every legend, because colour alone is
  not identity.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";

import {
  Alert, Anchor, Badge, Box, Group, SegmentedControl, Stack, Table,
  Text, TextInput, Title,
} from "@mantine/core";

import { rawRecordFor } from "../../case/catalogue.js";
import { useMethodRun } from "../../case/methodRun.js";
import { Plot, darkLayout } from "../plotting/plotly.js";
import { KnobField, KnobNumber, KnobSlider, PanelNote } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark, type EngineRun, type OriginKind } from "./origin.js";
import { setActiveMethodTool } from "./registry.js";
import {
  STACK_LIMITS, STACK_OPENING, STACK_QUIZ, STACK_SOURCES, STACK_STEPS,
} from "./stackDispersionLesson.js";
import {
  CLASSES, F_SPLIT, G_PER_M3_TO_MG, G_PER_M3_TO_UG, SIGMA_SETS, STABLE_DTHETA_DZ,
  TURNER_TABLE, WIND_BANDS, WINDOW_M, effectiveHeight, emissionFromStream,
  exitVelocity, finalRise, fluxOf, gepHeight, glcAt, groundMax,
  leastStackHeight, pickClasses, plumeConcentration, sigmaY, sigmaZ, windBand,
  worstClass,
  type Insolation, type NightCloud, type Release, type StabilityClass,
  type Terrain,
} from "./stackDispersionMath.js";
import {
  KNOB_D, KNOB_D_STACK, KNOB_FENCE, KNOB_HB, KNOB_HS, KNOB_Q, KNOB_TA,
  KNOB_TRAINS, KNOB_TS, KNOB_TS_STACK, KNOB_U, KNOB_VS, KNOB_WB,
  STACK_DEFAULT, STACK_SPECIES, STACK_STREAM, STACK_WITNESS, type StackKnobs,
} from "./stackDispersionToy.js";

/** Warm for unstable, grey for neutral, cool for stable. */
export const CLASS_COLORS: Record<StabilityClass, string> = {
  A: "#d9480f", B: "#f08c00", C: "#c9a400", D: "#868e96", E: "#1c7ed6", F: "#5f3dc4",
};

type Unit = "ug" | "mg";
const UNIT_LABEL: Record<Unit, string> = { ug: "µg/m3", mg: "mg/m3" };
const unitFactor = (u: Unit): number => (u === "ug" ? G_PER_M3_TO_UG : G_PER_M3_TO_MG);

/** At most `p` decimals and at most four significant digits. */
const f = (x: number | null | undefined, p = 1): string =>
  typeof x === "number" && Number.isFinite(x)
    ? (Math.abs(x) >= 1e5 || (x !== 0 && Math.abs(x) < 0.01) ? x.toExponential(2)
      : x.toFixed(Math.min(p, Math.max(0, 3 - Math.floor(Math.log10(Math.abs(x) || 1))))))
    : "—";

const KNOB_GRID = {
  display: "grid", gap: 12,
  gridTemplateColumns: "repeat(auto-fit, minmax(min(210px, 100%), 1fr))",
} as const;

function PanTable({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder withColumnBorders fz="xs" mt={6}>{children}</Table>
    </Box>
  );
}

/** A worked example, headed "Example n", standing where its quantity is defined. */
function Example({ n, title, origin, originNote, run, children }: {
  n: number; title: string; origin: OriginKind | readonly OriginKind[]; originNote: string;
  run?: EngineRun; children: React.ReactNode;
}): JSX.Element {
  return (
    <Box px="sm" py={8} data-example={n}
      style={{ border: "1px solid var(--mantine-color-default-border)", borderRadius: 6, minWidth: 0 }}>
      <Title order={5}>Example {n}. {title}</Title>
      <Box my={4}><OriginMark of={origin} note={originNote} run={run} /></Box>
      <Stack gap={8}>{children}</Stack>
    </Box>
  );
}

/** A two-column table of an example's rows. */
function Rows({ head, rows }: { head: readonly string[]; rows: readonly (readonly React.ReactNode[])[] }): JSX.Element {
  return (
    <PanTable>
      <Table.Thead><Table.Tr>{head.map((h) => <Table.Th key={h}>{h}</Table.Th>)}</Table.Tr></Table.Thead>
      <Table.Tbody>
        {rows.map((r, i) => <Table.Tr key={i}>{r.map((c, j) => <Table.Td key={j}>{c}</Table.Td>)}</Table.Tr>)}
      </Table.Tbody>
    </PanTable>
  );
}

// ---- the shared state --------------------------------------------------------

interface Setup {
  k: StackKnobs;
  /** "table" = what Turner's key gives; a letter = the declared class */
  override: "table" | StabilityClass;
  /** which of the admitted classes the single-class figures draw */
  pick: StabilityClass | null;
  unit: Unit;
}

interface Derived {
  allowed: readonly StabilityClass[];
  fromTable: readonly StabilityClass[];
  active: StabilityClass;
  r: Release;
  F: number;
  worst: ReturnType<typeof worstClass>;
  activeMax: ReturnType<typeof groundMax>;
  limitG: number;
}

export function derive(s: Setup, r: Release): Derived {
  const k = s.k;
  const fromTable = pickClasses({ ...k.weather, wind10: k.u });
  const allowed: readonly StabilityClass[] =
    s.override !== "table" ? [s.override] : fromTable.length > 0 ? fromTable : CLASSES;
  const active = s.pick && allowed.includes(s.pick) ? s.pick : allowed[0]!;
  return {
    allowed, fromTable, active, r, F: fluxOf(r),
    worst: worstClass(r, allowed, k.terrain),
    activeMax: groundMax(r, active, k.terrain),
    limitG: k.limit / G_PER_M3_TO_UG,
  };
}

const releaseOf = (k: StackKnobs): Release => ({
  Q: k.Q, u: k.u, hs: k.hs, d: k.d, vs: k.vs, Ts: k.Ts, Ta: k.Ta,
});

// ---- figure (i): Turner's key and the picker -----------------------------------

const COLS: { id: Insolation | NightCloud; group: "day" | "night"; head: string }[] = [
  { id: "strong", group: "day", head: "strong" },
  { id: "moderate", group: "day", head: "moderate" },
  { id: "slight", group: "day", head: "slight" },
  { id: "overcast", group: "night", head: "thinly overcast or 4/8 or more low cloud" },
  { id: "clear", group: "night", head: "3/8 or less cloud" },
];

export function ClassChip({ c, size = "sm" }: { c: StabilityClass; size?: "xs" | "sm" }): JSX.Element {
  return (
    <Badge size={size} radius="sm" data-class={c}
      style={{ background: CLASS_COLORS[c], color: "#fff" }}>{c}</Badge>
  );
}

export function TurnerTable({ s }: { s: Setup }): JSX.Element {
  const band = windBand(s.k.u);
  const col = s.k.weather.day ? s.k.weather.insolation : s.k.weather.cloud;
  return (
    <PanTable>
      <Table.Thead>
        <Table.Tr>
          <Table.Th rowSpan={2}>surface wind (10 m) [m/s]</Table.Th>
          <Table.Th colSpan={3} ta="center">Day: incoming solar radiation</Table.Th>
          <Table.Th colSpan={2} ta="center">Night: cloud cover</Table.Th>
        </Table.Tr>
        <Table.Tr>{COLS.map((c) => <Table.Th key={c.id}>{c.head}</Table.Th>)}</Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {WIND_BANDS.map((b) => (
          <Table.Tr key={b} data-wind-band={b}>
            <Table.Td>{b}</Table.Td>
            {COLS.map((c) => {
              const cell = TURNER_TABLE[b][c.id];
              const lit = b === band && c.id === col;
              return (
                <Table.Td key={c.id} data-lit={lit ? "yes" : undefined}
                  style={lit ? { outline: "3px solid var(--mantine-color-yellow-6)",
                    outlineOffset: -3, fontWeight: 700 } : undefined}>
                  {cell.length === 0 ? "—" : cell.join("-")}
                </Table.Td>
              );
            })}
          </Table.Tr>
        ))}
      </Table.Tbody>
    </PanTable>
  );
}

function Picker({ s, set, d }: {
  s: Setup; set: (s: Setup) => void; d: Derived;
}): JSX.Element {
  const k = s.k;
  const setK = (p: Partial<StackKnobs>) => set({ ...s, k: { ...k, ...p } });
  return (
    <Box data-figure="i">
      <Box style={KNOB_GRID}>
        <KnobField label="when">
          <SegmentedControl size="xs" fullWidth value={k.weather.day ? "day" : "night"}
            data={[{ value: "day", label: "day" }, { value: "night", label: "night" }]}
            onChange={(v) => setK({ weather: { ...k.weather, day: v === "day" } })} />
        </KnobField>
        {k.weather.day ? (
          <KnobField label="sunshine">
            <SegmentedControl size="xs" fullWidth value={k.weather.insolation}
              data={["strong", "moderate", "slight"]}
              onChange={(v) => setK({ weather: { ...k.weather, insolation: v as Insolation } })} />
          </KnobField>
        ) : (
          <KnobField label="cloud">
            <SegmentedControl size="xs" fullWidth value={k.weather.cloud}
              data={[{ value: "overcast", label: "overcast / 4/8 +" },
                { value: "clear", label: "clear / 3/8 -" }]}
              onChange={(v) => setK({ weather: { ...k.weather, cloud: v as NightCloud } })} />
          </KnobField>
        )}
        <KnobSlider knob={KNOB_U} value={k.u} onChange={(v) => setK({ u: v })} />
        <KnobField label="terrain (which sigma set)">
          <SegmentedControl size="xs" fullWidth value={k.terrain}
            data={[{ value: "rural", label: "open country" }, { value: "urban", label: "town" }]}
            onChange={(v) => setK({ terrain: v as Terrain })} />
        </KnobField>
        <KnobField label="class: Turner's key, or declared">
          <SegmentedControl size="xs" fullWidth value={s.override}
            data={[{ value: "table", label: "key" }, ...CLASSES.map((c) => ({ value: c, label: c }))]}
            onChange={(v) => set({ ...s, override: v as Setup["override"] })} />
        </KnobField>
      </Box>
      <Group mt="xs" gap="xs" align="center" data-picked="">
        <Text size="sm">Turner&apos;s key gives:</Text>
        {d.fromTable.length === 0
          ? <Text size="sm" c="dimmed">no class (a dash: night, wind under 2 m/s); all six classes are admitted.</Text>
          : d.fromTable.map((c) => <ClassChip key={c} c={c} />)}
        {s.override !== "table" && <Text size="sm" c="dimmed">class declared: {s.override}</Text>}
        {d.allowed.length > 1 && (
          <>
            <Text size="sm" c="dimmed">single-class figures show</Text>
            <SegmentedControl size="xs" value={d.active}
              data={d.allowed.map((c) => ({ value: c, label: c }))}
              onChange={(v) => set({ ...s, pick: v as StabilityClass })} />
          </>
        )}
      </Group>
      <TurnerTable s={s} />
      <Text size="xs" c="dimmed" mt={4}>
        A cell with two letters is the class between: the design searches both.  The table is
        Turner&apos;s Table 3-1 (1967 edition, p. 6).  Strong sun is a solar altitude above 60 degrees with
        clear sky, slight 15 to 35 degrees; D applies to overcast day or night; night runs from 1 h before
        sunset to 1 h after sunrise.
      </Text>
    </Box>
  );
}

// ---- figure (ii): the plume in side view ---------------------------------------

export function sideViewTraces(d: Derived, terrain: Terrain, hs: number) {
  const cls = d.active;
  const H = effectiveHeight(d.r, cls);
  const xmax = Math.min(10000, Math.max(1000, 1.4 * d.activeMax.x));
  const xs = Array.from({ length: 81 }, (_, i) => (xmax * i) / 80);
  const xr = 0.08 * xmax;
  const sz = xs.map((x) => (x <= 0 ? 0 : sigmaZ(x, cls, terrain)));
  const col = CLASS_COLORS[cls];
  const centre = xs.map((x) => (x < xr ? hs + ((H - hs) * x) / xr : H));
  const aboveEnv = xs.map((x, i) => (x < xr ? NaN : H + sz[i]!));
  const belowEnv = xs.map((x, i) => (x < xr ? NaN : H - sz[i]!));
  const traces = [
    { x: [0, xmax], y: [0, 0], type: "scatter", mode: "lines", name: "ground",
      line: { color: "#868e96", width: 3 } },
    { x: [0, 0], y: [0, hs], type: "scatter", mode: "lines", name: `stack, ${f(hs, 0)} m`,
      line: { color: "#495057", width: 6 } },
    { x: xs, y: centre, type: "scatter", mode: "lines", name: `plume center line, H = ${f(H, 0)} m`,
      line: { color: col, width: 3 } },
    { x: xs, y: aboveEnv, type: "scatter", mode: "lines", name: "± one sigma-z envelope",
      line: { color: col, width: 1.5, dash: "dot" } },
    { x: xs, y: belowEnv, type: "scatter", mode: "lines", name: "envelope, lower",
      showlegend: false, line: { color: col, width: 1.5, dash: "dot" } },
    { x: xs, y: xs.map((x) => (x < xr ? NaN : -H)), type: "scatter", mode: "lines",
      name: "image source (below the ground)", line: { color: col, width: 2, dash: "dash" } },
    { x: xs, y: xs.map((x, i) => (x < xr ? NaN : -H + sz[i]!)), type: "scatter", mode: "lines",
      name: "image envelope", showlegend: false, line: { color: col, width: 1, dash: "dashdot" } },
    { x: xs, y: xs.map((x, i) => (x < xr ? NaN : -H - sz[i]!)), type: "scatter", mode: "lines",
      name: "image envelope, lower", showlegend: false, line: { color: col, width: 1, dash: "dashdot" } },
    { x: [d.activeMax.x], y: [0], type: "scatter", mode: "markers",
      name: `ground maximum at ${f(d.activeMax.x, 0)} m`,
      marker: { symbol: "diamond", size: 12, color: col, line: { color: "#fff", width: 1 } } },
  ];
  return { traces, xmax, H };
}

function SideView({ s, d }: { s: Setup; d: Derived }): JSX.Element {
  const k = s.k;
  const { traces, xmax, H } = useMemo(
    () => sideViewTraces(d, k.terrain, k.hs), [d, k.terrain, k.hs]);
  return (
    <Box data-figure="ii" mt="sm" style={{ width: "100%", height: 420 }}>
      <Plot data={traces}
        layout={{
          ...darkLayout,
          title: { text: `Side view, class ${d.active}: the plume and its image`,
            font: { ...darkLayout.font, size: 14 } },
          xaxis: { ...darkLayout.xaxis, range: [0, xmax], title: { text: "distance downwind x  [m]" } },
          yaxis: { ...darkLayout.yaxis, range: [-1.15 * Math.max(H, 40) - 40, 1.4 * Math.max(H, 40) + 40],
            title: { text: "height z  [m]" } },
          legend: { ...darkLayout.legend, orientation: "h", y: -0.28 },
          margin: { ...darkLayout.margin, b: 130 },
        }}
        useResizeHandler style={{ width: "100%", height: "100%" }} />
    </Box>
  );
}

// ---- figure (iii): ground concentration along x ----------------------------------

export function glcCurve(r: Release, cls: StabilityClass, t: Terrain, n = 90) {
  const [lo, hi] = WINDOW_M;
  const x = Array.from({ length: n + 1 }, (_, i) => lo * Math.pow(hi / lo, i / n));
  return { x, conc: x.map((xi) => glcAt(r, cls, t, xi)) };
}

function GlcFigure({ s, d }: { s: Setup; d: Derived }): JSX.Element {
  const k = s.k;
  const fac = unitFactor(s.unit);
  const curves = useMemo(
    () => CLASSES.map((cl) => ({ cl, ...glcCurve(d.r, cl, k.terrain) })), [d.r, k.terrain]);
  const peak = Math.max(...curves.flatMap((q) => q.conc)) * fac;
  const limit = d.limitG * fac;
  const top = Math.max(peak, limit) * 2;
  const bottom = Math.min(top * 1e-4, limit / 30);
  const traces: object[] = curves.map((cv) => ({
    x: cv.x, y: cv.conc.map((v) => v * fac), type: "scatter", mode: "lines",
    name: `class ${cv.cl}${d.allowed.includes(cv.cl) ? "" : " (not admitted)"}`,
    opacity: cv.cl === d.active ? 1 : d.allowed.includes(cv.cl) ? 0.55 : 0.22,
    line: { color: CLASS_COLORS[cv.cl], width: cv.cl === d.active ? 4 : 1.5 },
  }));
  traces.push(
    { x: [WINDOW_M[0], WINDOW_M[1]], y: [limit, limit], type: "scatter", mode: "lines",
      name: `limit, ${f(limit, 3)} ${UNIT_LABEL[s.unit]}`, line: { color: "#e03131", width: 2, dash: "dash" } },
    { x: [d.activeMax.x], y: [d.activeMax.C * fac], type: "scatter", mode: "markers",
      name: `maximum of class ${d.active}: ${f(d.activeMax.C * fac, 3)} at ${f(d.activeMax.x, 0)} m`
        + (d.activeMax.atEdge ? " (at the window edge)" : ""),
      marker: { symbol: "diamond", size: 13, color: CLASS_COLORS[d.active], line: { color: "#fff", width: 1 } } },
  );
  return (
    <Box data-figure="iii" mt="sm" style={{ width: "100%", height: 460 }}>
      <Plot data={traces}
        layout={{
          ...darkLayout,
          title: { text: "Ground-level concentration on the center line, all six classes",
            font: { ...darkLayout.font, size: 14 } },
          xaxis: { ...darkLayout.xaxis, type: "log", range: [Math.log10(WINDOW_M[0]), Math.log10(WINDOW_M[1])],
            title: { text: "distance downwind x  [m]  (the window of the fits)" } },
          yaxis: { ...darkLayout.yaxis, type: "log", range: [Math.log10(bottom), Math.log10(top)],
            title: { text: `ground concentration C(x,0,0)  [${UNIT_LABEL[s.unit]}]` } },
          legend: { ...darkLayout.legend, orientation: "h", y: -0.3 },
          margin: { ...darkLayout.margin, b: 150 },
        }}
        useResizeHandler style={{ width: "100%", height: "100%" }} />
    </Box>
  );
}

// ---- figure (iv): the plan view with a fence ----------------------------------------

/** The closed curve on which the ground concentration of the plume equals `level`:
 *  C(x,y,0) = C(x,0,0) exp(-y^2/(2 sigma_y^2)) solved for y.  Upper half downwind,
 *  lower half back; NaN breaks the line where the curve leaves the drawn window. */
export function isopleth(r: Release, cls: StabilityClass, t: Terrain, level: number, xmax: number, n = 240) {
  const lo = WINDOW_M[0] * 0.5;
  const C = (x: number): number => glcAt(r, cls, t, x);
  const cross = (a: number, b: number): number => {
    const up = C(b) > C(a);
    for (let k = 0; k < 50; k++) { const m = Math.sqrt(a * b); if ((C(m) > level) === up) b = m; else a = m; }
    return Math.sqrt(a * b);
  };
  const xs: number[] = [], half: number[] = [];
  const grid = Array.from({ length: n + 1 }, (_, i) => lo * Math.pow(xmax / lo, i / n));
  grid.forEach((x, i) => {
    if (i > 0 && (C(x) > level) !== (C(grid[i - 1]!) > level)) { xs.push(cross(grid[i - 1]!, x)); half.push(0); }
    const c = C(x);
    if (c > level) { xs.push(x); half.push(sigmaY(x, cls, t) * Math.sqrt(2 * Math.log(c / level))); }
  });
  const back = xs.map((_, i) => xs.length - 1 - i);
  const open = half.length > 0 && half[half.length - 1]! > 0;
  return {
    x: [...xs, ...(open ? [NaN] : []), ...back.map((i) => xs[i]!)],
    y: [...half, ...(open ? [NaN] : []), ...back.map((i) => -half[i]!)],
    top: half.reduce((m, h, i) => (h > (half[m] ?? -1) ? i : m), 0),
  };
}

/** The 1-2-5 levels below `max`, the `count` highest, largest first. */
export function isoplethLevels(max: number, count = 6): number[] {
  if (!(max > 0)) return [];
  const e = Math.floor(Math.log10(max));
  return [e, e - 1, e - 2, e - 3].flatMap((k) => [5, 2, 1].map((m) => m * Math.pow(10, k)))
    .filter((v) => v < 0.95 * max).slice(0, count);
}

export function planViewTraces(s: Setup, d: Derived): { traces: object[]; xmax: number } {
  const k = s.k;
  const fac = unitFactor(s.unit);
  const xmax = Math.min(10000, Math.max(1.6 * d.activeMax.x, 2 * k.fence, 600));
  //  Equal scales on the two axes widen the drawn x beyond xmax: the curves go on to the edge of the picture.
  const xdraw = Math.min(10000, 2.6 * xmax);
  const curves = isoplethLevels(d.activeMax.C * fac)
    .map((level) => {
      const near = isopleth(d.r, d.active, k.terrain, level / fac, xmax);
      return { level, c: isopleth(d.r, d.active, k.terrain, level / fac, xdraw),
        lx: near.x[near.top] ?? NaN, ly: near.y[near.top] ?? NaN };
    })
    .filter((q) => q.c.x.length > 0);
  const lim = isopleth(d.r, d.active, k.terrain, d.limitG, xdraw);
  const th = Array.from({ length: 73 }, (_, i) => (2 * Math.PI * i) / 72);
  const inside = d.activeMax.x < k.fence;
  const col = CLASS_COLORS[d.active];
  const traces: object[] = [
    { type: "scatter", mode: "lines", name: `lines of equal concentration [${UNIT_LABEL[s.unit]}]`,
      x: curves.flatMap((q) => [...q.c.x, NaN]), y: curves.flatMap((q) => [...q.c.y, NaN]),
      line: { color: col, width: 1.5 }, hoverinfo: "skip" },
    { type: "scatter", mode: "text", name: "concentration of each line", showlegend: false,
      x: curves.map((q) => q.lx), y: curves.map((q) => q.ly),
      text: curves.map((q) => String(Number(q.level.toPrecision(1)))), textposition: "top left",
      textfont: { size: 11, color: col }, hoverinfo: "skip" },
    { type: "scatter", mode: "lines",
      name: lim.x.length > 0 ? "the limit" : "the limit (reached nowhere on the ground)",
      x: lim.x.length > 0 ? lim.x : [NaN], y: lim.x.length > 0 ? lim.y : [NaN],
      line: { color: "#e03131", width: 3 }, hoverinfo: "skip" },
    { type: "scatter", mode: "lines", name: `fence, radius ${f(k.fence, 0)} m`,
      x: th.map((t) => k.fence * Math.cos(t)), y: th.map((t) => k.fence * Math.sin(t)),
      line: { color: "#868e96", width: 3, dash: "dash" } },
    { type: "scatter", mode: "markers", name: "stack", x: [0], y: [0],
      marker: { symbol: "x", size: 11, color: "#868e96" } },
    { type: "scatter", mode: "markers",
      name: `ground maximum, ${inside ? "inside" : "outside"} the fence`,
      x: [d.activeMax.x], y: [0],
      marker: { symbol: "diamond", size: 13, color: inside ? "#74c0fc" : "#ff6b6b", line: { color: "#fff", width: 1 } } },
  ];
  return { traces, xmax };
}

function PlanView({ s, d }: { s: Setup; d: Derived }): JSX.Element {
  const { traces, xmax } = useMemo(() => planViewTraces(s, d), [s, d]);
  return (
    <Box data-figure="iv" mt="sm" style={{ width: "100%", height: 460 }}>
      <Plot data={traces}
        layout={{
          ...darkLayout,
          title: { text: `Plan view, class ${d.active}, wind to the right: the red line is the limit`,
            font: { ...darkLayout.font, size: 14 } },
          xaxis: { ...darkLayout.xaxis, range: [-0.2 * xmax, xmax], title: { text: "x downwind  [m]" } },
          yaxis: { ...darkLayout.yaxis, range: [-0.52 * xmax, 0.52 * xmax], scaleanchor: "x",
            title: { text: "y across the wind  [m]" } },
          legend: { ...darkLayout.legend, orientation: "h", y: -0.25 },
          margin: { ...darkLayout.margin, b: 120 },
        }}
        useResizeHandler style={{ width: "100%", height: "100%" }} />
    </Box>
  );
}

// ---- readouts ------------------------------------------------------------------------

export function ClassTable({ s, d }: { s: Setup; d: Derived }): JSX.Element {
  const fac = unitFactor(s.unit);
  return (
    <PanTable>
      <Table.Thead>
        <Table.Tr>
          <Table.Th>class</Table.Th><Table.Th>admitted</Table.Th>
          <Table.Th>sigma-y, sigma-z at 1 km [m]</Table.Th><Table.Th>rise Δh [m]</Table.Th>
          <Table.Th>effective height H [m]</Table.Th><Table.Th>maximum at x [m]</Table.Th>
          <Table.Th>maximum [{UNIT_LABEL[s.unit]}]</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {CLASSES.map((c) => {
          const m = groundMax(d.r, c, s.k.terrain);
          const allowed = d.allowed.includes(c);
          return (
            <Table.Tr key={c} data-class-row={c}
              style={c === d.worst.cls ? { background: "var(--mantine-color-yellow-light)" } : undefined}>
              <Table.Td><ClassChip c={c} size="xs" />{c === d.worst.cls ? <Badge ml={6} size="xs" color="orange">worst admitted</Badge> : null}</Table.Td>
              <Table.Td>{allowed ? "yes" : "no"}</Table.Td>
              <Table.Td>{f(sigmaY(1000, c, s.k.terrain), 0)}, {f(sigmaZ(1000, c, s.k.terrain), 0)}</Table.Td>
              <Table.Td>{f(finalRise(d.F, d.r.u, c, d.r.Ta), 1)}</Table.Td>
              <Table.Td>{f(effectiveHeight(d.r, c), 1)}</Table.Td>
              <Table.Td>{f(m.x, 0)}{m.atEdge ? " (edge)" : ""}</Table.Td>
              <Table.Td>{f(m.C * fac, 3)}</Table.Td>
            </Table.Tr>
          );
        })}
      </Table.Tbody>
    </PanTable>
  );
}

export interface Design {
  least: number | null;
  gep: number;
  recommended: number | null;
}

export function design(s: Setup, d: Derived): Design {
  const least = leastStackHeight(d.r, d.allowed, s.k.terrain, d.limitG);
  const gep = gepHeight(s.k.hb, s.k.wb);
  return { least, gep, recommended: least === null ? null : Math.max(least, gep) };
}

// ---- the chapter ---------------------------------------------------------------------------

function molarMassOf(species: string): number | null {
  const body = rawRecordFor(species);
  const m = body ? /^\s*MW\s+([0-9.eE+-]+)\s*;/m.exec(body) : null;
  return m ? Number(m[1]) : null;
}

/** Which of Briggs' three laws a class takes, with its flux. */
function riseLaw(F: number, cls: StabilityClass): string {
  if (!(F > 0)) return "no buoyancy: Δh = 0";
  if (STABLE_DTHETA_DZ[cls] !== undefined) return "stable: 2.6 (F/(u s))^(1/3)";
  return F < F_SPLIT ? "21.425 F^(3/4) / u" : "38.71 F^(3/5) / u";
}

export function StackDispersionTool(): JSX.Element {
  const [s, set] = useState<Setup>({
    k: STACK_DEFAULT, override: "table", pick: null, unit: "ug",
  });
  const [trains, setTrains] = useState(100);
  const [TsStack, setTsStack] = useState(450);
  const [dStack, setDStack] = useState(1.5);

  const k = s.k;
  const fac = unitFactor(s.unit);
  const setK = (p: Partial<StackKnobs>) => set({ ...s, k: { ...k, ...p } });
  const r = useMemo(() => releaseOf(k), [k]);
  const d = useMemo(() => derive(s, r), [s, r]);
  const dz = useMemo(() => design(s, d), [s, d]);
  const limitShown = k.limit * fac / G_PER_M3_TO_UG;

  // ---- the engine run: the flue gas of a Gibbs reactor, read at once ----
  const run = useMethodRun(STACK_WITNESS, [], "plain", "choupoSolve");
  const stream = run.result?.streams.find((x) => x.name === STACK_STREAM)
    ?? (run.result?.streamAliases?.[STACK_STREAM]
      ? run.result.streams.find((x) => x.name === run.result!.streamAliases![STACK_STREAM])
      : undefined);
  const M = molarMassOf(STACK_SPECIES);
  const em = stream && M !== null
    ? emissionFromStream(stream, STACK_SPECIES, M, trains, TsStack) : null;
  const vsE = em ? exitVelocity(em.Vdot, dStack) : null;
  const rE: Release | null = em && vsE !== null
    ? { Q: em.Q, u: k.u, hs: k.hs, d: dStack, vs: vsE, Ts: TsStack, Ta: k.Ta } : null;
  const dE = useMemo(() => (rE ? derive(s, rE) : null), [s, rE?.Q, rE?.vs, rE?.d, rE?.Ts, rE?.Ta, rE?.hs, rE?.u]); // eslint-disable-line react-hooks/exhaustive-deps
  const live: EngineRun = { mode: "live", case: STACK_WITNESS, busy: run.busy, runKey: `${trains}-${TsStack}-${dStack}` };

  // ---- the figure and its controls (section 1) ----
  const figure = (
    <Box>
      <Box style={KNOB_GRID}>
        <KnobSlider knob={KNOB_HS} value={k.hs} onChange={(v) => setK({ hs: v })} />
        <KnobSlider knob={KNOB_U} value={k.u} onChange={(v) => setK({ u: v })} />
        <KnobSlider knob={KNOB_VS} value={k.vs} onChange={(v) => setK({ vs: v })} />
        <KnobSlider knob={KNOB_D} value={k.d} onChange={(v) => setK({ d: v })} />
        <KnobSlider knob={KNOB_TS} value={k.Ts} onChange={(v) => setK({ Ts: v })} />
        <KnobSlider knob={KNOB_TA} value={k.Ta} onChange={(v) => setK({ Ta: v })} />
        <KnobSlider knob={KNOB_Q} value={k.Q} onChange={(v) => setK({ Q: v })} />
      </Box>
      <Box my={4}>
        <OriginMark of={["page", "reference", "assumption"]}
          note="the dispersion, the classes, the rise and the search are this chapter's arithmetic (stackDispersionMath.ts); the emission rate and the stack are declared" />
      </Box>
      <SideView s={s} d={d} />
      <PanelNote>
        Buoyancy flux F = {f(d.F, 1)} m4/s3; rise of class {d.active} = {f(finalRise(d.F, k.u, d.active, k.Ta), 1)} m,
        so H = {f(effectiveHeight(r, d.active), 1)} m.  The rise is drawn as a short climb; the arithmetic
        takes it all at the stack.  Dashed below ground: the image source that makes the ground return the plume.
      </PanelNote>
    </Box>
  );

  // ---- Example 1: the ground value at 1 km, by hand against the plume equation ----
  const x1 = 1000;
  const sy1 = sigmaY(x1, d.active, k.terrain), sz1 = sigmaZ(x1, d.active, k.terrain);
  const H1 = effectiveHeight(r, d.active);
  const ground1 = plumeConcentration(k.Q, k.u, sy1, sz1, H1, 0, 0);
  const single1 = (k.Q / (2 * Math.PI * k.u * sy1 * sz1)) * Math.exp(-(H1 * H1) / (2 * sz1 * sz1));
  const example1 = (
    <Example n={1} title="Ground-level concentration on the center line at 1 km" origin={["page", "assumption"]}
      originNote="plume equation of this section evaluated at the declared release; the spreads from the fits of the section on dispersion coefficients">
      <Text size="sm">
        Class {d.active}, {k.terrain === "rural" ? "open country" : "town"}, Q = {f(k.Q, 1)} g/s,
        u = {f(k.u, 1)} m/s, H = {f(H1, 1)} m, x = 1000 m.
      </Text>
      <Rows head={["quantity", "value"]} rows={[
        ["σ_y", `${f(sy1, 1)} m`],
        ["σ_z", `${f(sz1, 1)} m`],
        ["H²/(2σ_z²)", f(H1 * H1 / (2 * sz1 * sz1), 3)],
        ["single bell at the ground, (Q/(2π u σ_y σ_z)) e^(−H²/2σ_z²)", `${f(single1 * fac, 3)} ${UNIT_LABEL[s.unit]}`],
        ["with the image, C(1000, 0, 0)", `${f(ground1 * fac, 3)} ${UNIT_LABEL[s.unit]}`],
        ["ratio", f(ground1 / single1, 4)],
      ]} />
    </Example>
  );

  // ---- Example 2: the class for the declared weather ----
  const band = windBand(k.u);
  const col = k.weather.day ? k.weather.insolation : k.weather.cloud;
  const example2 = (
    <Example n={2} title="Stability class for the declared weather" origin="reference"
      originNote="Turner's Table 3-1 (1967 edition, p. 6), as drawn above; the weather is declared">
      <Text size="sm">
        {k.weather.day ? "Day" : "Night"}, {k.weather.day ? `${col} insolation` : `${col} sky`}, wind {f(k.u, 1)} m/s
        at 10 m: the wind band is {band} m/s and the cell of the key reads{" "}
        <b>{d.fromTable.length === 0 ? "a dash" : d.fromTable.join("-")}</b>.
        {d.fromTable.length === 0
          ? " The key gives no class there; the calculation admits all six."
          : d.fromTable.length === 2 ? " The cell holds two classes; the calculation admits both and keeps the worse." : ""}
        {s.override !== "table" ? ` The class is declared as ${s.override}, which overrides the key.` : ""}
        {" "}Admitted: {d.allowed.join(", ")}.
      </Text>
    </Example>
  );

  // ---- Example 3: spreads at three distances ----
  const sigmaCoeffs = (
    <Box>
      <Box my={4}><OriginMark of="reference"
        note="Briggs' fits as printed in Hanna, Briggs and Hosker (1982), Table 4.5, and ISC3 Vol. II, Tables 1-3 and 1-4; see the sources" /></Box>
      <Rows head={["class", "σ_y: i, a, b", "σ_z: i, a, b"]}
        rows={CLASSES.map((c) => {
          const fy = SIGMA_SETS[k.terrain].y[c], fz = SIGMA_SETS[k.terrain].z[c];
          return [c, `${fy.i}, ${fy.a}, ${fy.b}`, `${fz.i}, ${fz.a}, ${fz.b}`];
        })} />
      <Text size="xs" c="dimmed">
        Set drawn: {k.terrain === "rural" ? "open country" : "town"}.  {SIGMA_SETS[k.terrain].source}.
      </Text>
    </Box>
  );
  const example3 = (
    <Example n={3} title="Spreads of the admitted classes at 100 m, 1 km and 10 km" origin={["page", "assumption"]}
      originNote="the fits of this section evaluated at three distances; the class and the terrain are declared">
      <Rows head={["class", "σ_y, σ_z at 100 m [m]", "at 1 km [m]", "at 10 km [m]"]}
        rows={d.allowed.map((c) => [c, ...[100, 1000, 10000].map((x) =>
          `${f(sigmaY(x, c, k.terrain), 1)}, ${f(sigmaZ(x, c, k.terrain), 1)}`)])} />
    </Example>
  );

  // ---- Example 4: flux and rise by class ----
  const example4 = (
    <Example n={4} title="Buoyancy flux and plume rise by class" origin={["page", "assumption"]}
      originNote="Briggs' laws of this section evaluated at the declared stack gas and wind">
      <Text size="sm">
        F = g v_s d² (T_s − T_a)/(4 T_s) = {f(d.F, 2)} m4/s3 for v_s = {f(k.vs, 1)} m/s, d = {f(k.d, 1)} m,
        T_s = {f(k.Ts, 0)} K, T_a = {f(k.Ta, 0)} K.  Wind {f(k.u, 1)} m/s; stack height {f(k.hs, 0)} m.
      </Text>
      <Rows head={["class", "law", "Δh [m]", "H = h_s + Δh [m]"]}
        rows={CLASSES.map((c) => [c, riseLaw(d.F, c), f(finalRise(d.F, k.u, c, k.Ta), 1), f(effectiveHeight(r, c), 1)])} />
    </Example>
  );

  // ---- Example 5: the search against the hand formula ----
  const m5 = d.activeMax;
  const sy5 = sigmaY(m5.x, d.active, k.terrain), sz5 = sigmaZ(m5.x, d.active, k.terrain);
  const H5 = effectiveHeight(r, d.active);
  const hand5 = (2 * k.Q) / (Math.PI * Math.E * k.u * H5 * H5) * (sz5 / sy5);
  const example5 = (
    <Example n={5} title="Maximum of the ground-level concentration, search and hand formula" origin={["page", "assumption"]}
      originNote="the search over distance and the closed formula of this section, both at the declared release">
      <Rows head={["quantity", "value"]} rows={[
        ["class", d.active],
        ["maximum found by the search, x", `${f(m5.x, 0)} m${m5.atEdge ? " (at the edge of the window of the fits)" : ""}`],
        ["C_max by the search", `${f(m5.C * fac, 3)} ${UNIT_LABEL[s.unit]}`],
        ["σ_z at x, and H/√2", `${f(sz5, 1)} m, ${f(H5 / Math.SQRT2, 1)} m`],
        ["C_max by 2Q σ_z/(π e u H² σ_y) at that x", `${f(hand5 * fac, 3)} ${UNIT_LABEL[s.unit]}`],
        ["search over formula", f(m5.C / hand5, 3)],
      ]} />
      <Text size="xs" c="dimmed">
        The closed formula assumes σ_y/σ_z constant; the fits of the section on dispersion
        coefficients do not hold the ratio, and the search carries the difference.  At the edge of the window the search value is that of the window&apos;s end.
      </Text>
    </Example>
  );

  // ---- Example 6: the design ----
  const atLeast = dz.least !== null
    ? worstClass({ ...r, hs: dz.least }, d.allowed, k.terrain) : null;
  const example6 = (
    <Example n={6} title="Least stack height for the declared limit" origin={["page", "assumption"]}
      originNote="bisection of this section on the worst admitted class; the limit, its source and the building are declared">
      <Text size="sm" data-design="">
        The classes admitted are {d.allowed.join(", ")}.  At h<sub>s</sub> = {f(r.hs, 0)} m the worst class
        is {d.worst.cls}, with a maximum of {f(d.worst.max.C * fac, 3)} {UNIT_LABEL[s.unit]} at {f(d.worst.max.x, 0)} m
        {d.worst.max.atEdge ? " (at the edge of the window: the true maximum lies farther out)" : ""}:{" "}
        <b>{d.worst.max.C <= d.limitG ? "under" : "over"}</b> the declared limit of {f(limitShown, 3)} {UNIT_LABEL[s.unit]}
        {" "}(source: {k.limitSource}; date: {k.limitDate}).
      </Text>
      <Rows head={["quantity", "value"]} rows={[
        ["least stack height that puts the worst maximum at the limit", dz.least === null ? "more than 1000 m" : `${f(dz.least, 1)} m`],
        ["worst maximum at that height", atLeast ? `${f(atLeast.max.C * fac, 3)} ${UNIT_LABEL[s.unit]} (class ${atLeast.cls})` : "—"],
        [`good-engineering-practice height, ${f(k.hb, 0)} m building, ${f(k.wb, 0)} m wide`, `${f(dz.gep, 1)} m`],
        ["recommended, the larger of the two", dz.recommended === null ? "none within 1000 m" : `${f(dz.recommended, 1)} m`],
      ]} />
    </Example>
  );

  // ---- Example 7: the engine run ----
  const example7 = (
    <Example n={7} title="Emission rate and exit velocity from the flue gas of a Gibbs reactor"
      origin={["engine", "page", "assumption"]} run={live}
      originNote={`the ${STACK_STREAM} stream of ${STACK_WITNESS} and the molar mass of ${STACK_SPECIES} from the catalogue are read; the scale-up, the stack-gas temperature and the diameter are declared`}>
      <Text size="sm">
        Methane burned at 1800 K in a Gibbs reactor ({STACK_WITNESS}).  The engine runs the case in the
        browser; the chapter reads the outlet stream {STACK_STREAM}: its flow, temperature, pressure and
        the mole fraction of {STACK_SPECIES}, and recomputes none of them.
      </Text>
      {run.busy && <Text size="sm" c="dimmed">The engine is running.</Text>}
      {run.err && <Text size="sm" c="red">{run.err}</Text>}
      {!run.busy && !run.err && run.result && !stream && (
        <Text size="sm" c="red">The run published no stream named {STACK_STREAM}.</Text>
      )}
      {stream && M === null && <Text size="sm" c="red">The catalogue holds no molar mass for {STACK_SPECIES}.</Text>}
      {stream && em && rE && dE && vsE !== null && (
        <Box data-engine-result="">
          <Rows head={["read from the run", "value"]} rows={[
            [`flow of ${STACK_STREAM}`, `${f(stream.F * 3600, 3)} kmol/h`],
            ["temperature, pressure", `${f(stream.T, 0)} K, ${f(stream.P / 1e5, 3)} bar`],
            [`${STACK_SPECIES} in the gas`, `${f(em.ppm, 0)} ppm (mole)`],
            [`molar mass of ${STACK_SPECIES} (catalogue)`, `${f(M, 3)} g/mol`],
          ]} />
          <Box mt="sm" style={KNOB_GRID}>
            <KnobSlider knob={KNOB_TRAINS} value={trains} onChange={(v) => setTrains(Math.round(v))} showWhy />
            <KnobSlider knob={KNOB_TS_STACK} value={TsStack} onChange={setTsStack} showWhy />
            <KnobSlider knob={KNOB_D_STACK} value={dStack} onChange={setDStack} />
          </Box>
          <Rows head={["converted in this chapter", "value"]} rows={[
            [`emission rate of ${STACK_SPECIES}, Q`, <span key="q" data-emission="">{f(em.Q, 3)} g/s</span>],
            [`flue-gas volume flow at ${f(TsStack, 0)} K`, `${f(em.Vdot, 2)} m3/s`],
            [`exit velocity through ${f(dStack, 1)} m`, `${f(vsE, 2)} m/s`],
            [`buoyancy flux F (T_a = ${f(k.Ta, 0)} K)`, `${f(dE.F, 1)} m4/s3`],
            [`worst admitted class at h_s = ${f(k.hs, 0)} m`, `${dE.worst.cls}: ${f(dE.worst.max.C * fac, 3)} ${UNIT_LABEL[s.unit]} at ${f(dE.worst.max.x, 0)} m`],
            ["least stack height for the declared limit", <span key="l" data-engine-least="">{(() => { const h = leastStackHeight(rE, dE.allowed, k.terrain, dE.limitG); return h === null ? "more than 1000 m" : `${f(h, 1)} m`; })()}</span>],
          ]} />
          <PanelNote>
            The weather, terrain, stack height and limit are those declared in the sections above; the table follows them.
          </PanelNote>
        </Box>
      )}
    </Example>
  );

  // ---- the limit controls and the plan view (section 6) ----
  const limitControls = (
    <Box mt="sm" style={KNOB_GRID}>
      <KnobNumber label={`limit value [${UNIT_LABEL[s.unit]}]`}
        value={Number(limitShown.toPrecision(6))} min={0} step={s.unit === "ug" ? 1 : 0.001}
        onChange={(v) => setK({ limit: (v * G_PER_M3_TO_UG) / fac })} />
      <KnobField label="source of the limit">
        <TextInput size="xs" value={k.limitSource} onChange={(e) => setK({ limitSource: e.currentTarget.value })} />
      </KnobField>
      <KnobField label="date of the limit">
        <TextInput size="xs" value={k.limitDate} onChange={(e) => setK({ limitDate: e.currentTarget.value })} />
      </KnobField>
      <KnobSlider knob={KNOB_FENCE} value={k.fence} onChange={(v) => setK({ fence: v })} />
      <KnobSlider knob={KNOB_HB} value={k.hb} onChange={(v) => setK({ hb: v })} />
      <KnobSlider knob={KNOB_WB} value={k.wb} onChange={(v) => setK({ wb: v })} />
    </Box>
  );
  const maxControls = (
    <Box mt="sm" style={KNOB_GRID}>
      <KnobSlider knob={KNOB_Q} value={k.Q} onChange={(v) => setK({ Q: v })} />
      <KnobSlider knob={KNOB_HS} value={k.hs} onChange={(v) => setK({ hs: v })} />
      <KnobField label="concentration unit">
        <SegmentedControl size="xs" fullWidth value={s.unit}
          data={[{ value: "ug", label: "µg/m3" }, { value: "mg", label: "mg/m3" }]}
          onChange={(v) => set({ ...s, unit: v as Unit })} />
      </KnobField>
    </Box>
  );

  const sources = (
    <Box data-sources="">
      {STACK_SOURCES.map((x) => (
        <Text key={x.id} size="xs" mt={6}>
          <b>{x.read === "read" ? "Read" : x.read === "partly" ? "Partly read" : "Not read"}.</b>{" "}
          {x.cite}.  {x.used}
        </Text>
      ))}
      <Text size="sm" c="dimmed" mt="sm">
        Related chapter:{" "}
        <Anchor component="button" type="button" onClick={() => setActiveMethodTool("pool-fire")}>
          radiation from a pool fire
        </Anchor>.
      </Text>
    </Box>
  );

  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const title = (n: number): string => STACK_STEPS.find((x) => x.n === n)!.title;
  const blocks: LessonBlock[] = [
    //  The figure and its controls stand before the section's text: its top is on the first screen.
    { id: "gaussian-plume", title: title(1),
      pieces: [bench(figure), { kind: "step", n: 1 }, bench(example1)] },
    { id: "stability-classes", title: title(2),
      pieces: [{ kind: "step", n: 2 }, bench(<Picker s={s} set={set} d={d} />), bench(example2)] },
    { id: "dispersion-coefficients", title: title(3),
      pieces: [{ kind: "step", n: 3 }, bench(sigmaCoeffs), bench(example3)] },
    { id: "plume-rise", title: title(4), pieces: [{ kind: "step", n: 4 }, bench(example4)] },
    { id: "ground-level-maximum", title: title(5),
      pieces: [{ kind: "step", n: 5 }, bench(maxControls), bench(<GlcFigure s={s} d={d} />),
        bench(<ClassTable s={s} d={d} />), bench(example5)] },
    { id: "stack-height-for-a-limit", title: title(6),
      pieces: [{ kind: "step", n: 6 }, bench(limitControls), bench(<PlanView s={s} d={d} />), bench(example6)] },
    { id: "engine-flue-gas", title: title(7), pieces: [{ kind: "step", n: 7 }, bench(example7)] },
    { id: "sources-read", title: "Sources, and which were read", pieces: [bench(sources)] },
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Stack height: Gaussian plume dispersion",
    question: STACK_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Declared release: h_s = {f(k.hs, 0)} m, effective height {f(effectiveHeight(r, d.active), 1)} m in class {d.active};
          the worst admitted class is {d.worst.cls}, with a ground maximum of {f(d.worst.max.C * fac, 3)} {UNIT_LABEL[s.unit]} at {f(d.worst.max.x, 0)} m.
        </Text>
        <OriginMark of="page" arithmetic="the Gaussian plume with its image source, Briggs' spreads and plume rise, searched over distance" />
      </Group>
    ),
    steps: STACK_STEPS, quiz: STACK_QUIZ, limits: STACK_LIMITS,
    blocks,
  };
  const alerts = (
    <Alert color="gray" variant="light" title="Engine coverage" data-halves="">
      <Text size="sm">
        The engine carries no dispersion model and no stack as a sized item.  The dispersion of this chapter is
        computed in the browser from the formulas written in it; the engine supplies the flue gas stream of
        Example 7.
      </Text>
    </Alert>
  );
  return <LessonDocument tool="stack-dispersion" doc={doc} alerts={alerts} />;
}
