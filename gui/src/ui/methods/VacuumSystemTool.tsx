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
  VacuumSystemTool -- the chapter "The vacuum system of a column" (tool id
  `vacuum-system`; BACKLOG C777), handbook form.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Streams, condensers, ejectors,
  compressors and the prices are native runs and records, stored in
  vacuumSystemTable.json.  The saturation formula, the hole, the pressure rise,
  water balances, the liquid ring pump and money are page arithmetic
  (vacuumSystemFacts.ts).  DECLARED, and marked where they are used: the leak,
  the three efficiencies of a stage, those of the pumps, the hours of a year.
\*---------------------------------------------------------------------------*/

import { Box, SegmentedControl, Stack, Table, Text, Title } from "@mantine/core";
import { useState } from "react";

import {
  AIR, ATM, BEST_DEEP, BEST_SPLIT, CASE, COST, DEEP, EQUAL, EQUAL_DEEP, HAND, LEAKS, LEAK_WARM, MW, PROPS, PUMP, P_COL, R, SPLIT, STEAM, STREAM, TRAINS, VENT, WARM, XYLENE,
  carried, condensable, deep, f, k, kept, leak, leakFrom, leg, loadOf, money, perLoad, psat, rise, split, vent, ventCost, volume, waterPressure, yearly,
} from "./vacuumSystemFacts.js";
import { HoleFigure, LadderFigure, LeakFigure, LoadFigure, MACHINES, MoneyFigure, SetFigure, SplitFigure, StageFigure, TrainsFigure, VentFigure } from "./VacuumSystemFigures.js";
import { SAME, VACUUM_LIMITS, VACUUM_OPENING, VACUUM_QUIZ, VACUUM_STEPS, VACUUM_TITLE } from "./vacuumSystemLesson.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const HEAD = "steady/hydraulics/vacuum01_column_head_two_stage", DEEPER = "steady/hydraulics/vacuum02_deep_vacuum_three_stage";
const runMark = (of: string, note: string): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: of, commit: "stored results" }} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const declared = (note: string): JSX.Element => <OriginMark of="assumption" note={note} />;
const read = (note: string): JSX.Element => <OriginMark of="reference" note={note} />;
const LEAK = declared(`the leak of ${f(AIR.kg, 2)} kg/h`), STAGES = declared("efficiencies of 0.95, 0.85 and 0.75 in every ejector stage"), PRICES = declared(`prices of the catalogue, ${COST.hours} hours in a year`);
const bar = (p: number, d = 2): string => f(p / 1e5, d);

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

const Knob = ({ name, value, data, set, show = String }: { name: string; value: number; data: readonly number[]; set: (v: number) => void; show?: (v: number) => string }): JSX.Element => (
  <Box><Text size="xs">{name}</Text>
    <Box style={{ overflowX: "auto", maxWidth: "100%" }}><SegmentedControl size="xs" aria-label={name} styles={data.length > 6 ? { label: { padding: "4px 2px", fontSize: 11 } } : undefined} value={String(value)} data={data.map((v) => ({ value: String(v), label: show(v) }))} onChange={(v) => set(Number(v))} /></Box>
  </Box>
);

// ---- section 1 -------------------------------------------------------------------------------------------

const SetBench = (): JSX.Element => <Box><Box>{runMark(HEAD, "every flow and pressure of the set")}{LEAK}{STAGES}</Box><SetFigure /></Box>;

function FlowCard(): JSX.Element {
  const o = STREAM.overhead, l = STREAM.load;
  return (
    <Card id="flow" title="Example 1. The same gas in kilograms and in cubic meters" marks={<>{runMark(HEAD, "flows, temperatures and pressures")}{pageMark("volumes of a perfect gas")}</>}>
      <Text size="sm">At the column head: {f(o.kmol, 2)} kmol/h at {f(o.t, 1)} K and {k(o.p, 5)} Pa.  The volume is {f(o.kmol, 2)} × 1000 × 8.314 × {f(o.t, 1)}/{k(o.p, 5)} = {k(volume(o.kmol, o.t, o.p), 3)} m³/h.</Text>
      <Text size="sm">At the first ejector: {f(l.kmol, 4)} kmol/h at {f(l.t, 0)} K and the same pressure.  The volume is {f(l.kmol, 4)} × 1000 × 8.314 × {f(l.t, 0)}/{k(l.p, 5)} = {f(volume(l.kmol, l.t, l.p), 1)} m³/h, {k(volume(o.kmol, o.t, o.p) / volume(l.kmol, l.t, l.p), 2)} times less.</Text>
      <Text size="sm">In kilograms: {k(o.kg, 4)} leave the column in an hour, {k(STREAM.distillate.kg, 4)} condense in the main condenser and {f(STREAM.ventLiquid.kg, 1)} in the vent condenser.  What remains is {k(o.kg, 4)} − {k(STREAM.distillate.kg, 4)} − {f(STREAM.ventLiquid.kg, 1)} = {f(l.kg, 1)} kg/h.  Of these, {f(AIR.kg, 1)} are the air that leaked in.</Text>
      <Text size="sm">The main condenser takes {k(CASE.duty.mainCondenser, 4)} kW away.  The other three together take {f(CASE.duty.ventCondenser + CASE.duty.interCondenser + CASE.duty.afterCondenser, 0)}.</Text>
    </Card>
  );
}

// ---- section 2 ---------------------------------------------------------------------------------------------

function LeakCard(): JSX.Element {
  const d = Math.sqrt(4 * HAND.holeMm2 / Math.PI), step = 50, r = HAND.risePaPerS * 0.6;
  return (
    <Card id="hole" title="Example 2. How small a hole, and how fast a rise" marks={<>{LEAK}{pageMark("the choked hole and the closed vessel")}</>}>
      <HoleFigure />
      <Text size="sm">The hole: {f(AIR.kg, 2)}/{f(HAND.kghPerMm2, 3)} = {f(HAND.holeMm2, 1)} mm².  One round hole of that area is {f(d, 1)} mm wide.  A gap of 0.1 mm at a gasket does the same over {f(HAND.holeMm2 / 0.1, 0)} mm of its length.  A column has many meters of gasket.</Text>
      <Text size="sm">The test: {f(AIR.kg, 2)} kg/h of air is {f(AIR.kmol, 3)} kmol/h, or {f(AIR.kmol / 3.6, 4)} mol/s.  In {HAND.volume} m³ at 293 K the pressure rises by {f(AIR.kmol / 3.6, 4)} × 8.314 × 293.15/{HAND.volume} = {f(HAND.risePaPerS, 2)} Pa each second.  That is {f(r, 1)} mbar in a minute, and {step} mbar take {f(step / r, 1)} minutes.</Text>
      <Text size="sm">If the gauge rises faster than a straight line at the start and then slows down, liquid is evaporating in the column.  Drain it and test again.  A leak gives a straight line.</Text>
    </Card>
  );
}

// ---- sections 3 and 4 ----------------------------------------------------------------------------------------

function SaturationCard({ t }: { t: number }): JSX.Element {
  const a = vent(303), b = vent(316), hand = (p: number): JSX.Element => <>{k(p, 4)}/({k(P_COL, 5)} − {k(p, 4)}) = {f(carried(p), carried(p) > 2 ? 2 : 3)}</>;
  return (
    <Card id="saturation" title="Example 3. The load from one vapor pressure" marks={<>{runMark(HEAD, "with the gas at six temperatures; vapor pressures from the same package")}{LEAK}{pageMark("the saturation formula, and p-xylene")}</>}>
      <LoadFigure t={t} />
      <Text size="sm">At 303 K water has a vapor pressure of {k(psat(303), 4)} Pa.  Each mole of air carries {hand(psat(303))} moles of water.  The air is {f(AIR.kmol, 3)} kmol/h, so the water is {f(AIR.kmol, 3)} × {f(carried(psat(303)), 3)} × {f(MW, 1)} = {f(AIR.kmol * carried(psat(303)) * MW, 2)} kg/h.  With the air it makes {f(loadOf(AIR.kg, psat(303) / P_COL).kg, 1)} kg/h, and the run gives {f(a.load, 1)}.</Text>
      <Text size="sm">At 316 K it is {hand(b.water * P_COL)} moles, {f(b.load - AIR.kg, 1)} kg/h of water and a load of {f(b.load, 1)}.</Text>
      <Text size="sm">Now p-xylene at 303 K, with {k(PROPS.psatXylene303, 4)} Pa.  Each mole of air carries {hand(PROPS.psatXylene303)}.  That is {f(XYLENE.kmol, 4)} kmol/h, times {f(PROPS.xyleneMolarMass, 1)} g/mol: {f(XYLENE.kg, 1)} kg/h.  Fewer moles than water, and more kilograms.  No run stands behind this line.</Text>
    </Card>
  );
}

function VentCard({ t, setT }: { t: number; setT: (v: number) => void }): JSX.Element {
  const r = vent(t), a = vent(316), b = vent(303), s = (q: typeof r): number => q.steam1 + q.steam2, chilled = (q: typeof r): boolean => q.ventUtility === "chilledWater";
  return (
    <Card id="vent" title="Example 4. What a colder vent buys" marks={<>{runMark(HEAD, "with the gas at six temperatures; the utility of each condenser is the engine's own choice")}{LEAK}{STAGES}{PRICES}{pageMark("the sums in EUR")}</>}>
      <Knob name="temperature of the gas at the suction, K" value={t} data={VENT.map((q) => q.t)} set={setT} />
      <VentFigure t={t} />
      <Text size="sm" data-reading="">At {t} K the load is {f(r.load, 1)} kg/h, or {f(r.m3h, 0)} m³/h.  The ejectors use {f(r.steam1, 1)} + {f(r.steam2, 1)} = {f(s(r), 1)} kg/h of steam.  {r.ventKW > 0 ? `The vent condenser takes ${f(r.ventKW, 1)} kW to ${chilled(r) ? "chilled" : "cooling"} water.` : "The vent condenser is absent."}  Energy costs {f(ventCost(r), 2)} EUR/h.</Text>
      <Grid id="vent" mark={String(t)} head={["gas at the suction, K", "load, kg/h", "steam, kg/h", "vent condenser, kW", "cooled with", "steam, EUR/h", "cooling, EUR/h", "together, EUR/h"]} rows={VENT.map((q) => [String(q.t), f(q.load, 1), f(s(q), 1), f(q.ventKW, 1), q.ventKW === 0 ? "none" : chilled(q) ? "chilled water" : "cooling water", f(s(q) * COST.eurPerKgSteam, 3), f(q.coolEurh, 3), f(ventCost(q), 3)])} />
      <Text size="sm">From 316 to 303 K the steam falls by {f(s(a), 1)} − {f(s(b), 1)} = {f(s(a) - s(b), 1)} kg/h.  A tonne of steam costs {f(1000 * COST.eurPerKgSteam, 3)} EUR, so this is worth {f((s(a) - s(b)) * COST.eurPerKgSteam, 2)} EUR/h.  The cooling grows by {f(b.coolEurh - a.coolEurh, 2)} EUR/h.  The balance is {f(ventCost(a) - ventCost(b), 2)} EUR/h, or {k(yearly(ventCost(a) - ventCost(b)), 3)} EUR in a year, before the condenser is paid for.</Text>
      <Text size="sm">Cooling water does most of it alone.  At 313 K the saving is already {f(ventCost(a) - ventCost(vent(313)), 2)} EUR/h.</Text>
    </Card>
  );
}

// ---- section 5 -------------------------------------------------------------------------------------------------

function StageCard(): JSX.Element {
  const o = TRAINS.one;
  return (
    <Card id="stage" title="Example 5. One stage, from the load to the steam" marks={<>{runMark(HEAD, "its load sent through a single stage, to 15 outlet pressures and with two other steam pressures")}{STAGES}{read("the handbook's 90 percent and its limit of 10, for mixing at constant area")}{pageMark("the ratios")}</>}>
      <StageFigure />
      <Text size="sm">The entrainment ratio of the stage that reaches the atmosphere is {f(STREAM.load.kg, 1)}/{f(o.total, 1)} = {f(STREAM.load.kg / o.total, 3)}.  Turned over, that is {f(perLoad(o.total), 2)} kg of steam for each kilogram of load.  The compression ratio is {k(ATM, 6)}/{k(P_COL, 5)} = {f(ATM / P_COL, 1)}.</Text>
      <Text size="sm">With no load the stage would reach {k(o.pZero[0]!, 4)} Pa.  It works at {k(ATM, 6)}/{k(o.pZero[0]!, 4)} = {f(100 * o.share[0]!, 0)} % of that.</Text>
      <Text size="sm">The pressure of the steam matters as well.  The table gives the steam for one stage and for the two stages of the next section.</Text>
      <Grid id="steam" head={["steam at", "one stage, kg/h", "two stages, kg/h"]} rows={STEAM.map((r) => [`${f(r.p / 1e5, 0)} bar, ${f(r.t, 0)} K`, r.one === null ? "not run" : f(r.one, 1), f(r.two, 1)])} />
    </Card>
  );
}

// ---- section 6 ---------------------------------------------------------------------------------------------------

function InterCard(): JSX.Element {
  const S = STREAM, inW = S.motive1.kg, w0 = S.load.kmol * S.load.water * MW, keep = S.vent.kmol * S.vent.water * MW, cw = CASE.utilities.interCondenser.kgs, q = CASE.duty.interCondenser;
  return (
    <Card id="inter" title="Example 6. The water around the intercondenser" marks={<>{runMark(HEAD, "streams, duty and cooling water; five arrangements of stages on its load")}{STAGES}{pageMark("the water balance and the height of the leg")}</>}>
      <TrainsFigure />
      <Text size="sm">Water that comes in: {f(inW, 2)} kg/h of steam and {f(w0, 2)} that the air brought.  Water that goes on: the vent leaves at 313 K and {bar(37000)} bar, so {k(psat(313), 4)}/{k(S.vent.p, 5)} = {f(S.vent.water, 3)} of its moles are water, or {f(keep, 2)} kg/h.  The rest is liquid: {f(inW, 2)} + {f(w0, 2)} − {f(keep, 2)} = {f(inW + w0 - keep, 2)} kg/h.  The run gives {f(S.condensate1.kg, 2)}.</Text>
      <Text size="sm">The condenser takes {f(q, 1)} kW away.  The engine gives it {f(cw, 3)} kg/s of cooling water, {f(q / cw, 1)} kJ for each kilogram, which warms the water by about 10 K.</Text>
      <Text size="sm">The leg: ({k(ATM, 6)} − {k(37000, 5)})/({f(PROPS.rhoWater313, 0)} × 9.81) = {f(leg(37000), 1)} m.  For a condenser at {bar(P_COL)} bar it would be {f(leg(P_COL), 1)} m.  That is why these condensers stand high in the structure.</Text>
      <Grid id="trains" head={["arrangement", "steam of each stage, kg/h", "together, kg/h", "kg of steam per kg of load"]} rows={([["one stage", "one"], ["two, nothing between", "twoBare"], ["two, condenser between", "two"], ["three, nothing between", "threeBare"], ["three, two condensers", "three"]] as const).map(([n, key]) => [n, TRAINS[key].steam.map((s) => f(s, 1)).join(" + "), f(TRAINS[key].total, 1), f(perLoad(TRAINS[key].total), 1)])} />
      <Text size="sm">All of it {SAME}.</Text>
    </Card>
  );
}

// ---- section 7 -----------------------------------------------------------------------------------------------------

function SplitCard(): JSX.Element {
  const [p, setP] = useState(37000), [cooled, setCooled] = useState(true), r = split(p, cooled), bare = split(p, false), pw = waterPressure(split(p).steam1, p), s12 = split(12000);
  return (
    <Card id="split" title="Example 7. The pressure between two stages" marks={<>{runMark(HEAD, "its load at ten pressures between the stages, with and without the intercondenser")}{STAGES}{pageMark("the partial pressure of the water and what it can leave behind")}</>}>
      <Knob name="pressure between the stages, bar" value={p} data={SPLIT.map((q) => q.p)} set={setP} show={(v) => bar(v)} />
      <Box><Text size="xs">between the stages</Text><SegmentedControl size="xs" aria-label="between the stages" value={cooled ? "yes" : "no"} data={[{ value: "yes", label: "condenser" }, { value: "no", label: "nothing" }]} onChange={(v) => setCooled(v === "yes")} /></Box>
      <SplitFigure p={p} cooled={cooled} />
      <Text size="sm" data-reading="">At {bar(p)} bar the stages use {f(r.steam1, 1)} + {f(r.steam2, 1)} = {f(r.total, 1)} kg/h{cooled ? `, and the condenser takes ${f(r.condensed!, 1)} kg/h of water out.  With nothing between the stages it would be ${f(bare.total, 1)}.` : ".  Nothing is condensed, and the second stage lifts it all."}  The water in the gas of the first stage has {k(pw, 3)} Pa, {pw > psat(313) ? "above" : "below"} the {k(psat(313), 4)} Pa at which it condenses at 313 K.</Text>
      <Text size="sm">Check the lowest pressure by hand.  At {bar(12000)} bar the first stage adds {f(s12.steam1 / MW, 3)} kmol/h of steam to {f(STREAM.load.kmol * STREAM.load.water, 3)} of water and {f(AIR.kmol, 3)} of air.  Water is {f(waterPressure(s12.steam1, 12000) / 12000, 2)} of the moles, so it has {f(waterPressure(s12.steam1, 12000) / 12000, 2)} × {k(12000, 5)} = {k(waterPressure(s12.steam1, 12000), 3)} Pa.  That is less than {k(psat(313), 4)}.  Nothing condenses, and the {f(s12.kW!, 2)} kW of the run only cool the gas.</Text>
      <Text size="sm">Equal ratios: √({k(P_COL, 5)} × {k(ATM, 6)}) = {k(EQUAL, 4)} Pa.  The best of the ten runs is at {k(BEST_SPLIT.p, 5)}.  At {bar(30000)} bar the set needs {f(split(30000).total - BEST_SPLIT.total, 1)} kg/h more than there.</Text>
    </Card>
  );
}

// ---- section 8 --------------------------------------------------------------------------------------------------------

function DeepCard(): JSX.Element {
  const two = deep(20000), b = BEST_DEEP, low = deep(10000, 32000), w = low.steam[0]! / MW;
  return (
    <Card id="deep" title="Example 8. Why the equal split fails at 20 mbar" marks={<>{runMark(DEEPER, "and copies with other pressures between the stages")}{LEAK}{STAGES}{pageMark("the equal split and the partial pressure")}</>}>
      <LadderFigure />
      <Text size="sm">The whole ratio is {k(ATM, 6)}/2000 = {f(ATM / 2000, 1)}.  Three equal ratios are its cube root, {f((ATM / 2000) ** (1 / 3), 2)}.  The first stage would deliver at 2000 × {f((ATM / 2000) ** (1 / 3), 2)} = {k(EQUAL_DEEP, 3)} Pa.  Water at 313 K has {k(psat(313), 4)} Pa.  The condenser would need a gas of {f(100 * psat(313) / EQUAL_DEEP, 0)} % steam to start.</Text>
      <Text size="sm">At {k(10000, 5)} Pa, the lowest first pressure that was run, the first stage adds {f(w, 3)} kmol/h of steam to {f(AIR.kmol, 3)} of air.  The water has {f(w / (w + AIR.kmol), 2)} × {k(10000, 5)} = {k(w / (w + AIR.kmol) * 10000, 3)} Pa.  Just too little: nothing condenses.</Text>
      <Text size="sm">At {k(b.pressures[0]!, 5)} Pa the same condenser takes out {f(b.condensed[0]!, 1)} kg/h of water and {f(b.duty[0]!, 1)} kW.  The set needs {b.steam.map((s) => f(s, 1)).join(" + ")} = {f(b.total, 1)} kg/h, {f(100 * (1 - b.total / two.total), 0)} % less than two stages.</Text>
      <Grid id="deep" mark={b.pressures.map((q) => bar(q)).join(" and ")} head={["pressures between the stages, bar", "steam of each stage, kg/h", "together, kg/h", "first condenser takes out, kg/h", "first condenser, kW"]} rows={DEEP.map((r) => [r.pressures.map((q) => bar(q)).join(" and ") + (r.pressures.length === 1 ? ", two stages" : ""), r.steam.map((s) => f(s, 1)).join(" + "), f(r.total, 1), f(r.condensed[0]!, 1), f(r.duty[0]!, 1)])} />
    </Card>
  );
}

// ---- section 9 ----------------------------------------------------------------------------------------------------------

function OffCard(): JSX.Element {
  const [air, setAir] = useState(2), r = leak(air), a = leak(1), b = leak(2);
  return (
    <Card id="off" title="Example 9. The same set with another leak" marks={<>{runMark(HEAD, "its steam flows held; the pressure of the column found by trial until the second stage reaches the atmosphere")}{declared("constant efficiencies: a balance, not the curve of an ejector")}{pageMark("the comparisons")}</>}>
      <Knob name="leak, times the declared one" value={air} data={LEAKS.map((q) => q.air)} set={setAir} />
      <LeakFigure air={air} />
      <Text size="sm" data-reading="">With {air} times the declared leak, {f(air * AIR.kg, 1)} kg/h of air, the balance closes at {k(r.p, 4)} Pa in the column and {k(r.mid, 4)} Pa between the stages.  The suction load is {f(r.load, 1)} kg/h.  Water boils at {f(r.boils, 1)} K.</Text>
      <Grid id="off" mark={String(air)} head={["leak", "column, Pa", "between the stages, Pa", "suction load, kg/h", "water boils at, K"]} rows={[...LEAKS.map((q) => [String(q.air), k(q.p, 4), k(q.mid, 4), f(q.load, 1), f(q.boils, 1)]), ["1, vent gas at 308 K", k(LEAK_WARM.p, 4), k(LEAK_WARM.mid, 4), f(LEAK_WARM.load, 1), f(LEAK_WARM.boils, 1)]]} />
      <Text size="sm">Twice the leak: the pressure is {f(b.p / a.p, 1)} times higher and the top is {f(b.boils - a.boils, 0)} K hotter.  The load has grown much less than the air.  At {k(b.p, 4)} Pa a mole of air carries {f(carried(psat(303), b.p), 2)} moles of water, at {k(a.p, 4)} Pa it was {f(carried(psat(303), a.p), 2)}.</Text>
      <Text size="sm">With the vent gas five degrees warmer the pressure rises by {f(100 * (LEAK_WARM.p / a.p - 1), 0)} %.</Text>
    </Card>
  );
}

// ---- section 10 -----------------------------------------------------------------------------------------------------------

function PumpCard(): JSX.Element {
  const n = STREAM.load.kmol / 3.6, two = PUMP.two, uses = (key: string): string => { const r = money(key) as { steam?: number; shaftKW?: number; drawnKW?: number }; return r.steam !== undefined ? `${f(r.steam, 1)} kg/h of steam` : `${f(r.shaftKW!, 2)} kW at the shaft, ${f(r.drawnKW!, 2)} drawn`; };
  return (
    <Card id="pump" title="Example 10. Five machines on one line" marks={<>{runMark(HEAD, "its load through a compressor of the engine, and through the ejector sets")}{declared("0.40 of the isothermal work for the liquid ring, 0.70 for the dry pump, 0.95 for the motors")}{PRICES}{pageMark("the least work, the liquid ring pump and the cost")}</>}>
      <MoneyFigure />
      <Text size="sm">The least work: {f(n, 4)} mol/s × 8.314 × 303 × ln({k(ATM, 6)}/{k(P_COL, 5)}) = {k(1000 * HAND.isothermalKW, 3)} W.  The liquid ring pump needs {f(HAND.isothermalKW, 3)}/0.40 = {f(HAND.isothermalKW / HAND.etaRing, 2)} kW.</Text>
      <Text size="sm">The dry pump compresses without cooling.  The engine gives {f(PUMP.one.kW, 2)} kW and {f(PUMP.one.tOut, 0)} K at the outlet.  Two sections with a cooler between them take {f(two.kW[0]!, 2)} + {f(two.kW[1]!, 2)} = {f(two.kW[0]! + two.kW[1]!, 2)} kW and stay at {f(two.tOut[0]!, 0)} and {f(two.tOut[1]!, 0)} K.  The cooler then condenses {f(two.liquid, 1)} kg/h of water, which must be drained before the second section.</Text>
      <Grid id="money" head={["machine", "consumes", "energy, EUR/h", "cooling water, EUR/h", "EUR per year"]} rows={MACHINES.map((m) => { const r = money(m.key); return [m.name, uses(m.key), f(r.energyEurh, 3), r.coolEurh > 0 ? f(r.coolEurh, 3) : "none", k(r.eury, 3)]; })} />
      <Text size="sm">Energy only, no capital.  The vent condenser stands before all five and is left out: it adds {f(CASE.utilities.ventCondenser.eurh, 2)} EUR/h to each.  With it the two-stage set costs {f(money("two").eurh, 2)} + {f(CASE.utilities.ventCondenser.eurh, 2)} = {f(money("two").eurh + CASE.utilities.ventCondenser.eurh, 2)} EUR/h, the number of Example 4 at 303 K.</Text>
    </Card>
  );
}

// ---- problems ---------------------------------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const y308 = psat(308) / P_COL, a = loadOf(5, y308), t2 = leakFrom(300 / 60, 45), low = split(25000), high = split(40000), s = (q: { total: number }): number => q.total * COST.eurPerKgSteam, w15 = split(15000), w20 = split(20000), d10 = deep(10000, 32000), saves = money("two").eury - money("dry").eury;
  const list: { id: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: `The leak is 5 kg/h and the vent condenser cools the gas to 308 K, where water has ${k(psat(308), 4)} Pa.  The column stays at ${bar(P_COL)} bar.  Find the suction load in kg/h and in m³/h.`,
      a: <>The air is 5/{f(1000 * HAND.airMolarMass, 2)} = {f(a.air, 4)} kmol/h.  Each mole carries {k(psat(308), 4)}/({k(P_COL, 5)} − {k(psat(308), 4)}) = {f(carried(psat(308)), 3)} moles of water, so the water is {f(a.water, 4)} kmol/h, or {f(a.water * MW, 2)} kg/h.  The load is {f(a.kg, 2)} kg/h.  Its volume is {f(a.kmol, 4)} × 1000 × 8.314 × 308/{k(P_COL, 5)} = {f(volume(a.kmol, 308, P_COL), 0)} m³/h.  Half the air of the case, and still two thirds of its volume, because the gas is five degrees warmer.</> },
    { id: "p2", q: "A column with 45 m³ of gas is closed at 293 K.  The pressure rises by 3 mbar each minute, in a straight line.  How large is the leak?  How fast would the same leak raise the pressure in 30 m³?",
      a: <>3 mbar in a minute is 5 Pa/s.  The moles are 5 × 45/(8.314 × 293.15) = {f(5 * 45 / (R * HAND.t0), 4)} mol/s.  Times {f(1000 * HAND.airMolarMass, 2)} g/mol and 3600 s: {f(t2, 1)} kg/h.  In 30 m³ the rise would be {f(rise(t2, 30), 1)} Pa/s, or {f(rise(t2, 30) * 0.6, 1)} mbar each minute.</> },
    { id: "p3", q: `Two stages with a condenser between them can work at ${bar(25000)} or at ${bar(40000)} bar.  Read the steam in Example 7 and find the yearly cost of steam of each.  What does the lower pressure offer in return?`,
      a: <>{f(low.total, 1)} and {f(high.total, 1)} kg/h.  At {f(1000 * COST.eurPerKgSteam, 3)} EUR per tonne and {COST.hours} hours: {k(yearly(s(low)), 4)} and {k(yearly(s(high)), 4)} EUR, a difference of {k(yearly(s(low) - s(high)), 3)}.  In return the condenser is smaller: {f(low.kW!, 1)} kW instead of {f(high.kW!, 1)}.</> },
    { id: "p4", q: `In summer the condensers cool the gas only to 318 K, where water has ${k(psat(318), 4)} Pa.  At which of the pressures ${bar(12000)}, ${bar(15000)} and ${bar(20000)} bar between the stages does the intercondenser still work?  Use the steam of the first stage from the runs at 313 K.`,
      a: <>Compare the partial pressure of the water with {k(psat(318), 4)} Pa.  At {bar(12000)} bar it is {k(waterPressure(split(12000).steam1, 12000), 3)}: nothing condenses, as before, and a run at 318 K confirms it with {f(WARM.condensed, 0)} kg/h.  At {bar(15000)} bar it is {k(waterPressure(w15.steam1, 15000), 4)}, only a little above.  The air keeps {f(kept(psat(318), 15000), 3)} kmol/h of water, and {f(condensable(w15.steam1, psat(318), 15000), 1)} kg/h condense where {f(w15.condensed!, 1)} did at 313 K.  At {bar(20000)} bar {f(condensable(w20.steam1, psat(318), 20000), 1)} kg/h still condense, against {f(w20.condensed!, 1)}.  A set designed near the lower limit loses its condenser in summer.</> },
    { id: "p5", q: "A column at 20 mbar gets three stages.  Choose the two pressures between them from the table of Example 8, and give the reason for the first.",
      a: <>{BEST_DEEP.pressures.map((q) => bar(q)).join(" and ")} bar, with {f(BEST_DEEP.total, 1)} kg/h, the least of the runs.  At {bar(BEST_DEEP.pressures[0]!)} bar the first condenser takes out {f(BEST_DEEP.condensed[0]!, 1)} kg/h of the {f(BEST_DEEP.steam[0]!, 1)} that the first stage used.  At {bar(10000)} bar it takes out {f(d10.condensed[0]!, 0)}, the second stage has to lift all the steam, and the set uses {f(d10.total, 1)} kg/h.  A pair between two rows may be a little better.  It was not run.</> },
    { id: "p6", q: "A plant wants to replace the two-stage set of the case with a dry pump of efficiency 0.70.  What does it save in energy each year?  Name two reasons to keep the ejectors.",
      a: <>{k(money("two").eury, 4)} − {k(money("dry").eury, 4)} = {k(saves, 3)} EUR in a year, before the pump and its maintenance are paid for.  Reasons to keep the ejectors: the vapor is wet or corrosive and would attack the rotors; the plant has steam to spare, and then its price is not the one used here; a stop of the pump would stop the column.</> },
  ];
  return (
    <Card id="problems" title="Six problems, each with its solution" marks={<>{runMark(HEAD, "Problems 3, 4 and 6")}{runMark(DEEPER, "Problem 5")}{PRICES}{pageMark("each solution shows its working")}</>}>
      {list.map((p, i) => (
        <Box key={p.id} data-problem={p.id}>
          <Text size="sm"><b>{i + 1}.</b> {p.q}</Text>
          <details><summary style={{ cursor: "pointer" }}><Text span size="sm">Worked solution</Text></summary><Text component="div" size="sm" mt={4}>{p.a}</Text></details>
        </Box>
      ))}
    </Card>
  );
}

// ---- the chapter ----------------------------------------------------------------------------------------------

const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
  ({ id, title: VACUUM_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function VacuumSystemTool(): JSX.Element {
  const [t, setT] = useState(303);
  const doc: LessonDoc = {
    form: "handbook",
    title: VACUUM_TITLE,
    question: VACUUM_OPENING,
    openingNumber: (
      <Text component="div" size="sm" data-opening-number="">
        Of {k(STREAM.overhead.kg, 4)} kg/h of vapor, {f(STREAM.load.kg, 1)} kg/h reach the first ejector.  Two stages with a condenser between them take that to the atmosphere with {f(CASE.steam, 1)} kg/h of steam, {f(CASE.perLoad, 1)} kg for each kilogram.  One stage would need {f(TRAINS.one.total, 0)} in the same balance. {runMark(HEAD, "the column head and its set")}{LEAK}{STAGES}
      </Text>
    ),
    steps: VACUUM_STEPS, quiz: VACUUM_QUIZ, limits: VACUUM_LIMITS, predictions: [],
    blocks: [
      section("what-is-left", 1, bench(<SetBench />), bench(<FlowCard />)),
      section("leak", 2, bench(<LeakCard />)),
      section("saturated-air", 3, bench(<SaturationCard t={t} />)),
      section("vent", 4, bench(<VentCard t={t} setT={setT} />)),
      section("one-stage", 5, bench(<StageCard />)),
      section("two-stages", 6, bench(<InterCard />)),
      section("between", 7, bench(<SplitCard />)),
      section("deep-vacuum", 8, bench(<DeepCard />)),
      section("off-design", 9, bench(<OffCard />)),
      section("pump", 10, bench(<PumpCard />)),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="vacuum-system" doc={doc} />;
}

export default VacuumSystemTool;
