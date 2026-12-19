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


/*---------------------------------------------------------------------------*\
  OrdersOfMagnitudeTool -- the chapter "Orders of magnitude: the numbers an
  engineer carries" (tool id `orders-of-magnitude`; BACKLOG C665 slice K1:
  steps 1-6, charts C1 and C2), in the handbook form (lessonDocument.tsx).

  The page runs nothing.  Every value is a golden row of a case, read through
  ordersOfMagnitudeFacts.ts; the head number is the engine value rounded to
  two significant figures; the quotients are the page's arithmetic and are
  marked.  Step 3 and step 4 draw their charts on logarithmic axes (H-7).
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Group, Table, Text, TextInput, Title } from "@mantine/core";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import { Plot, PLOT_COLORS, darkLayout } from "../plotting/plotly.js";
import { ORDERS_LIMITS, ORDERS_OPENING, ORDERS_STEPS, RATIO_TEXT } from "./ordersOfMagnitudeLesson.js";
import {
  CASE_A, CASE_B, CASE_C, CASE_PIPE, CASE_PATH, KWH_IN_MJ, NU_DIAGONALS_M2S, PAGE_INPUTS, PIPE_DZ_M,
  cloudDistance, decadeGap, diffusionTime, dGas, dLiquid, fluidPoints, groups, headNumber, hydrogenViscosity,
  kettle, molarVolumes, pipeDensity, pressurePerMetre, pressureUnderHead, ratioRows, ratiosAtHighPressure,
  rulerMarks, spans,
} from "./ordersOfMagnitudeFacts.js";

export const ORDERS_THEORY_LABEL = "sec:orders-of-magnitude";

const sig = (v: number | null | undefined, n = 4): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "\u2014";
const exp2 = (v: number): string => (v === 0 ? "0" : Number(v.toPrecision(2)).toExponential().replace("e+", "e"));
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const GOLDENS = (c: string): { mode: "recorded"; case: string; commit: string } => ({ mode: "recorded", case: CASE_PATH[c] ?? c, commit: "golden master" });

const engineMark = (c: string): JSX.Element => (
  <OriginMark of="engine" run={GOLDENS(c)} note={`golden rows of ${CASE_PATH[c] ?? c}`} />
);
const pageMark = (what: string): JSX.Element => (
  <OriginMark of="page" arithmetic={what} note="a quotient, product or difference of engine rows" />
);

/** H-6: the estimate is typed first; the engine's value is shown only after it. */
function Predict({ id, question, unit, engine, headUnitScale = 1 }: {
  id: string; question: string; unit: string; engine: number; headUnitScale?: number;
}): JSX.Element {
  const [text, setText] = useState("");
  const est = Number(text.replace(",", "."));
  const valid = text.trim() !== "" && Number.isFinite(est) && est > 0;
  const value = engine * headUnitScale;
  return (
    <Box mt="xs" p="xs" style={CARD} data-predict={id}>
      <Text size="sm">{question}</Text>
      <Group gap="xs" mt={4} align="end">
        <TextInput size="xs" label={`estimate, ${unit}`} value={text} onChange={(e) => setText(e.currentTarget.value)}
          inputMode="decimal" data-predict-input={id} style={{ maxWidth: 160 }} />
      </Group>
      {valid ? (
        <Box data-predict-reveal={id} mt={4}>
          <Text size="sm">Engine: {sig(value)} {unit}; head number {sig(headNumber(value), 2)} {unit}.
            Ratio of the estimate to the engine: {sig(est / value, 3)}; distance: {sig(decadeGap(est, value), 2)} powers of ten.</Text>
          {pageMark("the ratio and the base-ten logarithm of the estimate over the engine value")}
        </Box>
      ) : <Text size="xs" c="dimmed">The engine's value appears after an estimate is typed.</Text>}
    </Box>
  );
}

function Frame({ id, title, children }: { id: string; title: string; children: React.ReactNode }): JSX.Element {
  return <Box p="xs" style={CARD} data-card={id}><Title order={5}>{title}</Title>{children}</Box>;
}

// ---- step 2 ---------------------------------------------------------------------------------
function Step2(): JSX.Element {
  const rows = ratioRows();
  const hp = ratiosAtHighPressure();
  const rho = rows[0]!;
  return (
    <Frame id="step2" title="Water and nitrogen at 293.15 K and 101325 Pa">
      {engineMark(CASE_A)}{pageMark("the quotient of the two engine rows, read as water over gas (the gas over water for the kinematic viscosity and the diffusivity)")}
      <Predict id="density-ratio" question="How many times denser than the gas is the liquid?" unit="-" engine={rho.ratio} />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="ratios">
          <Table.Thead><Table.Tr>
            <Table.Th>quantity</Table.Th><Table.Th>water</Table.Th><Table.Th>nitrogen</Table.Th><Table.Th>unit</Table.Th>
            <Table.Th>ratio</Table.Th><Table.Th>head number</Table.Th><Table.Th>reason</Table.Th><Table.Th>where it fails</Table.Th><Table.Th>rows</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {rows.map((r) => (
              <Table.Tr key={r.id} data-ratio={r.id}>
                <Table.Td>{r.what}</Table.Td><Table.Td>{sig(r.water)}</Table.Td><Table.Td>{sig(r.gas)}</Table.Td><Table.Td>{r.unit}</Table.Td>
                <Table.Td data-ratio-value={r.id}>{sig(r.ratio)}{r.inverse ? " (gas over water)" : ""}</Table.Td>
                <Table.Td data-head={r.id}>{sig(r.head, 2)}</Table.Td>
                <Table.Td>{RATIO_TEXT[r.id]!.reason}</Table.Td><Table.Td>{RATIO_TEXT[r.id]!.fails}</Table.Td><Table.Td>{r.of}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Box mt="xs" data-card="pressure">
        <Text size="sm" fw={600}>The same two ratios with the gas at a higher pressure</Text>
        <OriginMark of={["page", "assumption"]} assumed={<>the gas pressure {sig(PAGE_INPUTS.gasPressure_Pa)} Pa; the gas ideal (the case's compressibility row is {sig(hp.z)}); the gas viscosity of the first table</>}
          arithmetic="the gas density is the case's density times the pressure ratio; the ratios are formed again" note="a declared pressure" />
        <Text size="sm" data-pressure-density={sig(hp.density)}>Density ratio, water over gas: {sig(hp.density)} (head number {sig(headNumber(hp.density), 2)}).</Text>
        <Text size="sm" data-pressure-kinematic={sig(hp.kinematic)}>Kinematic viscosity, gas over water: {sig(hp.kinematic)} (head number {sig(headNumber(hp.kinematic), 2)}).</Text>
      </Box>
    </Frame>
  );
}

// ---- step 3 ---------------------------------------------------------------------------------
function Step3(): JSX.Element {
  const marks = rulerMarks();
  const g = groups();
  const [len, setLen] = useState<number>(PAGE_INPUTS.lengths_m[1]!);
  const tl = diffusionTime(len, dLiquid()), tg = diffusionTime(len, dGas());
  return (
    <Frame id="step3" title="Three transports on one logarithmic axis, in m2/s">
      {engineMark(CASE_A)}{pageMark("viscosity over density; conductivity over density and heat capacity; the groups as quotients; the time as L squared over D")}
      <Box style={{ minWidth: 0, height: 220 }} data-chart="C1">
        <Plot
          data={marks.map((m) => ({
            x: [m.value], y: [0], type: "scatter", mode: "markers+text", name: m.label,
            text: [m.label], textposition: m.id.includes("nu") ? "top center" : "bottom center",
            marker: { color: m.id.startsWith("D") ? PLOT_COLORS.accent2 : PLOT_COLORS.accent, size: 12 },
            hovertemplate: `${m.label}: %{x:.3g} m2/s<extra></extra>`,
          }))}
          layout={{
            ...darkLayout, showlegend: false, margin: { l: 30, r: 20, t: 20, b: 50 },
            xaxis: { ...darkLayout.xaxis, type: "log", range: [-10, -4], title: { text: "m2/s (one decade per tick)" } },
            yaxis: { ...darkLayout.yaxis, visible: false, range: [-1, 1] },
          }}
          useResizeHandler style={{ width: "100%", height: "100%" }}
        />
      </Box>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="ruler">
          <Table.Thead><Table.Tr><Table.Th>mark</Table.Th><Table.Th>value, m2/s</Table.Th><Table.Th>head number</Table.Th><Table.Th>rows</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{marks.map((m) => (
            <Table.Tr key={m.id} data-mark={m.id}><Table.Td>{m.label}</Table.Td><Table.Td>{sig(m.value)}</Table.Td><Table.Td>{exp2(m.value)}</Table.Td><Table.Td>{m.of}</Table.Td></Table.Tr>
          ))}</Table.Tbody>
        </Table>
        <Table withTableBorder withColumnBorders fz="xs" mt="xs" data-table="groups">
          <Table.Thead><Table.Tr><Table.Th>group (the page's quotient)</Table.Th><Table.Th>water</Table.Th><Table.Th>gas</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr><Table.Td>Prandtl: viscosity over thermal diffusivity</Table.Td><Table.Td>{sig(g.prWater, 3)}</Table.Td><Table.Td>{sig(g.prGas, 3)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>Schmidt: viscosity over diffusivity</Table.Td><Table.Td>{sig(g.scWater, 3)}</Table.Td><Table.Td>{sig(g.scGas, 3)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>Lewis: thermal diffusivity over diffusivity</Table.Td><Table.Td>{sig(g.lewisWater, 3)}</Table.Td><Table.Td>{sig(g.lewisGas, 3)}</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      <Group gap={6} mt="xs" data-lengths="">
        {PAGE_INPUTS.lengths_m.map((L) => (
          <button key={L} type="button" data-length={L} aria-pressed={L === len} onClick={() => setLen(L)}
            style={{ cursor: "pointer", fontWeight: L === len ? 700 : 400 }}>L = {sig(L, 1)} m</button>
        ))}
      </Group>
      <Predict id="diffusion-time" question="How long does a solute need to cross that length in the liquid?" unit="s" engine={tl} />
      <Text size="sm" data-times="">Diffusion time, t = L squared over D: liquid {sig(tl, 3)} s, gas {sig(tg, 3)} s (head numbers {sig(headNumber(tl), 2)} and {sig(headNumber(tg), 2)} s).</Text>
    </Frame>
  );
}

// ---- step 4 ---------------------------------------------------------------------------------
function Step4(): JSX.Element {
  const pts = fluidPoints();
  const sp = spans();
  const cd = cloudDistance();
  const xs = [0.5, 2000];
  const trace = (phase: "liquid" | "gas", color: string) => {
    const p = pts.filter((q) => q.phase === phase);
    return { x: p.map((q) => q.rho), y: p.map((q) => q.mu), text: p.map((q) => q.label), type: "scatter", mode: "markers+text",
      name: phase, textposition: "top center", marker: { color, size: 9 }, hovertemplate: "%{text}: rho %{x:.4g} kg/m3, mu %{y:.3g} Pa s<extra></extra>" };
  };
  return (
    <Frame id="step4" title="Twelve fluids at 293.15 K and 101325 Pa">
      {engineMark(CASE_B)}{pageMark("the spans are quotients of the largest and smallest engine rows; the diagonals are viscosity equal to the kinematic viscosity times the density")}
      <Box style={{ minWidth: 0, height: 380 }} data-chart="C2">
        <Plot
          data={[
            ...NU_DIAGONALS_M2S.map((nu) => ({ x: xs, y: xs.map((x) => nu * x), type: "scatter", mode: "lines",
              name: `nu = ${exp2(nu)} m2/s`, line: { color: PLOT_COLORS.grid, dash: "dot", width: 1 }, hoverinfo: "name" })),
            trace("liquid", PLOT_COLORS.accent), trace("gas", PLOT_COLORS.accent2),
          ]}
          layout={{
            ...darkLayout, margin: { l: 60, r: 20, t: 20, b: 50 },
            xaxis: { ...darkLayout.xaxis, type: "log", range: [Math.log10(0.5), Math.log10(2000)], title: { text: "density, kg/m3 (log axis)" } },
            yaxis: { ...darkLayout.yaxis, type: "log", range: [-5.5, -0.5], title: { text: "viscosity, Pa s (log axis)" } },
            legend: { ...darkLayout.legend, x: 0.02, y: 0.98, xanchor: "left" },
          }}
          useResizeHandler style={{ width: "100%", height: "100%" }}
        />
      </Box>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="spans">
          <Table.Thead><Table.Tr><Table.Th>span</Table.Th><Table.Th>from</Table.Th><Table.Th>to</Table.Th><Table.Th>factor</Table.Th><Table.Th>powers of ten</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{sp.map((r) => (
            <Table.Tr key={r.id} data-span={r.id}><Table.Td>{r.what}</Table.Td><Table.Td>{r.low}</Table.Td><Table.Td>{r.high}</Table.Td>
              <Table.Td>{sig(r.factor, 3)}</Table.Td><Table.Td>{sig(r.decades, 2)}</Table.Td></Table.Tr>
          ))}</Table.Tbody>
        </Table>
        <Table withTableBorder withColumnBorders fz="xs" mt="xs" data-table="fluids">
          <Table.Thead><Table.Tr><Table.Th>fluid</Table.Th><Table.Th>density, kg/m3</Table.Th><Table.Th>viscosity, Pa s</Table.Th><Table.Th>head numbers</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{pts.map((q) => (
            <Table.Tr key={q.id} data-fluid={q.id}><Table.Td>{q.label}</Table.Td><Table.Td>{sig(q.rho)}</Table.Td><Table.Td>{sig(q.mu)}</Table.Td>
              <Table.Td>{sig(headNumber(q.rho), 2)} and {exp2(q.mu)}</Table.Td></Table.Tr>
          ))}</Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" mt="xs" data-clouds="">The centres of the two clouds (geometric means) are {sig(cd.rho, 2)} powers of ten apart in density and {sig(cd.mu, 2)} in viscosity.
        Hydrogen, not drawn (no density row): viscosity {sig(hydrogenViscosity())} Pa s.</Text>
    </Frame>
  );
}

// ---- step 5 ---------------------------------------------------------------------------------
function Step5(): JSX.Element {
  const v = molarVolumes();
  return (
    <Frame id="step5" title="Molar volume, the pressure under a head of water, the kilowatt-hour">
      {engineMark(CASE_A)}{engineMark(CASE_PIPE)}{pageMark("litres per mole; the elevation row over the rise, times the head")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="volumes">
          <Table.Thead><Table.Tr><Table.Th>state</Table.Th><Table.Th>molar volume, L/mol</Table.Th><Table.Th>head number</Table.Th><Table.Th>row</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr data-volume="273"><Table.Td>273.15 K, 101325 Pa</Table.Td><Table.Td>{sig(v.at273 * 1000)}</Table.Td><Table.Td>{sig(headNumber(v.at273 * 1000), 2)}</Table.Td><Table.Td>v273 v_molar</Table.Td></Table.Tr>
            <Table.Tr data-volume="293"><Table.Td>293.15 K, 101325 Pa</Table.Td><Table.Td>{sig(v.at293 * 1000)}</Table.Td><Table.Td>{sig(headNumber(v.at293 * 1000), 2)}</Table.Td><Table.Td>n2gas20 v_molar</Table.Td></Table.Tr>
            <Table.Tr data-volume="298"><Table.Td>298.15 K, 101325 Pa</Table.Td><Table.Td>{sig(v.at298 * 1000)}</Table.Td><Table.Td>{sig(headNumber(v.at298 * 1000), 2)}</Table.Td><Table.Td>v298 v_molar</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      <Predict id="head-of-water" question={`What pressure does a column of water ${PAGE_INPUTS.headOfWater_m} m high exert at its foot?`} unit="kPa" engine={pressureUnderHead()} headUnitScale={0.001} />
      <Text size="sm" data-head="" mt="xs">
        The line's elevation row over its rise of {sig(PIPE_DZ_M)} m is {sig(pressurePerMetre() / 1000)} kPa per metre, at the water density of that line ({sig(pipeDensity())} kg/m3, 300 K);
        {" "}{sig(PAGE_INPUTS.headOfWater_m)} m of it is {sig(pressureUnderHead() / 1000)} kPa (head number {sig(headNumber(pressureUnderHead() / 1000), 2)} kPa).
      </Text>
      <OriginMark of="assumption" assumed={<>1 kWh = {KWH_IN_MJ} MJ: the definition of the unit, exact; no run is behind it</>} note="a definition" />
    </Frame>
  );
}

// ---- step 6 ---------------------------------------------------------------------------------
function Step6(): JSX.Element {
  const q = kettle();
  return (
    <Frame id="step6" title="One litre of water: to the boiling point, then evaporated (reference equation)">
      {engineMark(CASE_C)}{pageMark("differences of enthalpies of one case; the mass is the density times the declared volume; the time is energy over the declared power")}
      <Predict id="kettle-ratio" question="How many times larger is the heat that evaporates water than the heat that brings it to the boil?" unit="-" engine={q.ratio} />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="kettle">
          <Table.Thead><Table.Tr><Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>unit</Table.Th><Table.Th>head number</Table.Th><Table.Th>number of</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {[
              ["boiling temperature the package finds", q.boilTemperature, "K", "engine"],
              ["sensible heat to the boiling point", q.heating / 1000, "kJ/kg", "page: saturated liquid at the boil minus the liquid at ambient"],
              ["latent heat at the boiling point", q.boiling / 1000, "kJ/kg", "engine"],
              ["latent over sensible", q.ratio, "-", "page"],
              [`time to boil ${sig(q.mass, 3)} kg on ${sig(PAGE_INPUTS.kettlePower_W)} W`, q.heatingMin, "min", "page"],
              ["time to evaporate it", q.boilingMin, "min", "page"],
              ["sensible heat to 40 C (saturated liquid at 40 C minus at 20 C)", q.heating40 / 1000, "kJ/kg", "page"],
              ["latent heat at 40 C", q.latent40 / 1000, "kJ/kg", "engine"],
              ["saturation pressure at 40 C", q.psat40 / 1000, "kPa", "engine"],
              ["saturation pressure at the boiling point", q.psatBoil / 1000, "kPa", "engine"],
              [`shower duty at ${sig(PAGE_INPUTS.showerFlow_kgPerS)} kg/s, 20 C to 40 C`, q.shower_kW, "kW", "page"],
              ["vapour density at the boiling point", q.rhoVapourBoil, "kg/m3", "engine"],
              ["liquid density at the boiling point", q.rhoLiquidBoil, "kg/m3", "engine"],
            ].map(([what, val, unit, by], i) => (
              <Table.Tr key={i} data-number-of={String(by).startsWith("page") ? "page" : "engine"}>
                <Table.Td>{what as string}</Table.Td><Table.Td>{sig(val as number)}</Table.Td><Table.Td>{unit as string}</Table.Td>
                <Table.Td>{sig(headNumber(val as number), 2)}</Table.Td><Table.Td>{by as string}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
    </Frame>
  );
}

const CARDS: Record<number, JSX.Element | undefined> = { 2: <Step2 />, 3: <Step3 />, 4: <Step4 />, 5: <Step5 />, 6: <Step6 /> };

/** The sections of the chapter, as data; exported so a test reads the table of contents. */
export function ordersBlocks(): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  return ORDERS_STEPS.map((s) => ({
    id: `step${s.n}`, title: s.title,
    pieces: [{ kind: "step", n: s.n } as Piece, ...(CARDS[s.n] ? [bench(CARDS[s.n])] : [])],
  }));
}

export function OrdersOfMagnitudeTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: "Orders of magnitude: the numbers an engineer carries",
    question: ORDERS_OPENING,
    steps: ORDERS_STEPS,
    quiz: [],
    limits: ORDERS_LIMITS,
    blocks: ordersBlocks(),
  };
  return <LessonDocument tool="orders-of-magnitude" doc={doc} />;
}

export default OrdersOfMagnitudeTool;
