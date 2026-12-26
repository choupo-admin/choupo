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
  steps 1-12, charts C1 to C5, the recall, quiz and problems), in the handbook form (lessonDocument.tsx).

  The page runs nothing.  Every value is a golden row of a case, read through
  ordersOfMagnitudeFacts.ts; the head number is the engine value rounded to
  two significant figures; the quotients are the page's arithmetic and are
  marked.  Step 3 and step 4 draw their charts on logarithmic axes (H-7).
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Button, Group, Table, Text, TextInput, Title } from "@mantine/core";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import { Plot, PLOT_COLORS, darkLayout } from "../plotting/plotly.js";
import { ORDERS_LIMITS, ORDERS_OPENING, ORDERS_STEPS, RATIO_TEXT } from "./ordersOfMagnitudeLesson.js";
import { ORDERS_QUIZ } from "./ordersOfMagnitudeQuiz.js";
import {
  CASE_A, CASE_B, CASE_C, CASE_PIPE, CASE_PATH, KWH_IN_MJ, NU_DIAGONALS_M2S, PAGE_INPUTS, PIPE_DZ_M,
  CASE_RATE, CASE_HX, CASE_COND, CASE_GAS_COOLER, CASE_GAS_LINE, COST_RULE,
  arrheniusRows, closureGap, filmRatio, filmRows, geometricMidpoint, latentFall, lines, overallRows, problemSolutions,
  recallItems, scanCurves, moodyCurves, costCurve, sixTenthsLine, localExponents, troutonRows, troutonSpread,
  cloudDistance, decadeGap, diffusionTime, dGas, dLiquid, fluidPoints, groups, headNumber, air,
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
  <OriginMark of="engine" run={GOLDENS(c)} note={`stored results of ${CASE_PATH[c] ?? c}`} />
);
const pageMark = (what: string): JSX.Element => (
  <OriginMark of="page" arithmetic={what} note="a quotient, product or difference of engine rows" />
);

/** H-6: the estimate is typed first; the engine's value is shown only after it. */
function Predict({ id, question, unit, engine, headUnitScale = 1, children }: {
  id: string; question: string; unit: string; engine: number; headUnitScale?: number;
  /** What states the answer: folded until an estimate is typed (the reader may still open it). */
  children?: React.ReactNode;
}): JSX.Element {
  const [text, setText] = useState("");
  const est = Number(text.replace(",", "."));
  const valid = text.trim() !== "" && Number.isFinite(est) && est > 0;
  const value = engine * headUnitScale;
  return (
    <>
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
    {children && (
      <details data-predict-fold={id} open={valid || undefined} style={{ marginTop: 6 }}>
        <summary style={{ cursor: "pointer", fontSize: 13 }}>The numbers of this step{valid ? "" : " (they open with an estimate)"}</summary>
        {children}
      </details>
    )}
    </>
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
      <Predict id="density-ratio" question="How many times denser than the gas is the liquid?" unit="-" engine={rho.ratio}>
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
      <Text size="sm" mt="xs" data-air="">Air itself has a mean molar mass of {sig(air().molarMass)} kg/kmol and, as an ideal gas at this state, a density of {sig(air().rho)} kg/m3:
        {" "}{sig(air().overNitrogen, 2)} % above nitrogen.</Text>
      <Box mt="xs" data-card="pressure">
        <Text size="sm" fw={600}>The same two ratios with the gas at a higher pressure</Text>
        <OriginMark of={["page", "assumption"]} assumed={<>the gas pressure {sig(PAGE_INPUTS.gasPressure_Pa)} Pa; the gas ideal (the case's compressibility row is {sig(hp.z)}); the gas viscosity of the first table</>}
          arithmetic="the gas density is the case's density times the pressure ratio; the ratios are formed again" note="a declared pressure" />
        <Text size="sm" data-pressure-density={sig(hp.density)}>Density ratio, water over gas: {sig(hp.density)} (head number {sig(headNumber(hp.density), 2)}).</Text>
        <Text size="sm" data-pressure-kinematic={sig(hp.kinematic)}>Kinematic viscosity, gas over water: {sig(hp.kinematic)} (head number {sig(headNumber(hp.kinematic), 2)}).</Text>
      </Box>
      </Predict>
    </Frame>
  );
}

/** Heights of the ruler's labels, in the order of the marks: the three marks of the gas stand within a factor of two of one another. */
const RULER_LABEL_Y: readonly number[] = [-0.3, -0.3, 0.3, 0.65, -0.62, -0.2];
/** Where the name of a fluid stands beside its point, for those that would cover a neighbour. */
const FLUID_LABEL: Readonly<Record<string, string>> = {
  water: "middle right", cyclohexane: "middle left", methanol: "middle left", benzene: "bottom right", acetone: "bottom center",
  chloroform: "middle right", methane: "bottom center", nitrogen: "top center", "carbon dioxide": "middle right", hydrogen: "bottom center",
};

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
          data={marks.map((m, i) => ({
            x: [m.value, m.value], y: [0, RULER_LABEL_Y[i] ?? 0.35], type: "scatter", mode: "lines+markers+text", name: m.label,
            text: ["", m.label], textposition: (RULER_LABEL_Y[i] ?? 0.35) > 0 ? "top center" : "bottom center",
            line: { color: PLOT_COLORS.grid, width: 1 },
            marker: { color: m.id.startsWith("D") ? PLOT_COLORS.accent2 : PLOT_COLORS.accent, size: [12, 0] },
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
          <Button key={L} variant={L === len ? "filled" : "default"} size="compact-xs" data-length={L} aria-pressed={L === len} onClick={() => setLen(L)}>L = {sig(L, 1)} m</Button>
        ))}
      </Group>
      <Predict id="diffusion-time" question="How long does a solute need to cross that length in the liquid?" unit="s" engine={tl}>
      <Text size="sm" data-times="">Diffusion time, t = L squared over D: liquid {sig(tl, 3)} s, gas {sig(tg, 3)} s (head numbers {sig(headNumber(tl), 2)} and {sig(headNumber(tg), 2)} s).</Text>
      </Predict>
    </Frame>
  );
}

// ---- step 4 ---------------------------------------------------------------------------------
function Step4(): JSX.Element {
  const pts = fluidPoints();
  const sp = spans();
  const cd = cloudDistance();
  const xs = [0.04, 6000];
  const trace = (phase: "liquid" | "gas", color: string) => {
    const p = pts.filter((q) => q.phase === phase);
    return { x: p.map((q) => q.rho), y: p.map((q) => q.mu), text: p.map((q) => q.label), type: "scatter", mode: "markers+text",
      name: phase, textposition: p.map((q) => FLUID_LABEL[q.label] ?? "top center"), marker: { color, size: 9 }, hovertemplate: "%{text}: rho %{x:.4g} kg/m3, mu %{y:.3g} Pa s<extra></extra>" };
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
            xaxis: { ...darkLayout.xaxis, type: "log", range: [Math.log10(0.04), Math.log10(6000)], title: { text: "density, kg/m3 (log axis)" } },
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
      <Text size="sm" mt="xs" data-clouds="">The centers of the two clouds (geometric means) are {sig(cd.rho, 2)} powers of ten apart in density and {sig(cd.mu, 2)} in viscosity.</Text>
    </Frame>
  );
}

// ---- step 5 ---------------------------------------------------------------------------------
function Step5(): JSX.Element {
  const v = molarVolumes();
  return (
    <Frame id="step5" title="Molar volume, the pressure under a head of water, the kilowatt-hour">
      {engineMark(CASE_A)}{engineMark(CASE_PIPE)}{pageMark("liters per mole; the elevation row over the rise, times the head")}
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
      <Predict id="head-of-water" question={`What pressure does a column of water ${PAGE_INPUTS.headOfWater_m} m high exert at its foot?`} unit="kPa" engine={pressureUnderHead()} headUnitScale={0.001}>
      <Text size="sm" data-head="" mt="xs">
        The line's elevation row over its rise of {sig(PIPE_DZ_M)} m is {sig(pressurePerMetre() / 1000)} kPa per meter, at the water density of that line ({sig(pipeDensity())} kg/m3, 300 K);
        {" "}{sig(PAGE_INPUTS.headOfWater_m)} m of it is {sig(pressureUnderHead() / 1000)} kPa (head number {sig(headNumber(pressureUnderHead() / 1000), 2)} kPa).
      </Text>
      </Predict>
      <Text size="sm" mt="xs" data-kwh="">One kilowatt-hour is {KWH_IN_MJ} MJ.</Text>
      <OriginMark of="assumption" assumed={<>1 kWh = {KWH_IN_MJ} MJ: the definition of the unit, exact; no run is behind it</>} note="a definition" />
    </Frame>
  );
}

// ---- step 6 ---------------------------------------------------------------------------------
function Step6(): JSX.Element {
  const q = kettle();
  return (
    <Frame id="step6" title="One liter of water: to the boiling point, then evaporated (reference equation)">
      {engineMark(CASE_C)}{pageMark("differences of enthalpies of one case; the mass is the density times the declared volume; the time is energy over the declared power")}
      <Predict id="kettle-ratio" question="How many times larger is the heat that evaporates water than the heat that brings it to the boil?" unit="-" engine={q.ratio}>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="kettle">
          <Table.Thead><Table.Tr><Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>unit</Table.Th><Table.Th>head number</Table.Th><Table.Th>origin</Table.Th></Table.Tr></Table.Thead>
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
              ["vapor density at the boiling point", q.rhoVapourBoil, "kg/m3", "engine"],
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
      </Predict>
    </Frame>
  );
}

// ---- step 7 ---------------------------------------------------------------------------------
function Step7(): JSX.Element {
  const rows = troutonRows();
  const curves = scanCurves();
  const [axis, setAxis] = useState<"inverse" | "reduced">("inverse");
  const x = (c: { Tb: number }, T: number): number => (axis === "inverse" ? 1000 / T : c.Tb / T);
  const colors = [PLOT_COLORS.accent, PLOT_COLORS.warm, PLOT_COLORS.accent2];
  return (
    <Frame id="step7" title="Entropy of vaporization and the vapor pressure of three liquids">
      {engineMark(CASE_C)}{pageMark("latent heat over boiling temperature, and over molar mass; the curves are a recorded run of the same case, inside each record's window")}
      <Predict id="trouton" question="What is the entropy of vaporization of toluene, a liquid without hydrogen bonds?" unit="J/(mol K)" engine={rows[0]!.entropy}>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="trouton">
          <Table.Thead><Table.Tr><Table.Th>liquid</Table.Th><Table.Th>boiling temperature, K</Table.Th><Table.Th>latent heat, J/mol</Table.Th><Table.Th>entropy of vaporization, J/(mol K)</Table.Th><Table.Th>head number</Table.Th><Table.Th>molar mass, kg/kmol</Table.Th><Table.Th>latent heat, kJ/kg</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{rows.map((r) => (
            <Table.Tr key={r.id} data-trouton={r.id}><Table.Td>{r.label}{r.hbonded ? " (hydrogen bonds)" : ""}</Table.Td><Table.Td>{sig(r.Tb)}</Table.Td><Table.Td>{sig(r.hvap)}</Table.Td>
              <Table.Td>{sig(r.entropy)}</Table.Td><Table.Td>{sig(r.head, 2)}</Table.Td><Table.Td>{sig(r.molarMass)}</Table.Td><Table.Td data-per-kg={r.id}>{sig(r.perKg, 3)}</Table.Td></Table.Tr>
          ))}</Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" mt="xs" data-trouton-spread={sig(troutonSpread())}>The liquids with hydrogen bonds stand {sig(troutonSpread(), 3)} times above the one without (page quotient of the means).
        By the kilogram, water needs {sig(rows[1]!.perKg / rows[0]!.perKg, 2)} times the heat of toluene, and by the mole only {sig(rows[1]!.hvap / rows[0]!.hvap, 2)} times.</Text>
      <Group gap={6} mt="xs">
        <Button variant={axis === "inverse" ? "filled" : "default"} size="compact-xs" data-axis="inverse" aria-pressed={axis === "inverse"} onClick={() => setAxis("inverse")}>against 1000 over T</Button>
        <Button variant={axis === "reduced" ? "filled" : "default"} size="compact-xs" data-axis="reduced" aria-pressed={axis === "reduced"} onClick={() => setAxis("reduced")}>against the boiling temperature over T</Button>
      </Group>
      <Box style={{ minWidth: 0, height: 320 }} data-chart="C3">
        <Plot
          data={curves.map((c, i) => ({ x: c.points.map((p) => x(c, p.T)), y: c.points.map((p) => p.P), type: "scatter", mode: "lines+markers", name: c.label,
            line: { color: colors[i % colors.length] }, hovertemplate: `${c.label}: %{y:.4g} Pa<extra></extra>` }))}
          layout={{
            ...darkLayout, margin: { l: 60, r: 20, t: 20, b: 50 },
            xaxis: { ...darkLayout.xaxis, title: { text: axis === "inverse" ? "1000 / T, 1/K" : "T_b / T" } },
            yaxis: { ...darkLayout.yaxis, type: "log", title: { text: "vapor pressure, Pa (log axis)" } },
          }}
          useResizeHandler style={{ width: "100%", height: "100%" }}
        />
      </Box>
      </Predict>
    </Frame>
  );
}

// ---- step 8 ---------------------------------------------------------------------------------
function Step8(): JSX.Element {
  const a = arrheniusRows();
  return (
    <Frame id="step8" title="Ten kelvin warmer: the same activation energy at two temperatures">
      {engineMark(CASE_RATE)}{pageMark("the ratio of two rate constants of the case")}
      <Predict id="rate-ratio" question="By what factor does the rate constant grow for ten kelvin near room temperature?" unit="-" engine={a.room.ratio}>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="arrhenius">
          <Table.Thead><Table.Tr><Table.Th>between</Table.Th><Table.Th>k at the lower, kmol/(m3 s)</Table.Th><Table.Th>k at the higher</Table.Th><Table.Th>ratio</Table.Th><Table.Th>head number</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{([["room", a.room], ["hot", a.hot]] as const).map(([id, r]) => (
            <Table.Tr key={id} data-arrhenius={id}><Table.Td>{sig(r.T1)} K and {sig(r.T2)} K</Table.Td><Table.Td>{sig(r.k1)}</Table.Td><Table.Td>{sig(r.k2)}</Table.Td>
              <Table.Td>{sig(r.ratio, 3)}</Table.Td><Table.Td>{sig(headNumber(r.ratio), 2)}</Table.Td></Table.Tr>
          ))}</Table.Tbody>
        </Table>
      </Box>
      </Predict>
    </Frame>
  );
}

// ---- step 9 ---------------------------------------------------------------------------------
function Step9(): JSX.Element {
  const films = filmRows(), ov = overallRows();
  return (
    <Frame id="step9" title="Film coefficients on one logarithmic bar, and the resistance that governs">
      {engineMark(CASE_GAS_COOLER)}{engineMark(CASE_HX)}{engineMark(CASE_COND)}{pageMark("the sum of the three resistances of an exchanger, and the quotient of two films")}
      <Predict id="film-ratio" question="How many times larger is the film coefficient of water across the bundle than that of the gas inside the tubes, in the gas cooler?" unit="-" engine={filmRatio()}>
      <Box style={{ minWidth: 0, height: 300 }} data-chart="C4">
        <Plot
          data={[{ x: films.map((f) => f.h), y: films.map((f) => f.label), type: "bar", orientation: "h",
            marker: { color: films.map((f) => (f.kind === "gas" ? PLOT_COLORS.warm : PLOT_COLORS.accent)) },
            hovertemplate: "%{y}: %{x:.4g} W/(m2 K)<extra></extra>" }]}
          layout={{
            ...darkLayout, margin: { l: 250, r: 20, t: 20, b: 50 },
            xaxis: { ...darkLayout.xaxis, type: "log", title: { text: "film coefficient, W/(m2 K) (log axis)" } },
            yaxis: { ...darkLayout.yaxis, automargin: true },
          }}
          useResizeHandler style={{ width: "100%", height: "100%" }}
        />
      </Box>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="films">
          <Table.Thead><Table.Tr><Table.Th>film</Table.Th><Table.Th>h, W/(m2 K)</Table.Th><Table.Th>head number</Table.Th><Table.Th>row</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{films.map((f) => (
            <Table.Tr key={f.id} data-film={f.id}><Table.Td>{f.label}</Table.Td><Table.Td>{sig(f.h)}</Table.Td><Table.Td>{sig(headNumber(f.h), 2)}</Table.Td><Table.Td>{f.of}</Table.Td></Table.Tr>
          ))}</Table.Tbody>
        </Table>
        <Table withTableBorder withColumnBorders fz="xs" mt="xs" data-table="overall">
          <Table.Thead><Table.Tr><Table.Th>exchanger</Table.Th><Table.Th>overall coefficient (engine), W/(m2 K)</Table.Th><Table.Th>reciprocal of the sum of the resistances (page)</Table.Th><Table.Th>governing resistance</Table.Th><Table.Th>rows</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{ov.map((o) => (
            <Table.Tr key={o.id} data-overall={o.id}><Table.Td>{o.label}</Table.Td><Table.Td>{sig(o.U)}</Table.Td><Table.Td>{sig(1 / o.resistances)}</Table.Td><Table.Td>{o.governing}</Table.Td><Table.Td>{o.of}</Table.Td></Table.Tr>
          ))}</Table.Tbody>
        </Table>
      </Box>
      </Predict>
    </Frame>
  );
}

// ---- step 10 --------------------------------------------------------------------------------
function Step10(): JSX.Element {
  const L = lines();
  const mc = moodyCurves(), cc = costCurve(), six = sixTenthsLine(), ln = localExponents();
  return (
    <Frame id="step10" title="A liquid line and a gas line; the cost of a larger item">
      {engineMark(CASE_PIPE)}{engineMark(CASE_GAS_LINE)}{pageMark("the density quotient of the two lines")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="lines">
          <Table.Thead><Table.Tr><Table.Th>line</Table.Th><Table.Th>density, kg/m3</Table.Th><Table.Th>velocity, m/s</Table.Th><Table.Th>friction factor</Table.Th><Table.Th>head numbers</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr data-line="water"><Table.Td>water line</Table.Td><Table.Td>{sig(L.water.rho)}</Table.Td><Table.Td>{sig(L.water.v)}</Table.Td><Table.Td>{sig(L.water.f)}</Table.Td><Table.Td>{sig(headNumber(L.water.f), 2)}</Table.Td></Table.Tr>
            <Table.Tr data-line="gas"><Table.Td>gas line</Table.Td><Table.Td>{sig(L.gas.rho)}</Table.Td><Table.Td>{sig(L.gas.v)}</Table.Td><Table.Td>{sig(L.gas.f)}</Table.Td><Table.Td>{sig(headNumber(L.gas.f), 2)}</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" mt="xs" data-lines-ratio={sig(L.densityRatio)}>The densities differ by a factor of {sig(L.densityRatio, 3)} (head number {sig(headNumber(L.densityRatio), 2)}) and the friction factors by a factor of {sig(L.water.f / L.gas.f, 3)}.</Text>
      <Text size="sm" mt="xs">Friction factor against Reynolds number on log axes, each point one run of the pipe unit with the flow multiplied
        (recorded runs); the stored result of each line lies on its curve.</Text>
      <Box style={{ minWidth: 0, height: 300 }} data-chart="C6">
        <Plot
          data={[
            ...mc.map((c, i) => ({ x: c.points.map((q) => q.Re), y: c.points.map((q) => q.f), type: "scatter", mode: "lines+markers", name: `${c.label}, eps/D ${exp2(c.relativeRoughness)}`,
              line: { color: i === 0 ? PLOT_COLORS.accent : PLOT_COLORS.warm }, hovertemplate: `${c.label}: Re %{x:.3g}, f %{y:.4g}<extra></extra>` })),
            { x: [L.waterRe, L.gasRe], y: [L.water.f, L.gas.f], type: "scatter", mode: "markers", name: "stored results", marker: { size: 11, symbol: "diamond-open", color: PLOT_COLORS.accent2 },
              hovertemplate: "stored result: Re %{x:.4g}, f %{y:.4g}<extra></extra>" },
          ]}
          layout={{
            ...darkLayout, margin: { l: 60, r: 20, t: 20, b: 50 },
            xaxis: { ...darkLayout.xaxis, type: "log", title: { text: "Reynolds number (log axis)" } },
            yaxis: { ...darkLayout.yaxis, type: "log", title: { text: "friction factor (log axis)" } },
          }}
          useResizeHandler style={{ width: "100%", height: "100%" }}
        />
      </Box>
      <Text size="sm" mt="xs" data-moody-ratio={sig(mc[0]!.points[0]!.f / mc[0]!.points[mc[0]!.points.length - 1]!.f)}>
        Over the recorded span of the water line the Reynolds number grows by a factor of {sig(mc[0]!.points[mc[0]!.points.length - 1]!.Re / mc[0]!.points[0]!.Re, 3)} while the
        friction factor falls by a factor of {sig(mc[0]!.points[0]!.f / mc[0]!.points[mc[0]!.points.length - 1]!.f, 3)} (page quotients of engine rows).</Text>
      {pageMark("quotients of recorded engine rows; the local exponents between neighboring points; the six-tenths line by the plant-cost chapter's scaleBySize")}
      <OriginMark of="engine" run={{ mode: "recorded", case: CASE_PATH.cost!, commit: "recorded runs" }} note={`stirred-tank volume swept, feed in proportion; ${cc.correlation}; index ${cc.cepci} (base ${cc.cepci2001}); year ${cc.year}; ${cc.currency}`} />
      <Box style={{ minWidth: 0, height: 300 }} data-chart="C5">
        <Plot
          data={[
            { x: cc.points.map((q) => q.S), y: cc.points.map((q) => q.purchased), type: "scatter", mode: "lines+markers", name: "engine, purchased cost",
              line: { color: PLOT_COLORS.accent }, hovertemplate: "volume %{x:.3g} m3: %{y:.4g} EUR<extra></extra>" },
            { x: six.map((q) => q.S), y: six.map((q) => q.cost), type: "scatter", mode: "lines", name: `exponent ${COST_RULE.exponent} through the first point`,
              line: { color: PLOT_COLORS.warm, dash: "dot" } },
          ]}
          layout={{
            ...darkLayout, margin: { l: 70, r: 20, t: 20, b: 50 },
            xaxis: { ...darkLayout.xaxis, type: "log", title: { text: `${cc.equipment} volume, ${cc.sizeUnit} (log axis)` } },
            yaxis: { ...darkLayout.yaxis, type: "log", title: { text: `purchased cost, ${cc.currency} (log axis)` } },
          }}
          useResizeHandler style={{ width: "100%", height: "100%" }}
        />
      </Box>
      <Text size="xs" c="dimmed" data-cost-index={cc.cepci}>Cost of a {cc.equipment} (case {cc.case}, unit {cc.unit}) as the engine prints it: correlation {cc.correlation}, cost year {cc.year}, index {cc.cepci} against the base index {cc.cepci2001}, {cc.currency} at {cc.usdToEur} per dollar.
        The dotted line is the rule of the plant-cost chapter at the exponent this page declares ({COST_RULE.exponent}).</Text>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="local-exponent">
          <Table.Thead><Table.Tr><Table.Th>between volumes (geometric mean), m3</Table.Th><Table.Th>local exponent of the engine's rows (page)</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{ln.map((x, i) => (<Table.Tr key={i} data-local-exponent={sig(x.n)}><Table.Td>{sig(x.S, 3)}</Table.Td><Table.Td>{sig(x.n, 3)}</Table.Td></Table.Tr>))}</Table.Tbody>
        </Table>
      </Box>
    </Frame>
  );
}

// ---- step 11 --------------------------------------------------------------------------------
function Step11(): JSX.Element {
  const lf = latentFall();
  return (
    <Frame id="step11" title="Reading a logarithmic axis, a straight line, a closed balance">
      {engineMark(CASE_C)}{engineMark(CASE_GAS_COOLER)}{pageMark("the geometric mean of two declared marks; the quotient of two latent heats; the closure row of the gas cooler")}
      <Predict id="log-midpoint" question="Which number lies halfway between ten and one hundred on a logarithmic axis?" unit="-" engine={geometricMidpoint(10, 100)} />
      <Text size="sm" mt="xs" data-latent-fall={sig(lf.ratio)}>
        The latent heat of water, per kilogram, at three states of the reference equation: {sig(lf.at20 / 1000)} kJ/kg at 293.15 K, {sig(lf.at40 / 1000)} kJ/kg at 313.15 K,
        {" "}{sig(lf.atBoil / 1000)} kJ/kg at the boiling point; the first is {sig(lf.ratio, 3)} times the last, although the curves of step 7 look straight.
      </Text>
      <Text size="sm" data-closure={sig(closureGap())}>
        The gas cooler's energy closure row is {sig(closureGap(), 3)} kW, zero to the precision of the run, while the film coefficient of its gas rests on one correlation.
      </Text>
    </Frame>
  );
}

// ---- step 12: the recall ---------------------------------------------------------------------
function Recall(): JSX.Element {
  const items = recallItems();
  const [vals, setVals] = useState<Record<string, string>>({});
  return (
    <Frame id="step12" title="Recall: type the number, then see the engine's">
      {pageMark("the distance in powers of ten between the typed number and the engine's value")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="recall">
          <Table.Thead><Table.Tr><Table.Th>quantity</Table.Th><Table.Th>from memory</Table.Th><Table.Th>engine</Table.Th><Table.Th>head number</Table.Th><Table.Th>distance, powers of ten</Table.Th><Table.Th>step</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{items.map((it) => {
            const est = Number((vals[it.id] ?? "").replace(",", "."));
            const ok = (vals[it.id] ?? "").trim() !== "" && Number.isFinite(est) && est > 0;
            return (
              <Table.Tr key={it.id} data-recall={it.id}>
                <Table.Td>{it.ask} ({it.unit})</Table.Td>
                <Table.Td><TextInput size="xs" data-recall-input={it.id} inputMode="decimal" value={vals[it.id] ?? ""}
                  onChange={(e) => { const v = e.currentTarget.value; setVals((o) => ({ ...o, [it.id]: v })); }} style={{ maxWidth: 110 }} /></Table.Td>
                {ok ? (
                  <>
                    <Table.Td data-recall-engine={it.id}>{sig(it.engine)}</Table.Td><Table.Td>{sig(it.head, 2)}</Table.Td>
                    <Table.Td>{sig(decadeGap(est, it.engine), 2)}</Table.Td>
                  </>
                ) : <Table.Td colSpan={3}><Text size="xs" c="dimmed">hidden until a number is typed</Text></Table.Td>}
                <Table.Td>{it.from}</Table.Td>
              </Table.Tr>
            );
          })}</Table.Tbody>
        </Table>
      </Box>
    </Frame>
  );
}

// ---- problems --------------------------------------------------------------------------------
function Problems(): JSX.Element {
  const s = problemSolutions();
  const P: { id: string; statement: string; solution: JSX.Element }[] = [
    { id: "p1", statement: "Estimate the frictional pressure loss of the water line from a friction factor of about one fiftieth and the velocity, before opening the solution.",
      solution: <>The engine's row of {CASE_PIPE}: {sig(s.p1.dPf)} Pa at a velocity of {sig(s.p1.v)} m/s and a friction factor of {sig(s.p1.f)}.  An estimate within a factor of two is good; the working is in the chapter on the line of pipe.</> },
    { id: "p2", statement: "Estimate the area of the gas cooler from the gas film alone: the duty over the film coefficient and the log-mean temperature difference.",
      solution: <>The page's quotient of three rows of {CASE_GAS_COOLER}: {sig(s.p2.estimate)} m2, against the case's area of {sig(s.p2.engine)} m2; the gas film governs, and the remaining resistances account for the difference.</> },
    { id: "p3", statement: "How long does a solute need to cross one centimeter of still water, and what makes that time irrelevant in practice?",
      solution: <>The page's definition, length squared over the diffusivity, gives {sig(s.p3.time)} s ({sig(s.p3.time / 86400, 2)} days); stirring replaces diffusion over the length by convection, which is why a liquid is stirred.</> },
    { id: "p4", statement: "Estimate the steam needed to bring ten cubic meters of water from twenty to eighty degrees Celsius, from the two numbers of step 6.",
      solution: <>The mass of water is {sig(s.p4.waterKg)} kg; taking the heat to eighty degrees as three times the row to forty (a declared straight-heat-capacity approximation) and the latent heat of the boiling state, the steam is {sig(s.p4.steamKg)} kg, all heat of condensation, no sensible heat of the steam counted.</> },
  ];
  return (
    <Frame id="problems" title="Open problems, with worked solutions">
      {pageMark("quotients of engine rows; the working of each problem is in the chapter named")}
      {P.map((p) => (
        <Box key={p.id} mt="xs" data-problem={p.id}>
          <Text size="sm">{p.statement}</Text>
          <details><summary style={{ cursor: "pointer" }}>Worked solution</summary><Text size="sm" mt={4}>{p.solution}</Text></details>
        </Box>
      ))}
    </Frame>
  );
}

const CARDS: Record<number, JSX.Element | undefined> = {
  2: <Step2 />, 3: <Step3 />, 4: <Step4 />, 5: <Step5 />, 6: <Step6 />, 7: <Step7 />, 8: <Step8 />, 9: <Step9 />,
  10: <Step10 />, 11: <Step11 />, 12: <Recall />,
};

/** The sections of the chapter, as data; exported so a test reads the table of contents. */
export function ordersBlocks(): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  return ORDERS_STEPS.map((s) => ({
    id: `step${s.n}`, title: s.title,
    pieces: [{ kind: "step", n: s.n } as Piece, ...(CARDS[s.n] ? [bench(CARDS[s.n])] : []),
      ...(s.n === 12 ? [bench(<Problems />)] : [])],
  }));
}

export function OrdersOfMagnitudeTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: "Orders of magnitude: the numbers an engineer carries",
    question: ORDERS_OPENING,
    steps: ORDERS_STEPS,
    quiz: ORDERS_QUIZ,
    limits: ORDERS_LIMITS,
    blocks: ordersBlocks(),
  };
  return <LessonDocument tool="orders-of-magnitude" doc={doc} />;
}

export default OrdersOfMagnitudeTool;
