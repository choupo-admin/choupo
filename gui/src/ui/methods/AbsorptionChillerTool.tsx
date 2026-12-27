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
  AbsorptionChillerTool -- the chapter "Absorption chiller: one machine, state
  by state" (tool id `absorption-chiller`; BACKLOG C1061), handbook form.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Every state, duty, distance to
  the crystallization line and stopped run is a native run stored in
  absorptionChillerTable.json (copies of libr04_single_effect_chiller).  Ratios,
  balances, the Carnot bound and the heat of the machine without exchanger are
  page arithmetic in absorptionChillerFacts.ts.  The two controls choose a
  stored row, never a value between two rows.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Stack, Table, Text, Title } from "@mantine/core";

import {
  BASE, CHOICES, COLD_PER_ENTROPY, CROSSED, EFF_KNOB, ENTROPY_MADE, EXCHANGER, GEN_KNOB, LOSSES, POINTS, P_HIGH, P_LOW, QUOTE, RATIO_WITHOUT, REVERSIBLE_COLD, SOLUTION, STOPS, T_ABS, T_COND, T_EVAP, T_FIRST_VAPOR,
  T_GEN, T_HOT_WATER, W_WEAK, atEff, atGen, boilsAt, carnotBound, circulation, crystallizesAt, exchangerEnds, f, firstLaw, g, g3, heatRatio, heatWithoutExchanger, loss, margin, perKg, rejected, stream, vaporFromSalt, wAtLine,
} from "./absorptionChillerFacts.js";
import { ExchangerFigure, HeatsFigure, LoopFigure, LossesFigure, MachineFigure, SaltFigure, STATES, VaporPressureFigure, WallsFigure } from "./AbsorptionChillerFigures.js";
import { CHILLER_LIMITS, CHILLER_OPENING, CHILLER_QUIZ, CHILLER_STEPS, CHILLER_TITLE } from "./absorptionChillerLesson.js";
import { KnobSlider } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const CASE = "steady/power/libr04_single_effect_chiller";
const runMark = (note: string, where = CASE): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: where, commit: "stored results" }} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const refMark = (note: string): JSX.Element => <OriginMark of="reference" note={note} />;
const SOLUTION_OP = "props/electrolyte/libr01_patek_absorption";
const BORYTA = "crystallization points: Boryta (1970)";

function Card({ id, title, marks, children }: { id: string; title: string; marks: React.ReactNode; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Title order={5}>{title}</Title>
      <Box>{marks}</Box>
      <Stack gap={8} mt={6}>{children}</Stack>
    </Box>
  );
}

function Grid({ id, head, rows, mark }: { id: string; head: readonly string[]; rows: readonly (readonly string[])[]; mark?: string }): JSX.Element {
  return (
    <Box style={{ overflowX: "auto", maxWidth: "100%" }}>
      <Table withTableBorder withColumnBorders fz="xs" data-table={id}>
        <Table.Thead><Table.Tr>{head.map((h) => <Table.Th key={h}>{h}</Table.Th>)}</Table.Tr></Table.Thead>
        <Table.Tbody>{rows.map((r) => <Table.Tr key={r[0]} data-row={r[0]} style={r[0] === mark ? { fontWeight: 700, background: "var(--mantine-color-default-hover)" } : undefined}>{r.map((c, i) => <Table.Td key={head[i]}>{c}</Table.Td>)}</Table.Tr>)}</Table.Tbody>
      </Table>
    </Box>
  );
}

// ---- sections 1 and 2 --------------------------------------------------------------------------------

function ThirstCard(): JSX.Element {
  const a = POINTS.weakIn;
  return (
    <Card id="thirst" title="Example 1. Warm solution against cold water"
      marks={<>{runMark("vapor pressure of water and of the solution (saltSolutionTables, formulation of Pátek and Klomfar)", SOLUTION_OP)}{pageMark("temperature at which water has the vapor pressure of the solution, read between two points of its curve")}</>}>
      <VaporPressureFigure />
      <Text size="sm">Water at 5 °C has a vapor pressure of {f(P_LOW, 3)} kPa.  The weak solution, with {f(100 * W_WEAK)} % of salt by mass, has {f(a.p, 3)} kPa at 40 °C.  The difference is only {f(1000 * (P_LOW - a.p), 0)} Pa, and it points from the cold water to the warm solution.  The formulation is stated to within 2.1 %, about {f(21 * a.p, 0)} Pa, more than the difference itself: at 40 °C this solution is at the very edge of what it can absorb, and a real absorber is cooled a little further.  Pure water at 40 °C has {f(P_HIGH, 2)} kPa, about {g(P_HIGH / a.p, 2)} times as much.</Text>
      <Text size="sm">There is another way to say it.  To the vapor, the solution at 40 °C looks like water at {f(SOLUTION.waterLikeWeak)} °C.  The strong solution that enters the absorber pulls harder: it boils at {f(P_LOW, 3)} kPa only at {f(boilsAt("low", BASE.wStrong))} °C.</Text>
    </Card>
  );
}

function LoopCard(): JSX.Element {
  return (
    <Card id="states" title="Example 2. Ten states"
      marks={<>{runMark("the streams of the case as shipped: generator 90 °C, absorber 40 °C, 1 kg/s of weak solution, weak solution heated to 70 °C in the exchanger")}{pageMark("mass fraction from the mole fractions and molar masses of the run")}</>}>
      <MachineFigure />
      <Grid id="states" head={["state", "stream", "temperature, °C", "pressure, kPa", "flow, kg/s", "salt, kg/kg"]}
        rows={STATES.map((s) => { const q = stream(s.id); return [String(s.n), s.name, f(q.t), f(q.p, 3), g(q.flow, 4), q.w > 0 ? f(q.w, 3) : "0"]; })} />
      <Text size="sm">Two steps deserve a second look.  From 5 to 6 the strong solution passes a valve and cools from {f(stream("strongCool").t)} to {f(stream("strongLP").t)} °C, because {f(100 * (1 - BASE.wStrong / BASE.wValve), 1)} % of its mass flashes to vapor.  From 8 to 9 the refrigerant does the same: {f(100 * stream("twoPhaseLP").vf)} % of the water evaporates
        in the valve, and that part cools the rest from 40 to 5 °C before any outside heat arrives.</Text>
    </Card>
  );
}

// ---- section 3 ------------------------------------------------------------------------------------------

function SaltCard(): JSX.Element {
  return (
    <Card id="salt" title="Example 3. The salt gives every flow"
      marks={<>{runMark("mass fraction of the strong solution at equilibrium with the vapor in the generator")}{pageMark("salt balance and mass balance over the generator")}</>}>
      <SaltFigure />
      <Text size="sm">At 90 °C the strong solution leaves with {f(BASE.wStrong, 4)} kg of salt per kilogram.  One kilogram of weak solution holds {W_WEAK} kg of salt, so {W_WEAK}/{f(BASE.wStrong, 4)} = {f(stream("strongHot").flow, 4)} kg of strong solution leave, and {f(vaporFromSalt(BASE), 4)} kg of vapor.</Text>
      <Text size="sm">The gap between the two mass fractions is {f(BASE.wStrong - W_WEAK, 4)}, and the circulation ratio is {f(BASE.wStrong, 4)}/{f(BASE.wStrong - W_WEAK, 4)} = {f(circulation(BASE))}.  Each kilogram of vapor needs {f(circulation(BASE))} kg pumped.  At 82 °C the gap shrinks to {f(atGen(82).wStrong - W_WEAK, 4)} and the ratio jumps to {f(circulation(atGen(82)), 0)}.</Text>
    </Card>
  );
}

// ---- section 4 -------------------------------------------------------------------------------------------

function HeatsCard(): JSX.Element {
  const b = BASE;
  return (
    <Card id="heats" title="Example 4. What a kilogram of vapor costs and gives"
      marks={<>{runMark("the four duties and the work of the pump")}{pageMark("duties divided by the vapor flow; heat ratio; Carnot bound from the temperatures of generator, condenser and evaporator")}{refMark(`typical single-stage machine: ${QUOTE.reference}, ${QUOTE.table}`)}</>}>
      <HeatsFigure />
      <Grid id="heats" head={["device", "heat, kW", "heat per kg of vapor, kJ/kg", "direction"]}
        rows={([["generator", b.Qg, "in"], ["evaporator", b.Qe, "in"], ["condenser", b.Qc, "out"], ["absorber", b.Qa, "out"]] as const).map(([n, q, d]) => [n, f(q), f(perKg(q), 0), d])} />
      <Text size="sm">In: {f(b.Qg)} + {f(b.Qe)} = {f(b.Qg + b.Qe)} kW.  Out: {f(b.Qa)} + {f(b.Qc)} = {f(b.Qa + b.Qc)} kW.  The heat ratio is {f(b.Qe)}/{f(b.Qg)} = {f(heatRatio(b), 3)}.  Boiling a kilogram of vapor out of the solution costs {f(perKg(b.Qg), 0)} kJ, and the same kilogram takes up {f(perKg(b.Qe), 0)} kJ when it evaporates.</Text>
      <Text size="sm">A reversible machine between {T_GEN}, {f(T_COND, 0)} and {f(T_EVAP, 0)} °C would reach {f(carnotBound(T_GEN), 2)}.  This one reaches {f(100 * heatRatio(b) / carnotBound(T_GEN), 0)} % of that.  For comparison of size only, the US Department of Energy gives {QUOTE.heatRatio.toFixed(2)} as typical of a single-stage machine on hot water at {f(QUOTE.hotWater_C, 0)} °C.  The conditions differ, so the agreement confirms nothing.</Text>
    </Card>
  );
}

// ---- section 5 -------------------------------------------------------------------------------------------

function ExchangerCard(): JSX.Element {
  const [raw, setE] = useState<number>(EFF_KNOB.def), eff = Math.min(0.8, Math.max(0.1, Math.round(raw * 10) / 10)), r = atEff(eff), e = exchangerEnds(r, T_GEN);
  const six = exchangerEnds(atEff(0.6), T_GEN).UA, seven = exchangerEnds(atEff(0.7), T_GEN).UA, eight = exchangerEnds(atEff(0.8), T_GEN).UA;
  return (
    <Card id="exchanger" title="Example 5. How large an exchanger?"
      marks={<>{runMark("eight machines that differ in the temperature of the weak solution behind the exchanger")}{pageMark("heat ratio; logarithmic mean difference and UA; heat of the machine without exchanger = generator heat plus exchanger heat, by the first law")}</>}>
      <Box w={320} maw="100%"><KnobSlider knob={EFF_KNOB} value={raw} used={eff} onChange={setE} showWhy /></Box>
      <ExchangerFigure eff={eff} />
      <Text size="sm">At {f(eff, 1)} the exchanger passes {f(r.Qx)} kW.  The generator pays {f(r.Qg)} kW and the heat ratio is {f(heatRatio(r), 3)}.  The two solutions differ by {f(e.hot)} K at the hot end and {f(e.cold)} K at the cold end, so UA = {f(r.Qx)}/{f(e.mean)} = {g(e.UA)} kW/K.</Text>
      <Grid id="exchanger" mark={f(eff, 1)} head={["effectiveness", "exchanger heat, kW", "generator heat, kW", "cold, kW", "heat ratio", "strong solution out, °C", "UA, kW/K"]}
        rows={[["none", "0", f(heatWithoutExchanger(BASE)), f(BASE.Qe), f(RATIO_WITHOUT, 3), String(T_GEN), "0"], ...EXCHANGER.map((q) => [f(q.eff, 1), f(q.Qx), f(q.Qg), f(q.Qe), f(heatRatio(q), 3), f(q.tCool), g3(exchangerEnds(q, T_GEN).UA)])]} />
      <Text size="sm">Without an exchanger the generator would also pay for the {f(BASE.Qx)} kW of the shipped case: {f(heatWithoutExchanger(BASE))} kW in all, and a heat ratio of {f(RATIO_WITHOUT, 3)}.  Every row of the table gives the same sum of the two heats.  With one coefficient for all, UA measures the surface.  From 0.6 to 0.7 it grows by a factor of {f(seven / six)}, and from 0.7 to 0.8 by {f(eight / seven)}.</Text>
    </Card>
  );
}

// ---- section 6 -------------------------------------------------------------------------------------------

function WallsCard(): JSX.Element {
  const [raw, setT] = useState<number>(GEN_KNOB.def), t = Math.min(98, Math.max(81, Math.round(raw))), r = atGen(t), hot = STOPS.hot, last = atGen(98), line = crystallizesAt(BASE.wStrong);
  return (
    <Card id="walls" title="Example 6. From no vapor to crystals"
      marks={<>{runMark("eighteen machines with the generator from 81 to 98 °C, effectiveness 0.6; the runs at 80 and 99 °C stop")}{runMark("distance to the crystallization line of the liquid behind the exchanger and behind the valve (saltSolutionTables)", SOLUTION_OP)}{refMark(BORYTA)}{pageMark("boiling temperatures read between two points of the curves")}</>}>
      <Box w={320} maw="100%"><KnobSlider knob={GEN_KNOB} value={raw} used={t} onChange={setT} showWhy /></Box>
      <LoopFigure tGen={t} />
      <Text size="sm">Generator at {t} °C: the strong solution holds {f(r.wStrong, 3)} of salt and leaves the exchanger at {f(r.tCool)} °C, {f(r.marginCool)} K above the line.  Behind the valve its liquid is at {f(r.tValve)} °C, {f(r.marginValve)} K above it.  The machine gives {g(r.Qe)} kW of cold at a heat ratio of {f(heatRatio(r), 3)}.</Text>
      <WallsFigure tGen={t} />
      <Text size="sm">The cold wall.  At {f(P_HIGH, 2)} kPa the weak solution boils at {f(T_FIRST_VAPOR)} °C.  At {STOPS.cold.tGen} °C no vapor leaves the generator, and the run stops at the condenser, which receives nothing.  At 81 °C there is a trickle: {g(atGen(81).Qe, 2)} kW of cold.  The generator still pays {g(atGen(81).Qg, 2)} kW, most of it to heat solution that comes back almost unchanged.</Text>
      <Text size="sm">The hot wall.  At 98 °C the strong solution leaves the exchanger at {f(last.tCool)} °C, only {f(margin(last))} K above the line.  At {hot.tGen} °C it would have to leave at {f(hot.t!)} °C, and a solution of that strength crystallizes at {f(hot.tLine!)} °C.  The exit temperature hardly moves between the two.  The line does: with one degree more in the generator it rises by {f(hot.tLine! - crystallizesAt(last.wStrong))} K.</Text>
      <Text size="sm">Could the exchanger alone cause crystals at 90 °C?  That strong solution crystallizes at {f(line)} °C, and the weak solution that cools it enters at {T_ABS} °C.  It cannot get there.  Another limit comes first.  At {f(T_FIRST_VAPOR)} °C the weak solution begins to boil in the exchanger, just above an effectiveness of 0.8.  For {CROSSED.eff} the heat balance would send the strong solution out at {f(CROSSED.tCool)} °C,
        colder than the liquid that cools it.  No exchanger can do that.</Text>
    </Card>
  );
}

// ---- section 7 -------------------------------------------------------------------------------------------

function LossesCard(): JSX.Element {
  const a = loss("absorber"), top = LOSSES.slice(0, 3), lost = LOSSES.reduce((s, l) => s + l.coldLost, 0);
  return (
    <Card id="losses" title="Example 7. The account of the cold"
      marks={<>{runMark("entropy of the streams that enter and leave each device, and the heats")}{pageMark("entropy out minus in minus heat over the temperature of the fluid: generator 90 °C, absorber and condenser 40 °C, evaporator 5 °C; times the cold per unit of entropy")}</>}>
      <LossesFigure />
      <Text size="sm">With {f(BASE.Qg)} kW at 90 °C the reversible machine would give {f(carnotBound(T_GEN), 3)} × {f(BASE.Qg)} = {f(REVERSIBLE_COLD)} kW of cold.  This one gives {f(BASE.Qe)} kW.  The devices make {f(ENTROPY_MADE)} W/K of entropy in all.  Each W/K costs {f(COLD_PER_ENTROPY, 2)} kW of cold, so {f(ENTROPY_MADE)} W/K cost {f(lost)} kW.  And {f(BASE.Qe)} + {f(lost)} = {f(BASE.Qe + lost)} kW: the account closes within {g(Math.abs(REVERSIBLE_COLD - BASE.Qe - lost), 1)} kW.</Text>
      <Text size="sm">The absorber alone makes {f(100 * a.made / ENTROPY_MADE, 0)} % of it, the exchanger {f(100 * loss("exchanger").made / ENTROPY_MADE, 0)} % and the generator {f(100 * loss("generator").made / ENTROPY_MADE, 0)} %; together {f(100 * top.reduce((s, l) => s + l.made, 0) / ENTROPY_MADE, 0)} %.  In the absorber the strong solution arrives at {f(BASE.tValve)} °C and takes up vapor while it cools to 40 °C.
        In the exchanger the two solutions stay {f(exchangerEnds(BASE, T_GEN).cold, 0)} to {f(exchangerEnds(BASE, T_GEN).hot, 0)} K apart.  In the generator heat at 90 °C warms a solution that enters at 70 °C.</Text>
    </Card>
  );
}

// ---- section 8 -------------------------------------------------------------------------------------------

function ChoiceCard(): JSX.Element {
  const a = atGen(85), b = atGen(90), c = atGen(95), room = 20;
  return (
    <Card id="choice" title="Example 8. Six candidates"
      marks={<>{runMark("six of the recorded machines, 1 kg/s of weak solution each")}{pageMark("heat ratio, heat rejected per kW of cold, UA; the smaller of the two distances to the crystallization line")}{refMark(BORYTA)}</>}>
      <Grid id="choice" mark="90 / 0.6" head={["generator, °C / effectiveness", "cold, kW", "heat ratio", "share of the reversible, %", "heat to the cooling water per kW of cold, kW", "distance to crystals, K", "UA of the exchanger, kW/K"]}
        rows={CHOICES.map((q) => [`${q.tGen} / ${f(q.eff, 1)}`, g(q.r.Qe), f(heatRatio(q.r), 3), f(100 * heatRatio(q.r) / carnotBound(q.tGen), 0), f(rejected(q.r), 2), f(margin(q.r)), g3(exchangerEnds(q.r, q.tGen).UA)])} />
      <Text size="sm">From 85 to 90 °C the same solution flow gives {f(b.Qe / a.Qe, 1)} times the cold.  From 90 to 95 °C the cold grows by a factor of {f(c.Qe / b.Qe, 1)}, and the heat ratio gains only {f(100 * (heatRatio(c) / heatRatio(b) - 1), 0)} %.  Water at {T_HOT_WATER} °C cannot hold a generator at 95 °C.  At 90 °C it still has 5 K to drive the heat.</Text>
      <Text size="sm">With the generator at 90 °C and an effectiveness of 0.7, the machine stands {f(T_GEN - T_FIRST_VAPOR)} K from the first wall and {f(margin(atEff(0.7)))} K above the crystallization line, with a heat ratio of {f(heatRatio(atEff(0.7)), 3)}.  The distance is no smaller than with 0.6.  A cooler strong solution flashes less in the valve and stays a little less strong.</Text>
      <Text size="sm">What happens when it stops in a hall at {room} °C?  The strong solution crystallizes at {f(crystallizesAt(BASE.wStrong))} °C and the weak one at {f(crystallizesAt(W_WEAK))} °C.  The first would freeze in the exchanger and the second would not.  Once the strong solution has taken its water back, all of it has the strength of the weak one and stays liquid.</Text>
    </Card>
  );
}

// ---- the problems --------------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const p1 = atGen(95), cold = 1000 * perKg(BASE.Qe) / 1000, mv = 1 - W_WEAK / Number(f(p1.wStrong, 4)), waste = 1000;
  const lineW = [0.6063, 0.625].map((w) => SOLUTION.crystal.find((q) => q.w === w)!), room = 20, wRoom = wAtLine(room), water = Number(f(BASE.wStrong, 4)) / Number(f(wRoom, 4)) - 1;
  const h85 = atGen(85), h98 = atGen(98), K = 273.15;
  const list: { id: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: `The generator runs at 95 °C and the strong solution leaves with ${f(p1.wStrong, 4)} kg of salt per kilogram.  The weak solution has ${W_WEAK}, and each kilogram of vapor gives ${f(cold, 0)} kJ of cold.  Find the circulation ratio and the solution flow for 500 kW of cold.`,
      a: <>The circulation ratio is {f(p1.wStrong, 4)}/({f(p1.wStrong, 4)} − {W_WEAK}) = {f(1 / mv, 2)}.  The cold needs 500/{f(cold, 0)} = {f(500 / cold, 4)} kg/s of vapor, so the pump moves {f(1 / mv, 2)} × {f(500 / cold, 4)} = {f(500 / cold / mv, 2)} kg/s of weak solution.  The recorded machine gives {f(p1.Qe)} kW from 1 kg/s, which is the same ratio.</> },
    { id: "p2", q: `A plant has ${waste} kW of waste heat for a generator at 90 °C.  How much cold can it get without a solution exchanger (heat ratio ${f(RATIO_WITHOUT, 3)}), with an effectiveness of 0.6 (${f(heatRatio(BASE), 3)}) and with 0.8 (${f(heatRatio(atEff(0.8)), 3)})?  How much heat goes to the cooling tower in each case?`,
      a: <>The cold is {f(waste * RATIO_WITHOUT, 0)}, {f(waste * heatRatio(BASE), 0)} and {f(waste * heatRatio(atEff(0.8)), 0)} kW.  The first law sends the sum of heat and cold to the tower: {f(waste * (1 + RATIO_WITHOUT), 0)}, {f(waste * (1 + heatRatio(BASE)), 0)} and {f(waste * (1 + heatRatio(atEff(0.8))), 0)} kW.  The tower grows by {f(100 * ((1 + heatRatio(atEff(0.8))) / (1 + RATIO_WITHOUT) - 1), 0)} % while the cold grows by {f(100 * (heatRatio(atEff(0.8)) / RATIO_WITHOUT - 1), 0)} %.  With a fixed amount of heat, the exchanger is worth cold.</> },
    { id: "p3", q: `Boryta measured that a solution with ${f(100 * lineW[0]!.w, 2)} % of salt begins to crystallize at ${f(lineW[0]!.t, 2)} °C and one with ${f(100 * lineW[1]!.w, 2)} % at ${f(lineW[1]!.t, 2)} °C.  At what temperature does the strong solution of the shipped case (${f(100 * BASE.wStrong, 2)} %) crystallize?  How much water must be added to 1 kg of it so that it stays liquid at ${room} °C, where the line stands at ${f(100 * wRoom, 2)} %?`,
      a: <>On the straight piece between the two points: {f(lineW[0]!.t, 2)} + ({f(100 * BASE.wStrong, 2)} − {f(100 * lineW[0]!.w, 2)})/({f(100 * lineW[1]!.w, 2)} − {f(100 * lineW[0]!.w, 2)}) × ({f(lineW[1]!.t, 2)} − {f(lineW[0]!.t, 2)}) ≈ {f(crystallizesAt(BASE.wStrong))} °C, worked with all the figures of the mass fraction, {f(100 * BASE.wStrong, 4)} %.  For {room} °C the kilogram of solution, with {f(BASE.wStrong, 4)} kg of salt, must grow to {f(BASE.wStrong, 4)}/{f(wRoom, 4)} = {f(1 + water, 3)} kg.  That
        takes {f(1000 * water, 0)} g of water, less than the {f(1000 * BASE.vapor / stream("strongHot").flow, 0)} g of vapor that left with each kilogram of strong solution.</> },
    { id: "p4", q: `Condenser at ${f(T_COND, 0)} °C, evaporator at ${f(T_EVAP, 0)} °C.  Find the heat ratio of the reversible machine for generators at 85 and at 98 °C.  The recorded machines reach ${f(heatRatio(h85), 3)} and ${f(heatRatio(h98), 3)}.  Which one uses its heat better, and why does the ratio of the real machine level off?`,
      a: <>For 85 °C: (1 − {f(T_COND + K)}/{f(85 + K)}) × {f(T_EVAP + K)}/{f(T_COND - T_EVAP)} = {f(carnotBound(85), 3)}; for 98 °C: {f(carnotBound(98), 3)}.  The machines reach {f(100 * heatRatio(h85) / carnotBound(85), 0)} % and {f(100 * heatRatio(h98) / carnotBound(98), 0)} % of their limits, against {f(100 * heatRatio(BASE) / carnotBound(90), 0)} % at 90 °C.  Near the first wall the heat goes into warming solution that yields little vapor.  Far from it most
        of the heat makes vapor, and one kilogram of vapor costs about the same however hot the generator is.  The extra temperature is then lost in larger differences inside the machine.</> },
  ];
  return (
    <Card id="problems" title="Four problems, each with its solution" marks={<>{runMark("strengths, heats and heat ratios of the recorded machines")}{refMark(BORYTA)}{pageMark("each solution shows its working")}</>}>
      {list.map((p, i) => (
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
  ({ id, title: CHILLER_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function AbsorptionChillerTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: CHILLER_TITLE,
    question: CHILLER_OPENING,
    openingNumber: (
      <Text component="div" size="sm" data-opening-number="">
        With the generator at 90 °C and 1 kg/s of solution pumped round, the machine of this chapter takes {g(BASE.Qg)} kW of heat and gives {g(BASE.Qe)} kW of cold at 5 °C.  Its pump draws {f(BASE.W)} W.  The two heats leave through the cooling water; the balance closes within {g(Math.abs(1000 * firstLaw(BASE)), 1)} W. {runMark("the case as shipped")}{pageMark("sum of the four heats and the pump")}
      </Text>
    ),
    steps: CHILLER_STEPS, quiz: CHILLER_QUIZ, limits: CHILLER_LIMITS, predictions: [],
    blocks: [
      section("thirst", 1, bench(<ThirstCard />)),
      section("loop", 2, bench(<LoopCard />)),
      section("salt", 3, bench(<SaltCard />)),
      section("heats", 4, bench(<HeatsCard />)),
      section("exchanger", 5, bench(<ExchangerCard />)),
      section("walls", 6, bench(<WallsCard />)),
      section("losses", 7, bench(<LossesCard />)),
      section("choice", 8, bench(<ChoiceCard />)),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="absorption-chiller" doc={doc} />;
}

export default AbsorptionChillerTool;
