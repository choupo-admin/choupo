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
  LayersOfProtectionTool -- the chapter "Layers of protection" (tool id
  `layers-of-protection`; BACKLOG C1062), handbook form.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Every temperature and every
  instant of the reactor is a native run on copies of batch26 and batch27,
  stored in layersOfProtectionTable.json.  Windows, first-law checks, products
  of probabilities and the saw-tooth are page arithmetic
  (layersOfProtectionFacts.ts).  Frequencies and probabilities are declared.
  The two controls choose recorded runs and declared ladders.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, SegmentedControl, Select, Stack, Table, Text, Title } from "@mantine/core";

import {
  BATCH, BATCH_WINDOW, CAUSE, COMMON_SHARE, DECLARED, DOSED, LADDERS, LATE_PFD, LATE_TEST, REACTION, REGULATOR, REGULATOR_ROWS, REGULATOR_TOTAL, TANK, TARGET, TEST_EVERY, TRIP_PFD, TRIP_RATE,
  averagePairPfd, averagePfd, averagePfdExact, dosed, f, failedBy, firstSlope, foot, g, ladder, leastQuench, operatorFails, quenchBoils, quenchEnd, rateConstant, sci, tripSpare,
} from "./layersOfProtectionFacts.js";
import { ClockFigure, LadderFigure, QuenchFigure, ReactorFigure, SawFigure, SleepFigure, StoriesFigure, WindowFigure, WiringFigure } from "./LayersOfProtectionFigures.js";
import { LAYERS_LIMITS, LAYERS_OPENING, LAYERS_QUIZ, LAYERS_STEPS, LAYERS_TITLE } from "./layersOfProtectionLesson.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const BATCH_CASE = "batch/reactor/batch26_cooling_failure", DOSED_CASE = "batch/reactor/batch27_semibatch_dosing", TANK_CASE = "ctrl/ctrl25_tank_imposed_outflow_step";
const runMark = (of: string, note: string): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: of, commit: "stored results" }} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const declared = (note: string): JSX.Element => <OriginMark of="assumption" note={note} />;
const read = (note: string): JSX.Element => <OriginMark of="reference" note={note} />;
const min = (s: number): string => f(s / 60, s < 1000 ? 1 : 0);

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

const slow = dosed(900), fast = dosed(60), two = dosed(120);

// ---- section 2 --------------------------------------------------------------------------------------------

function DeviationCard(): JSX.Element {
  return (
    <Card id="deviation" title="Example 1. Two lines and the same few words"
      marks={<>{runMark(DOSED_CASE, "normal operation at five dosing rates, no failure")}{declared("the choice of lines and words, and the 16 equal portions")}{pageMark("the hand check of the heat")}</>}>
      <Grid id="hazop" head={["line and word", "cause", "consequence", "what stands in the way"]} rows={[
        ["cooling water, NO flow", "pump stops, valve shut", "the reactor heats itself: sections 3 to 5", "alarm, trip, relief valve"],
        ["cooling water, LESS flow", "dirty jacket, warm water", "less heat removed; the same path, slower", "the loop, then as above"],
        ["feed of B, MORE flow", "portions too close together", `unreacted B from ${f(slow.mostB, 1)} up to ${f(fast.mostB, 1)} mol; the jacket has to remove ${f(slow.duty, 0)} to ${f(fast.duty, 0)} W`, "nothing alarms: the temperature is normal"],
        ["feed of B, NO flow", "empty tank, valve shut", "harmless: without B nothing reacts", "none needed"],
        ["feed of B, OTHER THAN B", "wrong drum connected", "unknown until somebody looks up what the two liquids do", "label and check before connecting"],
      ]} />
      <SawFigure />
      <Text size="sm">Take the third row.  With a portion every 900 s the vessel never holds more than {f(slow.mostB, 3)} mol of unreacted B.  With a portion every 60 s it holds {f(fast.mostB, 2)} mol, {f(fast.mostB / slow.mostB, 0)} times as much.  All of B is {f(REACTION.moles, 0)} mol.</Text>
      <Text size="sm">The heat follows in proportion.  At 330 K the rate constant is {sci(rateConstant(DECLARED.T0), 2)} 1/s.  For the slow dosing that gives {sci(rateConstant(DECLARED.T0), 2)} × {f(slow.mostB, 3)} × 60 000 = {f(rateConstant(DECLARED.T0) * slow.mostB * REACTION.heat, 1)} W, and for the fast one {f(fast.duty, 0)} W.  The fast row is the interesting one of the table.  No instrument reads anything unusual, and the vessel is loaded.</Text>
    </Card>
  );
}

// ---- section 3 --------------------------------------------------------------------------------------------

function ClockCard(): JSX.Element {
  const s = firstSlope(), late = BATCH.failsAt600;
  return (
    <Card id="clock" title={`Example 2. ${f(BATCH_WINDOW, 0)} seconds`}
      marks={<>{runMark(BATCH_CASE, "the cooling lost at time zero, and once more at 600 s")}{declared("alarm at 335 K, trip setting at 340 K")}{pageMark("the first slope by hand, and differences of times")}</>}>
      <ClockFigure />
      <Text size="sm">How fast does it start?  {sci(rateConstant(DECLARED.T0), 2)} × {f(REACTION.moles, 0)} × 60 000/{f(BATCH.heatCapacity, 0)} = {f(s, 4)} K/s.  At this rate the 5 K up to the alarm would take {f((DECLARED.alarm - DECLARED.T0) / s, 0)} s.  The run takes {f(BATCH.alarm, 1)} s, because the reaction speeds up on the way.</Text>
      <Text size="sm">From the alarm to the trip setting pass another {f(BATCH.trip - BATCH.alarm, 0)} s.  The boiling point, {f(BATCH.boilingPoint, 1)} K, comes at {f(BATCH.boils, 0)} s.  So the time between alarm and boiling is {f(BATCH.boils, 1)} − {f(BATCH.alarm, 1)} = {f(BATCH_WINDOW, 0)} s, or {f(BATCH_WINDOW / 60, 1)} minutes.</Text>
      <Text size="sm">The instant of the failure matters too.  If the cooling is lost after 600 s of normal running, {f(late.left, 2)} of the 5 mol of B are left.  The alarm then comes {f(late.alarm, 0)} s after the failure, and the reactor ends at {f(late.end, 1)} K, just below the {f(late.boilingPoint, 1)} K at which that mass would boil.  The most dangerous minute of a batch is the first one.</Text>
    </Card>
  );
}

// ---- section 4 --------------------------------------------------------------------------------------------

function TimeCards(): JSX.Element {
  const [iv, setIv] = useState("900"), d = dosed(Number(iv)), k = slow.lastUsefulPortions, p = slow.peakByPortions, credit = operatorFails(d.window) < 1;
  return (
    <Stack gap="sm">
      <Card id="stories" title="Example 3. The last useful moment"
        marks={<>{runMark(DOSED_CASE, "five times between portions, the feed stopped after every possible number of further portions")}{declared("the failure one second after the third portion; the settings of alarm and trip")}{pageMark("differences of times")}</>}>
        <Box style={{ overflowX: "auto", maxWidth: "100%" }}><SegmentedControl size="xs" aria-label="time between two portions" value={iv} onChange={setIv} data={DOSED.map((q) => ({ value: String(q.interval), label: `${q.interval} s` }))} /></Box>
        <StoriesFigure interval={d.interval} />
        <Text size="sm" data-reading="">With a portion every {d.interval} s the alarm sounds {f(d.alarm, 0)} s after the loss of cooling.  The last useful stop comes {d.deadline} s after it.  The operator has {f(d.window, 0)} s, or {min(d.window)} minutes, and {credit ? "counts as a layer" : "does not count as a layer"}.  The trip acts {f(d.trip, 0)} s after the failure and holds the peak at {f(d.stopOnTrip.peak, 1)} K, {f(d.boilingPoint - d.stopOnTrip.peak, 1)} K below the boiling point.</Text>
        <Text size="sm">Where does the last useful moment come from?  Count the portions that still enter after the failure, here with one every 900 s.  With {k} more the reactor peaks at {f(p[k]!, 1)} K.  With {k + 1} more it reaches {f(p[k + 1]!, 1)} K.  The mass boils at {f(slow.boilingPoint, 1)} K.  So portion number {k + 1} must not enter, and it is due {f(slow.deadline / 60, 0)} minutes after the failure.</Text>
      </Card>
      <Card id="windows" title="Example 4. The same alarm at five speeds"
        marks={<>{runMark(DOSED_CASE, "the runs of Example 3, with the feed stopped 600 s after the alarm and at the trip setting")}{runMark(BATCH_CASE, "the batch of Example 2")}{read("ten and forty minutes: Buncefield Standards Task Group, final report (2007), paragraph 54, quoting a handbook")}</>}>
        <WindowFigure interval={d.interval} />
        <Grid id="windows" mark={`${d.interval} s`} head={["time between portions", "window of the operator, min", "peak if the operator acts after 10 min, K", "boiling point, K", "operator counts", "time left for the trip valve, s"]}
          rows={DOSED.map((q) => [`${q.interval} s`, min(q.window), f(q.stopByOperator.peak, 1), f(q.boilingPoint, 1), operatorFails(q.window) < 1 ? "yes" : "no", f(tripSpare(q), 0)])} />
        <Text size="sm">Read the third column against the fourth.  With a portion every 120 s an operator who needs ten minutes comes too late by a little: {f(two.stopByOperator.peak, 1)} against {f(two.boilingPoint, 1)} K.  With a portion every 60 s all of B is in by then, and the reactor goes to {f(fast.stopByOperator.peak, 1)} K.</Text>
        <Text size="sm">The last column is the clock of the trip.  At 60 s between portions the trip still works, because {fast.stopOnTrip.portions} further portions give a peak of {f(fast.stopOnTrip.peak, 1)} K and the limit is {f(fast.boilingPoint, 1)} K.  But the next portion is due {f(tripSpare(fast), 0)} s later.  A valve that needs a minute to close would miss it.</Text>
      </Card>
    </Stack>
  );
}

// ---- section 5 --------------------------------------------------------------------------------------------

function QuenchCard(): JSX.Element {
  const q = BATCH.quenchOnTrip, by = (at: number): (typeof BATCH.quenchByTime)[number] => BATCH.quenchByTime.find((r) => r.at === at)!, big = BATCH.quenchByAmount.find((r) => r.mol === 30)!;
  return (
    <Card id="quench" title="Example 5. How much cold solvent?"
      marks={<>{runMark(BATCH_CASE, "the batch with a tank of cold solvent, emptied at four instants and in five amounts")}{declared("solvent at 293.15 K; the 15 mol")}{pageMark("the first law by hand")}</>}>
      <QuenchFigure />
      <Text size="sm">Without a quench the batch ends at {f(BATCH.end, 1)} K.  Its heat capacity is {f(BATCH.heatCapacity, 0)} J/K, and 15 mol of solvent add 15 × {REACTION.cpS} = {f(15 * REACTION.cpS, 0)} J/K.  By hand the final temperature is ({f(BATCH.heatCapacity, 0)} × {f(BATCH.end, 1)} + {f(15 * REACTION.cpS, 0)} × {DECLARED.coldSolvent})/({f(BATCH.heatCapacity, 0)} + {f(15 * REACTION.cpS, 0)}) = {f(quenchEnd(15), 1)} K.  The runs give the same.</Text>
      <Grid id="quench-time" head={["15 mol added at", "before, K", "B left, mol", "just after, K", "final, K"]} rows={[60, 120, 240].map((t) => [`${t} s`, f(by(t).before, 1), f(by(t).left, 2), f(by(t).mixed, 1), f(by(t).end, 1)])} />
      <Text size="sm">On the real clock the trip opens the valve at 340 K, {f(BATCH.trip, 0)} s after the failure.  The mass would boil at {f(BATCH.boils, 0)} s.  The peak is {f(q.peak, 1)} K, and the diluted mass boils at {f(quenchBoils(15), 1)} K.  In time and large enough.</Text>
      <Text size="sm">With 5 mol the end would be {f(quenchEnd(5), 1)} K against a boiling point of {f(quenchBoils(5), 1)} K.  That tank is useless.  With 10 mol the margin is {f(quenchBoils(10) - quenchEnd(10), 1)} K, less than the error of many thermometers.  With 30 mol the reactor stands at {f(big.end, 1)} K after 50 minutes, and {f(big.leftAtEnd, 2)} mol of B are still waiting in it.</Text>
    </Card>
  );
}

// ---- section 6 --------------------------------------------------------------------------------------------

function WiringCard(): JSX.Element {
  const both = TRIP_PFD ** 2, common = COMMON_SHARE * TRIP_PFD;
  return (
    <Card id="wiring" title="Example 6. Two trips, and what they share"
      marks={<>{declared("each trip fails once in a hundred demands; one failure in ten is common to both")}{pageMark("products of the two")}{runMark(DOSED_CASE, "the run in which nothing stops the feed")}</>}>
      <WiringFigure />
      <Text size="sm">On the left nothing acts before the relief valve.  The run is then the one in which nobody stops the feed.  With a portion every 900 s it goes past {f(slow.boilingPoint, 0)} K after {f(slow.boils / 3600, 1)} hours, although every device was installed.</Text>
      <Text size="sm">Would a second trip help?  Say that a trip fails {g(TRIP_PFD)} of the times it is needed.  Two trips that share nothing would both fail about {g(TRIP_PFD)} × {g(TRIP_PFD)} = {sci(both)} of the times.  Now let one failure in ten hit both, for example a power line or the same wrong setting typed twice.  That part alone gives {g(COMMON_SHARE)} × {g(TRIP_PFD)} = {sci(common)}, ten times more.  The second trip bought a factor of about ten and not of a hundred.  What the two share decides.</Text>
    </Card>
  );
}

// ---- section 7 --------------------------------------------------------------------------------------------

function RegulatorCard(): JSX.Element {
  const sum = REGULATOR_ROWS.reduce((s, v) => s + v, 0), m = REGULATOR.modifiers.reduce((s, v) => s * v, 1);
  return (
    <Card id="regulator" title="Example 7. A tank that is overfilled, from the regulator's report"
      marks={<>{read("Buncefield Standards Task Group, final report (2007), Appendix 1; the report calls its numbers an illustration")}{pageMark("the products and the sum, worked again")}</>}>
      <Text size="sm">A gasoline tank is filled once a week.  Too much goes in, vapor drifts away and finds a flame.  How often?  The report names three causes and two layers.  The first layer is the level gauge with its alarms and the operator.  The second is a separate high-level alarm with the operator.</Text>
      <Grid id="regulator" head={["cause", "times per year", "× gauge alarms", "× separate alarm", "per year"]}
        rows={REGULATOR.causes.map((c, i) => [c.name, g(c.f), c.gauge < 1 ? g(c.gauge) : "no credit", g(REGULATOR.highAlarm), sci(REGULATOR_ROWS[i]!)])} />
      <Text size="sm">Look at the last row.  When the gauge itself is the cause, its alarms get no credit.  This is section 6 at work.  The {g(REGULATOR.highAlarm)} of the separate alarm joins two ways to fail: the device ({g(REGULATOR.alarm)}), or a good device and an operator who does not respond ({g(1 - REGULATOR.alarm)} × {g(REGULATOR.operator)}).</Text>
      <Text size="sm">The three rows add to {sci(sum)} per year.  The report then multiplies by four chances that belong to what happens outside the tank: nobody notices ({REGULATOR.modifiers[0]}), the vapor finds a flame ({REGULATOR.modifiers[1]}), people are near ({REGULATOR.modifiers[2]}), and somebody is killed ({REGULATOR.modifiers[3]}).  Their product is {g(m, 2)}.  The result is {sci(REGULATOR_TOTAL, 2)} per year.  The report prints {sci(REGULATOR.printed)} and compares it with its criterion of {sci(REGULATOR.criterion)}.</Text>
    </Card>
  );
}

function LadderCard(): JSX.Element {
  const [id, setId] = useState("slow"), l = ladder(id), v = foot(l), ratio = v / TARGET;
  const verdict = Math.abs(Math.log10(ratio)) < 0.02 ? "exactly on the target, with nothing to spare" : ratio < 1 ? `${f(1 / ratio, 0)} times below the target` : `${f(ratio, 0)} times above the target`;
  return (
    <Card id="ladder" title="Example 8. The reactor's own ladder"
      marks={<>{declared("every frequency and probability is illustrative")}{read("ordinary control system: not better than 10⁻⁵ per hour; operator: 0.1 typical, 0.01 best (page of the UK regulator on control systems)")}{runMark(DOSED_CASE, "the windows and the peaks that decide the credits")}</>}>
      <Select size="xs" label="how the reactor is run, and what is wrong with it" allowDeselect={false} w={320} maw="100%" value={id} onChange={(q) => q && setId(q)} data={LADDERS.filter((q) => q.id !== "untested").map((q) => ({ value: q.id, label: q.label }))} />
      <LadderFigure of={l} />
      <Grid id="rungs" head={["layer", "fails", "why"]} rows={l.rungs.map((r) => [r.name, r.pfd < 1 ? g(r.pfd) : "always (1)", r.why])} />
      <Text size="sm" data-reading="">{g(CAUSE)} × {l.rungs.map((r) => g(r.pfd)).join(" × ")} = {sci(v)} per year, {verdict}.</Text>
      <Text size="sm">The credit of the operator is not a free choice.  It follows from the window of Example 4: 0.1 where at least ten minutes are there, 1 where they are not.  Even with two hours the chapter does not claim more than 0.1.  The feed trip and the quench get {g(TRIP_PFD)} only where the runs show that they hold the mass below its boiling point.</Text>
      <Text size="sm">Compare the two batches.  With only the trip on the feed the batch ends at {sci(foot(ladder("batch-feed-trip")))} per year.  The quench brings it to {sci(foot(ladder("batch")))}.  Both have a trip of the same quality.  One of them acts on the wrong thing.</Text>
    </Card>
  );
}

// ---- section 8 --------------------------------------------------------------------------------------------

function SleepCard(): JSX.Element {
  const T = [0.5, TEST_EVERY, LATE_TEST], floatRate = (2 * REGULATOR.alarm) / 0.5;
  return (
    <Card id="sleep" title="Example 9. Testing once a year, or once in five"
      marks={<>{declared(`${g(TRIP_RATE)} unseen failures per year`)}{pageMark("half of rate times interval, and the same without the approximation")}{read("the bands: US Defense Nuclear Facilities Safety Board, letter of 5 May 2011, Table 1; the float switch: the report of Example 7")}</>}>
      <SleepFigure />
      <Grid id="tests" head={["test every", "rate × interval/2", "without the approximation"]} rows={T.map((t) => [t === 0.5 ? "6 months" : t === 1 ? "year" : `${t} years`, g(averagePfd(TRIP_RATE, t)), f(averagePfdExact(TRIP_RATE, t), 4)])} />
      <Text size="sm">Tested every year, the trip fails {g(TRIP_RATE)} × 1/2 = {g(averagePfd(TRIP_RATE, 1))} of the times.  This is the number in the ladder.  Tested every five years it fails {g(LATE_PFD)} of the times, and the ladder of the slow dosing ends at {sci(foot(ladder("untested")))} and not at {sci(foot(ladder("slow")))} per year.  Never tested, the chance that it is dead after ten years is {f(100 * failedBy(TRIP_RATE, 10), 0)} %.</Text>
      <Text size="sm">Two such trips without a common cause, both tested every year, fail together ({g(TRIP_RATE)} × 1)²/3 = {sci(averagePairPfd(TRIP_RATE, 1))} of the times.  Example 6 multiplied the averages and found {sci(TRIP_PFD ** 2)}.  The product is too low, because both trips are at their worst on the same day, just before the test.</Text>
      <Grid id="levels" head={["safety integrity level", "average probability of failure on demand"]} rows={[["1", "0.1 to 0.01"], ["2", "0.01 to 0.001"], ["3", "0.001 to 0.0001"]]} />
      <Text size="sm">The trip of the ladder stands on the border between level 1 and level 2.  The float switch in the regulator&apos;s example fails {g(REGULATOR.alarm)} of the times with a test every six months.  Turned around, the formula gives 2 × {g(REGULATOR.alarm)}/0.5 = {g(floatRate)} unseen failures per year, about one in {f(1 / floatRate, 0)} years.</Text>
    </Card>
  );
}

// ---- section 9 --------------------------------------------------------------------------------------------

function AnswerCard(): JSX.Element {
  const order = ["slow", "fast", "batch", "batch-feed-trip", "small-relief", "shared", "untested"].map(ladder);
  return (
    <Card id="answer" title="Example 10. The same devices, a thousand times apart"
      marks={<>{declared("every frequency and probability is illustrative")}{pageMark("the products of section 7")}</>}>
      <Grid id="answer" head={["how it is run", "operator", "trip or quench", "relief valve", "per year", "against the target"]}
        rows={order.map((l) => { const v = foot(l), q = v / TARGET; return [l.label, ...l.rungs.map((r) => (r.pfd < 1 ? g(r.pfd) : "1")), sci(v), Math.abs(Math.log10(q)) < 0.02 ? "on it" : q < 1 ? `${f(1 / q, 0)} × below` : `${f(q, 0)} × above`]; })} />
      <Text size="sm">Every row starts from {g(CAUSE)} per year and has four devices on the drawing.  The best row and the worst are a factor of {f(foot(ladder("shared")) / foot(ladder("slow")), 0)} apart.  In the worst rows somebody has bought every device and put a 1 in the table all the same.</Text>
      <Text size="sm">Is the first row good enough?  It uses {f(100 * foot(ladder("slow")) / TARGET, 0)} % of the target for a single scenario.  Loss of cooling is one of many, and the others need their share.</Text>
    </Card>
  );
}

// ---- the problems --------------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const m = dosed(225), before = m.deadline - 225 - m.alarm, need = leastQuench(5), rate = 0.03, every = (2 * 0.01) / rate, pair = averagePairPfd(rate, 1), shared = COMMON_SHARE * averagePfd(rate, 1), left = TANK.overflow - TANK.alarm;
  const list: { id: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: `With a portion every 225 s the alarm comes ${f(m.alarm, 0)} s after the loss of cooling, and the last useful stop ${m.deadline} s after it.  Is the operator a layer?  Where does the ladder end?  What changes with a portion every 120 s?`,
      a: <>The window is {m.deadline} − {f(m.alarm, 0)} = {f(m.window, 0)} s, or {f(m.window / 60, 0)} min.  That is more than ten minutes and less than forty, so the operator counts with 0.1.  The ladder ends at 0.1 × 0.1 × 0.01 × 0.01 = {sci(1e-6)} per year.  One detail asks for care: at the last useful stop the peak is {f(m.peakByPortions[m.lastUsefulPortions]!, 1)} K, only {f(m.boilingPoint - m.peakByPortions[m.lastUsefulPortions]!, 1)} K below the boiling point.  Stopping one portion earlier leaves {f(before / 60, 0)} min, and the answer stands.  At 120 s the window is {f(two.window / 60, 1)} min.  The operator does not count, and the ladder ends at {sci(1e-5)}.</> },
    { id: "p2", q: `A small tank is ${f(TANK.height, 1)} m high.  Its level stands at ${f(TANK.start, 2)} m when the inflow suddenly doubles while a pump keeps the outflow constant.  The level passes ${f(TANK.alarmLevel, 1)} m after ${f(TANK.alarm, 1)} s, and the tank runs over after ${TANK.overflow} s.  Can an alarm at ${f(TANK.alarmLevel, 1)} m with an operator be credited?  Where would the alarm have to stand for ten minutes?`,
      a: <>From the alarm to the overflow there are {f(TANK.overflow, 1)} − {f(TANK.alarm, 1)} = {f(left, 0)} s, less than two minutes.  The operator gets no credit.  The level rises about {f((1000 * (TANK.height - TANK.alarmLevel)) / left, 2)} mm in a second, so ten minutes need {f((600 * (TANK.height - TANK.alarmLevel)) / left, 2)} m of free height above the alarm.  The whole tank has {f(TANK.height, 1)} m.  No setting helps.  What can work is a trip on a level switch of its own that closes the inflow, or a larger tank.  {runMark(TANK_CASE, "the inflow of ethanol raised at 600 s until the tank overflows")}</> },
    { id: "p3", q: `Find the least amount of solvent at ${DECLARED.coldSolvent} K that leaves the quenched batch 5 K below its boiling point.  The diluted mass boils at ${f(quenchBoils(10), 1)} K with 10 mol, at ${f(quenchBoils(11), 1)} K with 11 mol and at ${f(quenchBoils(12), 1)} K with 12 mol.`,
      a: <>The first law gives {f(quenchEnd(10), 1)} K for 10 mol, {f(quenchEnd(11), 1)} K for 11 mol and {f(quenchEnd(12), 1)} K for 12 mol.  The margins are {f(quenchBoils(10) - quenchEnd(10), 1)}, {f(quenchBoils(11) - quenchEnd(11), 1)} and {f(quenchBoils(12) - quenchEnd(12), 1)} K.  The 5 K lie between 11 and 12 mol; a straight line between them gives {f(need, 1)} mol.  Each further mole lowers the final temperature by about 2 K and raises the boiling point by about 0.3 K.  The chapter&apos;s 15 mol leave {f(quenchBoils(15) - quenchEnd(15), 0)} K.</> },
    { id: "p4", q: `A trip has ${g(rate)} unseen failures per year.  How often must it be tested to reach a probability of failure on demand of 0.01?  Two such trips are installed in parallel and tested once a year, and one failure in ten hits both.  What is their probability of failure, and what should be improved first?`,
      a: <>From λτ/2 = 0.01 follows τ = 2 × 0.01/{g(rate)} = {f(every, 2)} years, or {f(12 * every, 0)} months.  For the pair the independent part is ({g(rate)} × 1)²/3 = {sci(pair)} and the common part 0.1 × {g(rate)} × 1/2 = {sci(shared)}.  Together they make {sci(pair + shared)}.  The common part is {f(shared / pair, 0)} times larger.  A third trip would hardly change it.  Two different makes of valve, or tests on different days, would.</> },
  ];
  return (
    <Card id="problems" title="Four problems, each with its solution" marks={<>{runMark(DOSED_CASE, "times and peaks at 225 and 120 s between portions")}{declared("the trip of Problem 4")}{pageMark("each solution shows its working")}</>}>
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
  ({ id, title: LAYERS_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function LayersOfProtectionTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: LAYERS_TITLE,
    question: LAYERS_OPENING,
    openingNumber: (
      <Text component="div" size="sm" data-opening-number="">
        On the reactor of this chapter the answer depends on how it is run and wired.  With slow dosing the operator has {f(slow.window / 60, 0)} minutes after the alarm, and with everything in the vessel from the start {f(BATCH_WINDOW / 60, 1)} minutes.  The same four protections leave a frequency of {sci(foot(ladder("slow")))} per year in one case and {sci(foot(ladder("shared")))} in another. {runMark(DOSED_CASE, "times after the loss of cooling")}{declared("frequencies and probabilities")}{pageMark("their products")}
      </Text>
    ),
    steps: LAYERS_STEPS, quiz: LAYERS_QUIZ, limits: LAYERS_LIMITS, predictions: [],
    blocks: [
      section("four", 1, bench(<ReactorFigure />)),
      section("deviation", 2, bench(<DeviationCard />)),
      section("clock", 3, bench(<ClockCard />)),
      section("in-time", 4, bench(<TimeCards />)),
      section("large-enough", 5, bench(<QuenchCard />)),
      section("independent", 6, bench(<WiringCard />)),
      section("arithmetic", 7, bench(<RegulatorCard />), bench(<LadderCard />)),
      section("sleeps", 8, bench(<SleepCard />)),
      section("last", 9, bench(<AnswerCard />)),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="layers-of-protection" doc={doc} />;
}

export default LayersOfProtectionTool;
