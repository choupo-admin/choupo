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
  FreezeDryingTool -- the chapter "Freeze drying: where the vapor goes" (tool
  id `freeze-drying`; BACKLOG C1034), handbook form.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The vapor pressures of ice are
  one recorded run of phase01_water_full (freezeDryingTable.json); the heat
  capacities of steam and air are those recorded for the Laval nozzle.  Volumes,
  flows and areas are page arithmetic in freezeDryingFacts.ts, over the choked
  flow of lavalNozzle.ts.  The control moves the page's arithmetic alone.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Group, Stack, Table, Text, Title } from "@mantine/core";

import {
  AIR_MW, CHAMBER, COIL, CRITICAL, DUCT_KNOB, GAS_PER_WATER, ICE_CASE, ICE_ROWS, ICE_VOLUME, K_STEAM, PA_PER_MTORR, PRODUCT, SOURCE, T_K_STEAM, areaServed, big, deg,
  diameterNeeded, ductArea, g, gasMoles, iceNear, layer, maxFlow, molesOfWater, pressureNeeded, pumpLoad, riseRate, specificVolume, withAir,
} from "./freezeDryingFacts.js";
import { AREA_PRESSURES, AreaFigure, FlowFigure, LAYER_SHARE, LayerFigure, MachineFigure, RiseFigure, VolumeFigure } from "./freezeDryingFigures.js";
import { FD_LIMITS, FD_OPENING, FD_STEPS, FD_TITLE } from "./freezeDryingLesson.js";
import { FD_QUIZ } from "./freezeDryingQuiz.js";
import { KnobSlider } from "./knobPanel.js";
import { ENGINE_GAS_CASE } from "./lavalNozzle.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const iceMark = <OriginMark of="engine" run={{ mode: "recorded", case: ICE_CASE, commit: "stored results" }} note="vapor pressure of ice on the sublimation line" />;
const kMark = <OriginMark of="engine" run={{ mode: "recorded", case: ENGINE_GAS_CASE, commit: "stored results" }} note={`heat capacities of steam and air at ${T_K_STEAM} K, the lowest temperature of that record`} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const refMark = (note: string): JSX.Element => <OriginMark of="reference" note={note} />;
const setMark = (note: string): JSX.Element => <OriginMark of="assumption" note={note} />;
const pc = (v: number, n = 3): string => `${g(100 * v, n)} %`;

function Card({ id, title, marks, children }: { id: string; title: string; marks: React.ReactNode; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Title order={5}>{title}</Title>
      <Box>{marks}</Box>
      <Stack gap={8} mt={6}>{children}</Stack>
    </Box>
  );
}

function Grid({ id, head, rows }: { id: string; head: readonly string[]; rows: readonly (readonly string[])[] }): JSX.Element {
  return (
    <Box style={{ overflowX: "auto", maxWidth: "100%" }}>
      <Table withTableBorder withColumnBorders fz="xs" data-table={id}>
        <Table.Thead><Table.Tr>{head.map((h) => <Table.Th key={h}>{h}</Table.Th>)}</Table.Tr></Table.Thead>
        <Table.Tbody>{rows.map((r) => <Table.Tr key={r[0]} data-row={r[0]}>{r.map((c, i) => <Table.Td key={head[i]}>{c}</Table.Td>)}</Table.Tr>)}</Table.Tbody>
      </Table>
    </Box>
  );
}

// ---- sections 1 to 3 ---------------------------------------------------------------------------------

function MachineCard(): JSX.Element {
  const [lo, hi] = SOURCE.chamber_mTorr;
  return (
    <Box data-card="machine">
      <MachineFigure />
      <Text size="xs" c="dimmed">The dryer followed in this chapter.  The chamber usually works between {lo} and {hi} mTorr, {g(lo * PA_PER_MTORR, 2)} to {g(hi * PA_PER_MTORR, 2)} Pa, of the order of one
        ten-thousandth of the atmosphere; {CHAMBER} Pa is chosen here.</Text>
      {iceMark}{refMark(`usual chamber pressure: Patel and Pikal (2011); ice in the product near 239 K and ${SOURCE.condenser} Pa at the outlet of the condenser: Marchisio, Galan and Barresi (2018), sections 3.3 and 3.4`)}{setMark(`the chamber at ${CHAMBER} Pa and the coils at ${deg(COIL.T)} °C`)}
    </Box>
  );
}

function IceCard(): JSX.Element {
  const rows = ICE_ROWS.filter((r) => r.T >= COIL.T - 1e-6 && r.P < 250).filter((_, i) => i % 2 === 0);
  const low = iceNear(-39), up = iceNear(-30);
  const worst = Math.max(...rows.map((r) => Math.abs(r.P / r.P_law - 1)));
  return (
    <Card id="ice" title="Example 1. The two ices of the dryer" marks={<>{iceMark}{refMark("the ice law of the record of water: Murphy and Koop (2005), eq. 7")}{pageMark("ratios and differences of the pressures")}</>}>
      <Text size="sm">The ice in the product at {deg(PRODUCT.T)} °C has a vapor pressure of {g(PRODUCT.P)} Pa and the ice on the coils at {deg(COIL.T)} °C one of {g(COIL.P)} Pa, {g(PRODUCT.P / COIL.P, 2)} times
        less.  The chamber at {CHAMBER} Pa lies between: {g(PRODUCT.P - CHAMBER)} Pa below the warm ice, which sublimes, and {g(CHAMBER - COIL.P)} Pa above the cold ice, which grows.</Text>
      <Grid id="ice" head={["ice, °C", "vapor pressure, Pa", "ice law of the record, Pa", "difference"]} rows={rows.map((r) => [deg(r.T), g(r.P), g(r.P_law), `${(100 * (r.P / r.P_law - 1)).toFixed(1)} %`])} />
      <Text size="sm">The two laws agree within {pc(worst, 1)}, and the distance grows as the ice gets colder.  Around the temperature of the product, ten degrees more
        multiply the vapor pressure by {g((up.P / low.P) ** (10 / (up.T - low.T)), 2)}.</Text>
    </Card>
  );
}

function VolumeCard(): JSX.Element {
  const v = specificVolume(PRODUCT.T, CHAMBER), p = pumpLoad(), a = SOURCE.area;
  return (
    <Card id="volume" title="Example 2. What the pump would swallow, and what it does swallow"
      marks={<>{iceMark}{refMark("nitrogen and water of a pilot dryer: Barresi, Rasetto and Marchisio (2018), section 4.1.3 and Figure 7; area and rate: Marchisio et al. (2018), section 3.4")}{pageMark("volumes of a perfect gas; ice from the molar volume of its record")}</>}>
      <VolumeFigure />
      <Text size="xs" c="dimmed">Three cubes drawn to one scale; the black figure is a person.</Text>
      <Text size="sm">One kilogram of vapor at {CHAMBER} Pa and {deg(PRODUCT.T)} °C fills {big(v)} m³; as ice it fills {g(ICE_VOLUME * 1000)} L, {g(v / ICE_VOLUME / 1e6, 1)} million times less.  A pilot dryer lets in {g(GAS_PER_WATER * 1000, 2)} g of
        nitrogen per kilogram of water.  At the outlet of the condenser that gas has a partial pressure of {SOURCE.condenser} − {g(COIL.P)} = {g(p.pGas)} Pa and fills {g(p.volume)} m³, {big(v / p.volume, 2)} times less than the
        vapor.  With it go {g(p.water * 1000, 1)} g of water: {pc(1 - p.water, 4)} of the water stays on the coils.</Text>
      <Text size="sm">An industrial dryer of {a} m² that loses {SOURCE.rate} kg of water per hour and square meter gives {g(a * SOURCE.rate)} kg/h of vapor, or {big(a * SOURCE.rate * v)} m³/h.  With the condenser in front, the pump
        takes in {big(a * SOURCE.rate * p.volume, 2)} m³/h.</Text>
    </Card>
  );
}

// ---- sections 4 and 5 ---------------------------------------------------------------------------------

function FlowCard(): JSX.Element {
  const D = DUCT_KNOB.def, m = maxFlow(CHAMBER, D) * 3600, warm = iceNear(-51);
  return (
    <Card id="flow" title={`Example 3. A duct of ${D} m: the flow rises, then stays`} marks={<>{iceMark}{kMark}{refMark("duct of 0.7 m: Marchisio et al. (2018), sections 3.1 and 3.4")}{pageMark("flow of an ideal nozzle with the formula of the chapter on the Laval nozzle")}</>}>
      <FlowFigure />
      <Text size="sm">Read the curves from right to left, as the coils get colder.  At equal pressures nothing flows; the flow then rises until the condenser is at {g(CRITICAL)} of the pressure of the
        chamber (k = {g(K_STEAM, 4)}), and from there it is constant.  With the chamber at {CHAMBER} Pa the limit is {g(m)} kg/h, reached below {g(CRITICAL * CHAMBER)} Pa.  Coils at {deg(warm.T)} °C hold the vapor
        at {g(warm.P)} Pa and coils at {deg(COIL.T)} °C at {g(COIL.P)} Pa: both are below the limit and give the same flow.  Doubling the pressure of the chamber doubles it.</Text>
      <Text size="sm">The vapor is taken at the temperature of the ice.  Vapor that warms to 20 °C on its way through the chamber is thinner, and the largest flow falls by {pc(1 - maxFlow(CHAMBER, D, 293.15) / maxFlow(CHAMBER, D), 2)}.</Text>
    </Card>
  );
}

function Readout({ id, label, value, unit }: { id: string; label: string; value: string; unit: string }): JSX.Element {
  return <Box px="sm" py={6} style={CARD} data-readout={id} miw={130}><Text size="xs" c="dimmed">{label}</Text><Text size="lg" fw={600}>{value} <Text span size="xs" c="dimmed">{unit}</Text></Text></Box>;
}

function AreaCard(): JSX.Element {
  const [raw, setD] = useState<number>(DUCT_KNOB.def), D = Math.min(DUCT_KNOB.max, Math.max(DUCT_KNOB.min, raw)), a = SOURCE.area, d0 = DUCT_KNOB.def;
  return (
    <Card id="area" title="Example 4. The duct sets the size of the dryer"
      marks={<><OriginMark of={["page", "assumption"]} arithmetic="largest flow divided by the sublimation rate" set={["the diameter of the duct"]} />{iceMark}{kMark}{refMark("conventional maximum sublimation rate, 1 kg/(h m²), and the 54 m² dryer with 17 shelves: Marchisio et al. (2018), section 3.4")}</>}>
      <Box w={320} maw="100%"><KnobSlider knob={DUCT_KNOB} value={raw} onChange={setD} showWhy /></Box>
      <Group gap="sm" wrap="wrap" data-readouts="">
        <Readout id="section" label="section of the duct" value={g(ductArea(D))} unit="m²" />
        {AREA_PRESSURES.map((P) => <Readout key={P} id={`area-${P}`} label={`drying area at ${P} Pa`} value={g(areaServed(maxFlow(P, D)))} unit="m²" />)}
        <Readout id="needed" label={`chamber pressure for ${a} m²`} value={g(pressureNeeded(a, D))} unit="Pa" />
      </Group>
      <AreaFigure D={D} />
      <Text size="sm">With {d0} m and {CHAMBER} Pa the duct serves {g(areaServed(maxFlow(CHAMBER, d0)))} m² at the conventional rate of {SOURCE.rate} kg/(h m²).  The industrial dryer of {a} m², {SOURCE.shelves} shelves, needs {g(pressureNeeded(a, d0))} Pa in
        the chamber to pass its vapor through that duct, or a duct of {g(diameterNeeded(a, CHAMBER))} m to work at {CHAMBER} Pa.  Both are the values of an ideal nozzle; a valve in the duct asks for more.</Text>
    </Card>
  );
}

// ---- sections 6 to 8 ----------------------------------------------------------------------------------

function AirCard(): JSX.Element {
  const ys = [0.01, 0.05, LAYER_SHARE, 0.5], one = layer(ys[0]!).log, l = layer(LAYER_SHARE), ws = [0, SOURCE.inertShare, 0.1, 0.2], five = withAir(SOURCE.inertShare);
  return (
    <Card id="air" title="Example 5. A little gas at the ice and in the duct"
      marks={<>{iceMark}{kMark}{refMark(`${SOURCE.condenser} Pa in the condenser and ${pc(SOURCE.inertShare)} of inert gas by mass: Marchisio et al. (2018), section 3.3`)}{setMark("the other shares of gas; the same thickness of the layer in every column")}{pageMark("logarithm of the layer; choked flow of a mixture of steam and air")}</>}>
      <LayerFigure />
      <Text size="sm">Schematic in the distance.  At the ice the vapor can fall only to {g(COIL.P)} Pa, so the gas there reaches {SOURCE.condenser} − {g(COIL.P)} = {g(l.atIce)} Pa.  The table compares the flow through one layer
        for several shares of gas in the stream, by moles; the flow with {pc(ys[0]!)} is taken as 100.</Text>
      <Grid id="layer" head={["gas in the stream", "its pressure outside, Pa", "its pressure at the ice, Pa", "ln of the ratio", "flow through the layer"]}
        rows={ys.map((y) => { const r = layer(y); return [pc(y), g(r.bulk), g(r.atIce), g(r.log), g(100 * r.log / one, 2)]; })} />
      <Text size="sm">In the duct the gas rides along.  With the chamber held at {CHAMBER} Pa and the duct choked:</Text>
      <Grid id="duct" head={["gas in the flow, by mass", "by moles", "total mass flow", "flow of water"]}
        rows={ws.map((w) => { const r = withAir(w); return [pc(w), pc(r.moles), g(100 * r.total), g(100 * r.water)]; })} />
      <Text size="sm">With {pc(SOURCE.inertShare)} of gas by mass the total flow is {pc(five.total - 1, 1)} larger and the water {pc(1 - five.water, 1)} smaller.  The duct is therefore chosen larger than the one for pure vapor.</Text>
    </Card>
  );
}

function RiseCard(): JSX.Element {
  return (
    <Card id="rise" title="Example 6. Two recordings of the pressure rise test"
      marks={<>{iceMark}{refMark("duration of the test, 5 to 20 s: Barresi, Rasetto and Marchisio (2018), section 4.2; 25 s: Patel, Doen and Pikal (2010); the fitted model: Wenzel et al. (2021)")}{setMark("the shape of the two curves")}</>}>
      <RiseFigure />
      <Text size="sm">Schematic in time; a test lasts 5 to 20 s, and 25 s in one published program.  Before the test both chambers are at {CHAMBER} Pa.  With ice left, the pressure climbs toward the vapor pressure of that ice: a plateau
        at {g(PRODUCT.P)} Pa tells that the front is at {deg(PRODUCT.T)} °C.  In use a model of the rise is fitted to the recording, which gives this pressure
        before the plateau is reached.</Text>
    </Card>
  );
}

function BleedCard(): JSX.Element {
  const late = 100, y = gasMoles(GAS_PER_WATER), y2 = gasMoles(late * GAS_PER_WATER);
  return (
    <Card id="bleed" title="Example 7. The nitrogen of a pilot dryer" marks={<>{refMark("nitrogen in primary drying, about 3.2·10⁻⁷ kg/s: Barresi, Rasetto and Marchisio (2018), section 4.1.3; the water flow follows from the 12 % of its Figure 7")}{pageMark("moles and partial pressures from the mass flows")}{setMark(`the sublimation ${late} times slower at the end`)}</>}>
      <Text size="sm">Nitrogen enters at {g(SOURCE.bleed * 3.6e6)} g/h beside {g(SOURCE.bleedHigh / SOURCE.bleedHighShare * 3.6e6)} g/h of vapor: {pc(GAS_PER_WATER, 2)} by mass and {pc(y, 2)} by moles.  Of the {CHAMBER} Pa at the entrance of the
        duct it accounts for {g(y * CHAMBER, 2)} Pa.  If the sublimation becomes {late} times slower and the nitrogen stays the same, it is {pc(y2, 2)} of the moles and {g(y2 * CHAMBER, 2)} Pa.  In practice
        the controller adds nitrogen as the vapor fades, and the gas in the chamber ends as almost pure nitrogen.</Text>
    </Card>
  );
}

// ---- the problems --------------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const A = 10, P1 = 20, v = specificVolume(PRODUCT.T, P1), a = SOURCE.area, D = DUCT_KNOB.def, need = pressureNeeded(a, D);
  const V = 0.5, S = 1, j = 0.5, leakRate = 0.02, n = molesOfWater(S * j), up = riseRate(n, PRODUCT.T, V), nl = leakRate * V / riseRate(1, PRODUCT.T, 1);
  const P: { id: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: `A dryer of ${A} m² gives off ${SOURCE.rate} kg of water per hour and square meter at ${P1} Pa and ${deg(PRODUCT.T)} °C.  Someone proposes to save the condenser and to buy a larger pump.  Find the volume flow that the pump would need.`,
      a: <>v = RT/(MP) = {big(v)} m³/kg, so {A * SOURCE.rate} kg/h of vapor are {big(v * A * SOURCE.rate)} m³/h, or {g(v * A * SOURCE.rate / 3600)} m³/s.  At one meter per second that flow would need an inlet of {g(v * A * SOURCE.rate / 3600)} m².  The
        coils take the same water as {g(A * SOURCE.rate * ICE_VOLUME * 1000)} L of ice per hour.</> },
    { id: "p2", q: `The dryer of ${a} m² with a duct of ${D} m is set at ${CHAMBER} Pa and gives off ${SOURCE.rate} kg/(h m²).  The operator sees the chamber above its set point and lowers the coils from −50 to −60 °C.  At which pressure does the chamber settle, and what brings it down?`,
      a: <>The duct passes {g(maxFlow(CHAMBER, D) * 3600)} kg/h at {CHAMBER} Pa and the product gives {a * SOURCE.rate} kg/h.  The flow is proportional to the pressure, so the chamber rises to {CHAMBER} × {a * SOURCE.rate}/{g(maxFlow(CHAMBER, D) * 3600)} = {g(need)} Pa.  The condenser is far
        below {g(CRITICAL)} of that pressure in both cases, so the colder coils change nothing.  Cooler shelves reduce the vapor given off; a duct of {g(diameterNeeded(a, CHAMBER))} m would pass it.  In truth the sublimation slows a little as the pressure
        rises toward that of the ice, and the chamber settles somewhat lower.</> },
    { id: "p3", q: `A small chamber holds ${V} m³ of gas at ${deg(PRODUCT.T)} °C and ${S} m² of product that gives off ${j} kg/(h m²).  The valve is shut.  Find the first rate of rise of the pressure.  Hours later the test gives a straight line of ${leakRate} Pa/s: find the leak.`,
      a: <>{j} kg/h are {g(n * 1000)} mmol/s, so dP/dt = RTn/V = {g(up)} Pa/s.  The {g(PRODUCT.P - CHAMBER)} Pa that separate the chamber from the vapor pressure of the ice are covered in seconds, more and more slowly.  The straight line gives
        n = V (dP/dt)/(RT) = {g(nl * 1e6)} µmol/s, or {g(nl * AIR_MW * 3600)} g of air per hour: a rise {big(up / leakRate, 2)} times slower.</> },
  ];
  return (
    <Card id="problems" title="Three problems, each with its solution" marks={<>{iceMark}{kMark}{pageMark("each solution shows its working")}{setMark("sizes, rates and volumes of the statements")}</>}>
      {P.map((p, i) => (
        <Box key={p.id} data-problem={p.id}>
          <Text size="sm"><b>{i + 1}.</b> {p.q}</Text>
          <details><summary style={{ cursor: "pointer" }}><Text span size="sm">Worked solution</Text></summary><Text size="sm" mt={4}>{p.a}</Text></details>
        </Box>
      ))}
    </Card>
  );
}

// ---- the chapter ----------------------------------------------------------------------------------------------

const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
  ({ id, title: FD_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function FreezeDryingTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: FD_TITLE,
    question: FD_OPENING,
    openingNumber: (
      <Text size="sm" data-opening-number="">
        One kilogram of water is {g(ICE_VOLUME * 1000)} L of ice on the coils and {big(specificVolume(PRODUCT.T, CHAMBER))} m³ of vapor in a chamber at {CHAMBER} Pa. {pageMark("the molar volume of ice on the record of water, and a perfect gas at the temperature of the ice")}
      </Text>
    ),
    steps: FD_STEPS, quiz: FD_QUIZ, limits: FD_LIMITS, predictions: [],
    blocks: [
      { id: "machine", title: FD_STEPS[0]!.title, pieces: [bench(<MachineCard />), { kind: "step", n: 1 }] },
      section("ice", 2, bench(<IceCard />)),
      section("volume", 3, bench(<VolumeCard />)),
      section("choked-duct", 4, bench(<FlowCard />)),
      section("drying-area", 5, bench(<AreaCard />)),
      section("air", 6, bench(<AirCard />)),
      section("valve", 7, bench(<RiseCard />)),
      section("bleed", 8, bench(<BleedCard />)),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="freeze-drying" doc={doc} />;
}

export default FreezeDryingTool;
