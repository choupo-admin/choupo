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
  PlantHistorianTool -- the chapter "Plant historian" (tool id
  `plant-historian`; BACKLOG C132), handbook form, after `fault-diagnosis`.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The tank, its two loops and the
  two "other stories" are native runs stored in plantHistorianTable.json.  The
  noise, the meter errors and the gaps are the recorder's.  The balances, their
  windows and bands, and every hand result are page arithmetic.

  THE READER ANSWERS FIRST.  A solution is in the page from the start, in its
  place in the text, and not displayed (`Hidden`): it opens with a right answer,
  on request, or with the switch "show all answers".  On paper everything is
  displayed, and so it is for whoever reads the markup.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Button, Group, Radio, SegmentedControl, Slider, Stack, Switch, Table, Text, Title } from "@mantine/core";

import {
  AGITATOR, ALARMS, BALANCE, BALANCES, BAND, CP, DAILY_UA, DAYS, ENDS, EVENTS, EVENT_IDS, HOLDUP, MANUAL, PLANT, RECORD, RIVALS, ROLLED, RUNS, SCAN_DAYS, SIGMA, STORE, TAGS, TAG_IDS, TRUTH, VALVE, WINDOWS,
  answer, causeRight, endOf, energyOf, f, g, giveUp, hoursFor, judge, leaves, massOf, meanOf, moveCursor, needed, pointAt, showAll, timeRight, told, uaOf, useAll, useAnswer, useDay, useOpen, wattsPerKelvin,
  type EventId,
} from "./plantHistorianFacts.js";
import {
  AgitatorFigure, AlarmFigure, CalibrationFigure, LoadFigure, ManualFigure, ResidualFigure, TAG_COLOR, TAG_PANELS, TankDrawing, ThermometerFigure, TrendFigure, VIEWS, ValveFigure, WallFigure, type ViewId, type WallLine,
} from "./PlantHistorianFigures.js";
import {
  PLANT_HISTORIAN_LIMITS, PLANT_HISTORIAN_OPENING, PLANT_HISTORIAN_QUESTIONS, PLANT_HISTORIAN_QUIZ, PLANT_HISTORIAN_STEPS, PLANT_HISTORIAN_TITLE,
} from "./plantHistorianLesson.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { LessonStepView, TexText, type LessonStep } from "./lessonStep.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const runMark = (note: string): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: "ctrl/ctrl21_tank_level_control", commit: "stored results" }} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const declared = (note: string): JSX.Element => <OriginMark of="assumption" note={note} />;
/** A large number with a thin space before its last three digits. */
const big = (v: number, n: number): string => (v < 1e4 ? g(v, n) : g(v, n).replace(/\d{3}$/, "\u202f$&"));
const P = ({ children }: { children: React.ReactNode }): JSX.Element => <Text size="sm">{children}</Text>;

/** `quiet`: the title is no heading, so the contents list of the page does not name what is still folded away. */
function Card({ id, title, marks, quiet = false, children }: { id: string; title: string; marks?: React.ReactNode; quiet?: boolean; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id}>
      {quiet ? <Text fw={700} size="sm">{title}</Text> : <Title order={5}>{title}</Title>}
      {marks ? <Box>{marks}</Box> : null}
      <Stack gap={8} mt={6}>{children}</Stack>
    </Box>
  );
}
interface GridRow { cells: readonly string[]; hidden?: boolean }
function Grid({ id, head, rows }: { id: string; head: readonly string[]; rows: readonly (readonly string[] | GridRow)[] }): JSX.Element {
  return (
    <Box style={{ overflowX: "auto", maxWidth: "100%" }}>
      <Table withTableBorder withColumnBorders fz="xs" data-table={id}>
        <Table.Thead><Table.Tr>{head.map((h) => <Table.Th key={h}>{h}</Table.Th>)}</Table.Tr></Table.Thead>
        <Table.Tbody>{rows.map((r) => { const row: GridRow = "cells" in r ? r : { cells: r }; return (
          <Table.Tr key={row.cells[0]} data-row={row.cells[0]} className={row.hidden ? "historian-row" : undefined} style={row.hidden ? { display: "none" } : undefined}>{row.cells.map((c, i) => <Table.Td key={head[i]}>{c}</Table.Td>)}</Table.Tr>); })}</Table.Tbody>
      </Table>
    </Box>
  );
}

/** In the page and in its place, displayed only when `open`; always displayed on paper. */
const Hidden = ({ open, id, children }: { open: boolean; id: string; children: React.ReactNode }): JSX.Element =>
  <Box data-solution={id} className={open ? undefined : "historian-solution"} style={open ? undefined : { display: "none" }}>{children}</Box>;
const PRINT = "@media print{.historian-solution{display:block !important}.historian-row{display:table-row !important}.historian-desk{display:none !important}}";

// ---- the cursor and what it reads ------------------------------------------------------------------------------------

const day = (d: number): string => f(d, 2);

function CursorBar(): JSX.Element {
  const d = useDay();
  return (
    <Box className="historian-desk" px={4} data-cursor-bar="">
      <Text size="xs" fw={600}>Time cursor: day {day(d)}</Text>
      <Slider size="sm" min={0} max={DAYS} step={1 / 48} value={d} onChange={moveCursor} label={null} thumbLabel="time cursor, days" marks={[0, 7, 14].map((v) => ({ value: v }))} />
    </Box>
  );
}

function Readout(): JSX.Element {
  const d = useDay(), i = pointAt(d), open = EVENT_IDS.map((e) => [e, useOpen(e)] as const), known = open.some(([e, o]) => o && d > EVENTS[e].from && d <= EVENTS[e].to);
  const cell = (key: string, head: string, sub: string, value: string, color?: string): JSX.Element => (
    <Box key={key} data-read={key} style={{ minWidth: 0 }}><Text size="xs" fw={700} c={color ? undefined : "dimmed"} style={color ? { color } : undefined}>{head}</Text><Text size="xs" c="dimmed">{sub}</Text><Text size="sm">{value}</Text></Box>);
  return (
    <Box data-readout="" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(104px, 1fr))", gap: "6px 10px" }}>
      {TAG_IDS.map((k) => { const v = RECORD[k][i], t = TAGS[k]; return cell(k, t.tag, t.name, v == null ? "gap" : `${f(v, t.digits)} ${t.unit}`, TAG_COLOR[k]); })}
      {BALANCES.map((b) => { const v = ROLLED[b][i], s = BALANCE[b]; return cell(b, s.name, `last ${s.hours} h; ordinary ${f(BAND[b][0], s.digits)} to ${f(BAND[b][1], s.digits)}`, v == null ? "window not full" : `${f(v, s.digits)} ${s.unit}`); })}
      {known ? <>{cell("trueT", "the water itself", "on no panel", `${f(TRUTH.T[i]!, 2)} K`)}{cell("trueUA", "the wall itself", "on no panel", `${f(TRUTH.UA[i]!, 0)} W/K`)}</> : null}
    </Box>
  );
}

const ShowAll = (): JSX.Element => <Switch className="historian-desk" size="xs" label="show all answers" checked={useAll()} onChange={(e) => showAll(e.currentTarget.checked)} />;

const BIG = "Fourteen days, one time axis, one cursor.  Click on the figure or move the slider.  Broken red lines: the limits of the alarm, 1 K on each side of the setpoint.  A line breaks where an instrument was silent.";

// ---- a question: look, answer, then read -----------------------------------------------------------------------------------

function QuestionCard({ id, view: first, children }: { id: EventId; view: ViewId; children: React.ReactNode }): JSX.Element {
  const [view, setView] = useState<ViewId>(first), a = useAnswer(id), open = useOpen(id), d = useDay(), q = PLANT_HISTORIAN_QUESTIONS[id], e = EVENTS[id];
  const tOk = timeRight(id, a), cOk = causeRight(id, a), hours = e.tolerance < 1 ? `${f(24 * e.tolerance, 0)} h` : "a day";
  return (
    <Card id={`question-${id}`} title={`Question ${id}`} marks={<>{runMark("the chained runs of the tank; noise, meter errors and gaps added afterwards")}{pageMark("the three balances over their windows")}</>}>
      <P>{q.ask}</P>
      <Box className="historian-desk" style={{ overflowX: "auto", maxWidth: "100%" }}><SegmentedControl size="xs" aria-label={`lines shown for question ${id}`} value={view} onChange={(v) => setView(v as ViewId)}
        data={[{ value: "temperatures", label: "temperatures" }, { value: "flows", label: "flows, duty, level" }, { value: "balances", label: "balances" }]} /></Box>
      <TrendFigure id={`trend-${id}`} panels={VIEWS[view]} caption={view === "balances" ? "The three balances on the axis of the big figure, each at the end of its window.  Gray: the baseline of the first days." : "Three panels of the big figure, with the same cursor."} />
      <CursorBar />
      <Readout />
      <Box p="xs" className="historian-desk" style={{ ...CARD, background: "var(--mantine-color-default-hover)" }} data-answer-desk={id}>
        <Stack gap={8}>
          <Group gap="sm">
            <Button size="xs" variant="light" onClick={() => answer(id, { when: d })}>It begins at the cursor, day {day(d)}</Button>
            <Text size="sm">{a.when === null ? "No day chosen yet." : `Chosen: day ${day(a.when)}.`}</Text>
          </Group>
          <Radio.Group value={a.why === null ? null : String(a.why)} onChange={(v) => answer(id, { why: Number(v) })} aria-label={`cause for question ${id}`}>
            <Stack gap={4}>{q.causes.map((c, i) => <Radio key={c.name} size="xs" value={String(i)} label={c.name} />)}</Stack>
          </Radio.Group>
          <Group gap="sm">
            <Button size="xs" disabled={a.when === null || a.why === null} onClick={() => judge(id)}>Check the answer</Button>
            {a.checked && !open ? <Button size="xs" variant="default" onClick={() => giveUp(id)}>Open the solution</Button> : null}
            <ShowAll />
          </Group>
          {a.checked ? (
            <Box data-verdict={id} aria-live="polite">
              <P><b>{tOk ? "The day is right" : "The day is not right"}</b>{tOk ? ` (within ${hours}).` : `: ${q.day}`}</P>
              <P><b>{cOk ? "The cause is right." : "The cause does not fit."}</b>{cOk ? "" : ` ${q.causes[a.why!]!.but}`}</P>
            </Box>
          ) : null}
        </Stack>
      </Box>
      <Hidden open={open} id={id}>
        <Stack gap={8} mt={4}>
          <Text size="sm" fw={700} data-solution-head={id}>Solution {id}.  {q.causes[e.correct]!.name}  From day {day(e.from)} to day {day(e.to)}.</Text>
          {children}
        </Stack>
      </Hidden>
    </Card>
  );
}

// ---- sections 1 and 2 --------------------------------------------------------------------------------------------------------

function RecordCard(): JSX.Element {
  return (
    <Card id="record" title="The fourteen days" marks={<>{runMark(`${RUNS} runs joined end to end, one scan every 300 s`)}{declared("noise, three meter errors and two gaps, added after the runs with a fixed seed")}{pageMark("the balances in the readout")}</>}>
      <TrendFigure id="record" panels={TAG_PANELS} caption={BIG} />
      <CursorBar />
      <Readout />
      <P>The first line of each entry is the tag, as the historian writes it.  The second line says what it is.  The last three entries are not tags.  They are computed from the tags, and sections 3 and 4 explain them.</P>
      <Group gap="sm"><ShowAll /><Text size="xs" c="dimmed">for reading the chapter without playing; every solution then stands in its place in the text</Text></Group>
    </Card>
  );
}

function NormalCard(): JSX.Element {
  const n = ENDS.normal, c = wattsPerKelvin(20);
  return (
    <Card id="normal" title="Example 1. What is normal, and how fast is this tank?" marks={<>{runMark("the extremes of the first day and a quarter")}{pageMark("the time constant")}</>}>
      <P>Between day 0 and day 1.25 the tank stays between {f(n.TT[0]!, 1)} and {f(n.TT[1]!, 1)} K.  The order of the controller moves between {f(n.OP[0]!, 0)} and {f(n.OP[1]!, 0)} K.  Both go up and down once a day.  A value of 398 K is normal at night and strange in the afternoon.</P>
      <P>How quickly can the tank change?  It holds {g(HOLDUP / 1000, 3)} kmol of water, and at {f(PLANT.cp, 1)} J/(mol K) this stores {f(STORE / 1000, 1)} MJ for each kelvin.  Two streams of heat pull it back when it is 1 K off: the flow of 20 mol/s carries 20 × {f(PLANT.cp, 1)} = {f(c, 0)} W, and the wall {f(PLANT.UA, 0)} W.  The <TexText text="{@time-constant|time constant}" /> is {f(STORE / 1000, 1)} × 10⁶/{f(c + PLANT.UA, 0)} = {big(hoursFor(20) * 3600, 3)} s, or {f(hoursFor(20), 1)} h.</P>
      <P>So nothing real happens to this temperature within a minute.  A reading that jumps between two scans is noise, or the instrument itself.</P>
    </Card>
  );
}

function LoadCard(): JSX.Element {
  const n = WINDOWS.normal, l = WINDOWS.load;
  return (
    <Card id="load" title="Example 2. Twelve kelvins that the panel does not mention" marks={<>{runMark("the flow raised from 20 to 24 mol/s on day 1.25; means over whole days")}{pageMark("the duty by hand")}</>}>
      <LoadFigure />
      <P>A fifth more water needs a fifth more heat.  The duty was {f(n.Q, 1)} kW, so {f(1.2 * n.Q, 1)} kW are expected, and the run gives {f(l.Q, 1)}.  The wall passes {f(PLANT.UA / 1000, 0)} kW for each kelvin, so the jacket has to be about {f(0.2 * n.Q, 0)} K hotter.</P>
      <P>That is what the order does.  It climbs from {f(n.OP, 1)} to {f(l.OP, 1)} K.  The tank leaves its setpoint by {f(PLANT.setpoint - ENDS.load.TT[0]!, 1)} K at most, for a few hours.  Somebody who watches TT-101 has missed the change.</P>
    </Card>
  );
}

// ---- section 3 and question A -----------------------------------------------------------------------------------------------------

function SolutionA(): JSX.Element {
  const dT = meanOf("TI100", 1.5, 2.5) - meanOf("TI100", 3, 4), hand = (wattsPerKelvin(24) * 6) / 1000, Q = meanOf("Q", 3, 4) - meanOf("Q", 1.5, 2.5), J = meanOf("TI102", 3, 4) - meanOf("TI102", 1.5, 2.5);
  return (
    <>
      <P>A cold spell.  TI-100 drops by {f(dT, 0)} K and keeps its daily rhythm at the lower level.  The cause is visible, so the method can be tested on it: does the colder feed explain the whole move of the jacket?</P>
      <CalibrationFigure />
      <Card id="calibrate" quiet title="Example 3. Does the size fit?" marks={<>{runMark("day 3 to 4 against day 1.5 to 2.5, means of the record")}{pageMark("the extra duty and the extra jacket temperature")}</>}>
        <P>Each second 24 mol of water arrive, and each needs 6 K more: 24 × {f(PLANT.cp, 1)} × 6 = {big(1000 * hand, 4)} W, or {f(hand, 1)} kW.  To push this through a wall of {f(PLANT.UA, 0)} W/K the jacket has to be {f(hand, 1)} K hotter.</P>
        <P>The record says {f(Q, 1)} kW and {f(J, 1)} K.  The balance explains all of it.  Nothing else changed on that day.</P>
        <P>In the figure the jacket moves through more than {f(Math.floor((ENDS.feed.Tj[1]! - ENDS.normal.Tj[0]!) / 10) * 10, 0)} K in these days.  The conductance stays between {f(BAND.ua[0], 0)} and {f(BAND.ua[1], 0)} W/K, a band of 1 %.  A change of load does not touch it.  This is what makes it a good witness.</P>
      </Card>
      <P>The alarm rang twice here, for a few minutes each: once when the cold water came, and once when it went.  The controller needs some time to follow a step.</P>
    </>
  );
}

// ---- section 4 -------------------------------------------------------------------------------------------------------------------------

function WindowCard(): JSX.Element {
  const two = SIGMA.TT * Math.SQRT2, fake = (1000 * STORE * two) / 300 / 1000;
  return (
    <Card id="window" title="Example 4. Six kilowatts from nowhere" marks={<>{runMark("one ordinary day, scan by scan")}{declared(`noise of ${SIGMA.TT} K in TT-101`)}{pageMark("the term of the stored heat, for one scan and for one day")}</>}>
      <ResidualFigure />
      <P>TT-101 scatters by {SIGMA.TT} K.  The difference of two readings scatters by √2 times as much, {f(two, 2)} K.  The balance multiplies this by {f(STORE / 1000, 1)} MJ/K and divides it by 300 s: {f(fake, 0)} kW, a tenth of the whole duty.  Nothing of it is real.</P>
      <P>Over 24 h the same {f(two, 2)} K are divided by 86 400 s.  That leaves {f((1000 * STORE * two) / 86400 / 1000, 2)} kW.  This is why the line of the second plot stays within a few tenths of a kilowatt.</P>
    </Card>
  );
}

function BaselineCard(): JSX.Element {
  const Q = meanOf("Q", 0.25, 1.25), F = meanOf("F100", 0.25, 1.25), dT = meanOf("TT", 0.25, 1.25) - meanOf("TI100", 0.25, 1.25);
  return (
    <Card id="baseline" title="Example 5. A heat capacity that belongs to the meters" marks={<>{runMark("the first ordinary day of the record")}{declared("the duty meter reads 1.5 % high, the feed meter 0.8 % low, the outflow meter 0.5 % high")}{pageMark("the heat capacity that closes the balance; the three bands")}</>}>
      <P>On the first ordinary day the meters show {f(Q, 2)} kW, {f(F, 2)} mol/s and a rise of {f(dT, 2)} K.  The heat capacity that closes this balance is {big(1000 * Q, 4)}/({f(F, 2)} × {f(dT, 2)}) = {f(CP, 1)} J/(mol K).  The water of the runs has {f(PLANT.cp, 1)}.  The difference of {f(100 * (CP / PLANT.cp - 1), 1)} % is the error of the two meters together.</P>
      <P>The balances of this chapter use {f(CP, 1)}.  That is no better knowledge of water.  It makes the residual zero on a day that was in order, so that a later departure means that something has changed.</P>
      <Grid id="bands" head={["balance", "window, h", "lowest", "highest", "unit"]} rows={BALANCES.map((b) => [BALANCE[b].name, String(BALANCE[b].hours), f(BAND[b][0], BALANCE[b].digits), f(BAND[b][1], BALANCE[b].digits), BALANCE[b].unit])} />
      <P>These are the baselines, taken from the first four days.  In the questions a balance counts as changed when it stands outside its band by more than the width of the band.</P>
    </Card>
  );
}

// ---- section 5 and question B ------------------------------------------------------------------------------------------------------------

/** page: straight line through the conductances of days 6 and 8 (centers 5.5 and 7.5), and the day on which it meets the need. */
export function wallLine(need: number): WallLine { const slope = (DAILY_UA[7]! - DAILY_UA[5]!) / 2, at = DAILY_UA[5]!; return { slope, at, from: 5.5, need, day: 5.5 + (need - at) / slope }; }

const SAME_PAIR: LessonStep = { n: 0, title: "The same pair elsewhere", body: "The same two suspects, scale and a wrong thermometer, meet at an exchanger that no controller looks after.  There the measured temperatures give them away.  Here the loop hides both, and only the duty tells them apart.",
  leadsTo: { tool: "fault-diagnosis", toolLabel: "Fault detection and diagnosis", stepTitle: "Heat exchanger: fouling and thermometer shift", body: "That section compares the two duties of an exchanger for either fault." } };

function SolutionB(): JSX.Element {
  const r = told("wall"), Q = meanOf("Q", 7.5, 8.5), Q2 = meanOf("Q", 7.5, 8.5, r), need = needed(Q), w = wallLine(need), now = ROLLED.ua[pointAt(8.5)]!, left = (now - need) / -w.slope, cold = (need * 43) / 40, W = WINDOWS.wallLate, V = RIVALS.wall.window;
  return (
    <>
      <P>Scale.  The conductance falls from {f(PLANT.UA, 0)} to {f(ENDS.wall.end.UA, 0)} W/K in four days, and the controller pays for it with a hotter jacket.  The record shows it from day {day(leaves("ua", 4.5)!)} on, {f(24 * (leaves("ua", 4.5)! - EVENTS.B.from), 0)} h after it began.  The maintenance team cleaned the wall on day 8.5; that was the visit left out of the logbook.</P>
      <P>But a second story fits the jacket just as well.  Suppose the thermometer of the tank drifts low.  The controller holds the reading, so the water gets hotter and hotter, and the jacket with it.  This story was run too, with a drift that gives almost the same jacket.</P>
      <WallFigure line={w} />
      <Grid id="wall" head={["days 7.5 to 8.5", "TT-101, K", "TI-102, K", "QI-103, kW", "energy residual, kW", "the water itself, K"]} rows={[
        ["the record", f(meanOf("TT", 7.5, 8.5), 1), f(meanOf("TI102", 7.5, 8.5), 1), f(Q, 1), f(energyOf(7.5, 8.5), 1), f(W.T, 1)],
        ["the thermometer drifts low", f(meanOf("TT", 7.5, 8.5, r), 1), f(meanOf("TI102", 7.5, 8.5, r), 1), f(Q2, 1), f(energyOf(7.5, 8.5, r), 1), f(V.T, 1)]]} />
      <P>The two tags that everybody looks at are the same in both rows.  The duty is not.  Water at {f(V.T, 0)} K costs {f(Q2 - Q, 0)} kW more than water at {f(W.T, 0)} K, and steam meters notice that.  The record shows the duty of an honest thermometer, so the wall is the cause.</P>
      <Card id="days-left" quiet title="Example 6. How much time is left?" marks={<>{runMark("the record of days 6 to 8.5")}{declared("the steam cannot heat the jacket above 433.15 K; the fall goes on in a straight line")}{pageMark("the slope, the conductance needed at the limit, the time left")}</>}>
        <P>The jacket can go up to {f(PLANT.jacket[1]!, 2)} K, 100 K above the tank.  With 100 K the wall has to pass {f(Q, 1)} kW, so it needs {f(need, 0)} W/K.  Below this value the controller stands at its limit and the tank gets cold.</P>
        <P>The conductances of days 6, 7 and 8 are {f(DAILY_UA[5]!, 0)}, {f(DAILY_UA[6]!, 0)} and {f(DAILY_UA[7]!, 0)} W/K, a fall of {f(-w.slope, 0)} a day.  At the end of day 8.5 the last six hours give {f(now, 0)}.  So ({f(now, 0)} − {f(need, 0)})/{f(-w.slope, 0)} = {f(left, 1)} days are left.</P>
        <P>That is an average day.  On a cold night the feed is 3 K colder, the duty rises by 43/40, and the need with it, to {f(cold, 0)} W/K.  Then only {f((now - cold) / -w.slope, 1)} days are left.  The cleaning on day 8.5 was in time, and not early.</P>
      </Card>
      <LessonStepView titled={false} numbered={false} step={SAME_PAIR} />
    </>
  );
}

// ---- section 6 and question C ----------------------------------------------------------------------------------------------------------------

function SolutionC(): JSX.Element {
  const r = told("thermometer"), w = WINDOWS.thermometer, e = ENDS.thermometer.end, off = w.TT - w.T, term = (wattsPerKelvin(22) * off) / 1000, store = (STORE * 1.5) / 86400, first = leaves("energy", 9.5)!;
  const at = pointAt(11.5);
  return (
    <>
      <P>The thermometer reads too high, by 1.5 K more every day.  The controller holds the reading on the setpoint, so it lets the water get colder and colder.  On day 11.5 the panel shows {f(e.TT, 1)} K and the water has {f(e.T, 1)} K.  A product that needs its 60 °C does not get them, and no line on the panel has moved.</P>
      <ThermometerFigure />
      <P>The energy residual leaves its band on day {day(first)}, {f(24 * (first - EVENTS.C.from), 0)} h after the beginning.  The balance takes the temperature of the panel, and for this temperature the steam gives too little heat.  The conductance rises as well, to {f(uaOf(10.5, 11.5), 0)} W/K, because the wall seems to do the same work with a smaller difference.  A wall does not clean itself.</P>
      <P>Again there is a second story.  If a part of the water is lost after the feed meter, the steam also gives too little heat for the flow on the panel.  This was run as well, with a loss that grows to 7.4 % in two days.</P>
      <Grid id="thermometer" head={["days 10.5 to 11.5", "energy residual, kW", "conductance, W/K", "mass residual, %", "the water itself, K"]} rows={[
        ["the ordinary days", `${f(BAND.energy[0], 1)} to ${f(BAND.energy[1], 1)}`, `${f(BAND.ua[0], 0)} to ${f(BAND.ua[1], 0)}`, `${f(BAND.mass[0], 1)} to ${f(BAND.mass[1], 1)}`, f(WINDOWS.normal.T, 1)],
        ["the record", f(energyOf(10.5, 11.5), 1), f(uaOf(10.5, 11.5), 0), f(massOf(10.5, 11.5), 1), f(w.T, 1)],
        ["water is lost", f(energyOf(10.5, 11.5, r), 1), f(uaOf(10.5, 11.5, r), 0), f(massOf(10.5, 11.5, r), 1), f(RIVALS.thermometer.window.T, 1)]]} />
      <P>The energy balance cannot choose between the last two rows.  The mass balance can, because it holds no temperature.  It stands where it stood on the first days, so the water is all there and the thermometer is wrong.</P>
      <Card id="two-terms" quiet title="Example 7. Four kilowatts from two sources" marks={<>{runMark("the runs of days 10.5 to 11.5, without noise, and the true temperature of the tank")}{pageMark("the two terms")}</>}>
        <P>On average over this day the reading is {f(off, 2)} K above the water.  The balance charges the feed for these kelvins too: 22 × {f(PLANT.cp, 1)} × {f(off, 2)} = {f(1000 * term, 0)} W, or {f(term, 2)} kW.</P>
        <P>The water also gets colder by 1.5 K a day.  It gives back {f(STORE / 1000, 1)} MJ/K × 1.5 K in 86 400 s, which is {f(store, 2)} kW of heat that the steam can save.  The panel knows nothing of it.  Together this is {f(term + store, 2)} kW, and the runs give {f(w.E, 2)} kW.  The record with its noise gives {f(energyOf(10.5, 11.5), 1)}.</P>
      </Card>
      <P>On day 11.5 the thermometer was recalibrated, the second visit left out of the logbook.  The reading fell by {f(e.TT - e.T, 0)} K at once and the alarm rang.  It rang for the repair.  The 24 h windows still look back at the bad days for a while: on day 11.75 the residual is {f(ROLLED.energy[at + 12]!, 1)} kW.  On day 12.5 it is even {f(ROLLED.energy[at + 48]!, 1)} kW, because a reading that falls by 3 K at once looks like a tank that gives its heat away.</P>
    </>
  );
}

// ---- section 7 and question D ---------------------------------------------------------------------------------------------------------------------

function SolutionD(): JSX.Element {
  const s = ENDS.stuck, r = ENDS.freed, gap = VALVE.at - s.end.OP;
  return (
    <>
      <P>The steam valve is stuck.  The jacket stands at {f(VALVE.at, 1)} K for 18 h, whatever the controller asks for.  With a constant jacket the loop is open, and the tank follows the feed: on the warm afternoon it goes up to {f(s.TT[1]!, 1)} K, and at night it falls.</P>
      <ValveFigure />
      <P>The controller sees a tank that is too warm and asks for a cooler jacket.  Nothing comes, so it asks for less, and less again, down to {f(s.OP[0]!, 0)} K.  The balances stay closed, with a conductance of {f(uaOf(12, 12.75), 0)} W/K.  Nothing is wrong with the tank or with its thermometers.  Order and jacket have simply parted.</P>
      <P>Then the valve is freed, and the worst comes after the repair.  The order stands at {f(s.end.OP, 0)} K, {f(gap, 0)} K below the jacket that the tank needs.  The jacket jumps down to it, and the tank dips to {f(r.T[0]!, 1)} K, {f(PLANT.setpoint - r.T[0]!, 1)} K below the setpoint.  The controller had been adding up an error that it could not correct.  This is <TexText text="{@integral-windup|integral windup}" />, and here the output was far from its limits, so the protection that stops the sum at a limit did not help.</P>
      <Text size="sm" c="dimmed">In the engine: a Schedule holds the jacket, and the controller keeps reading the tank and writes its order to a second tank that stands idle, so that its sum goes on.</Text>
    </>
  );
}

// ---- section 8 and question E ---------------------------------------------------------------------------------------------------------------------------

function SolutionE(): JSX.Element {
  const e = ENDS.agitator, UA = PLANT.stirless * PLANT.UA, i0 = Math.round((EVENTS.E.from - AGITATOR.from) / SCAN_DAYS), full = AGITATOR.OP.findIndex((v) => v! > PLANT.jacket[1]! - 0.05), min = (full - i0 + 1) * 5;
  const w = [13.3, 13.5] as const, hand = endOf(22, PLANT.feedT, UA, PLANT.jacket[1]!);
  return (
    <>
      <P>The agitator stopped.  Water that is not stirred lies on the wall like a blanket, and the wall passes less than half of what it passed before.  The controller raises the jacket, reaches its limit after {f(min, 0)} min, and can do no more.  After six hours the tank is at {f(e.T[0]!, 1)} K, and somebody starts the motor again.</P>
      <AgitatorFigure />
      <P>How do the other causes fall?  The jacket goes with the order up to the limit, so the steam is there.  The feed is warm at this hour.  The duty is {f(meanOf("Q", ...w), 0)} kW with {f(meanOf("TI102", ...w) - meanOf("TT", ...w), 0)} K between jacket and tank, a conductance of {f(uaOf(...w), 0)} W/K.  So it is the wall, or what lies on it.  Scale took four days for a loss of 30 %.  This loss of 60 % took one scan.  The size says where to look, and the speed says what it is.</P>
      <P>The energy balance stays closed all the time.  All readings are true, and they describe a tank in trouble.</P>
      <Card id="end" quiet title="Example 8. Where would the tank end?" marks={<>{runMark("the run of the stopped agitator")}{declared("without the agitator the wall keeps 0.4 of its conductance")}{pageMark("the end temperature and the time constant")}</>}>
        <P>At rest the wall gives what the feed takes up.  With the jacket at its limit this means 400 × ({f(PLANT.jacket[1]!, 2)} − T) = 22 × {f(PLANT.cp, 1)} × (T − {f(PLANT.feedT, 2)}).  The feed carries {f(wattsPerKelvin(22), 0)} W/K, so T = ({f(wattsPerKelvin(22), 0)} × {f(PLANT.feedT, 2)} + 400 × {f(PLANT.jacket[1]!, 2)})/{f(wattsPerKelvin(22) + UA, 0)} = {f(hand, 1)} K.</P>
        <P>The time constant with this wall is {f(STORE / 1000, 1)} × 10⁶/{f(wattsPerKelvin(22) + UA, 0)} s = {f(hoursFor(22, UA), 1)} h.  After 6 h the tank has done most of the way: the run stands at {f(e.T[0]!, 1)} K.  Waiting would have cost only {f(e.T[0]! - hand, 0)} K more, so the damage was done in the first hours.</P>
      </Card>
    </>
  );
}

// ---- section 9 ----------------------------------------------------------------------------------------------------------------------------------------------

export const EVENT_NAMES: Record<EventId, string> = { A: "colder feed", B: "scale on the wall", C: "thermometer drifts high", D: "steam valve stuck", E: "agitator stopped" };
const SETTLES: Record<EventId, string> = { A: "TI-100", B: "the duty: it did not rise", C: "the mass residual: it did not move", D: "order and jacket apart", E: "the conductance, in one scan" };

function AlarmCard(): JSX.Element {
  const open = Object.fromEntries(EVENT_IDS.map((e) => [e, useOpen(e)])) as Record<EventId, boolean>, all = EVENT_IDS.every((e) => open[e]);
  const row = (id: EventId, ...c: string[]): GridRow => ({ cells: [`${id}, ${EVENT_NAMES[id]}`, ...c, SETTLES[id]], hidden: !open[id] });
  const seen = (id: EventId): number => id === "B" ? leaves("ua", 4.5)! : id === "C" ? leaves("energy", 9.5)! : EVENTS[id].from + SCAN_DAYS;
  const inside = (id: EventId): number => ALARMS.filter(([a]) => a! > EVENTS[id].from + 1e-9 && a! < EVENTS[id].to && !(id === "B")).length;
  return (
    <Card id="alarm" title="The table of signatures, and the count of the alarm" marks={<>{runMark("the alarm read on every scan; the five events")}{pageMark("the signatures; the first moment at which a balance is outside its band by more than its width")}</>}>
      <Grid id="signatures" head={["cause", "TT-101", "order", "jacket and order", "duty", "conductance", "energy residual", "mass residual", "how fast", "what settles it"]} rows={[
        ["day and night", "a small wave", "a wave", "together", "a wave", "same", "same", "same", "24 h", "the rhythm"],
        ["more water", "a short dip", "up", "together", "up", "same", "same", "same", "hours", "FI-100"],
        row("A", "a short dip", "up", "together", "up", "same", "same", "same", "hours"),
        row("B", "same", "up", "together", "same", "falls", "same", "same", "days"),
        row("C", "same", "almost same", "together", "down a little", "rises", "rises", "same", "days"),
        row("D", "follows the feed", "walks away", "apart", "almost same", "same", "same", "same", "one scan"),
        row("E", "falls", "at its limit", "together", "falls", "falls by 60 %", "same", "same", "one scan")]} />
      {!all ? <Box className="historian-desk"><P>Rows that still wait for an answer: {EVENT_IDS.filter((e) => !open[e]).length}.  The figure and the final table open with the last one.</P><ShowAll /></Box> : null}
      <Hidden open={all} id="count">
        <Stack gap={8}>
          <AlarmFigure names={EVENT_NAMES} />
          <P>Read the red marks from left to right.  The first two are the cold feed, when it came and when it went.  The third is the change of flow on day 6.  The fourth is the cleaning of the wall, and the fifth the recalibration of the thermometer.  The next two belong to the valve, before and after it was freed.  The last is the agitator.</P>
          <P>So the alarm rang for both repairs and for neither of the two slow faults.  It is not a bad alarm.  It does what it was built for: it catches a fast change that the controller cannot follow.  A slow change gives the controller all the time that it needs, and a controller with enough time hides everything.</P>
          <Grid id="answers" head={["event", "from day", "to day", "how large", "first sign, day", "where the first sign is", "rings during the event"]} rows={[
            [EVENT_NAMES.A, day(EVENTS.A.from), day(EVENTS.A.to), "6 K", day(seen("A")), "TI-100, one scan", String(inside("A"))],
            [EVENT_NAMES.B, day(EVENTS.B.from), day(EVENTS.B.to), "30 % of the conductance", day(seen("B")), "conductance over 6 h", "0"],
            [EVENT_NAMES.C, day(EVENTS.C.from), day(EVENTS.C.to), "3 K", day(seen("C")), "energy residual over 24 h", String(inside("C"))],
            [EVENT_NAMES.D, day(EVENTS.D.from), day(EVENTS.D.to), `jacket at ${f(VALVE.at, 0)} K`, day(seen("D")), "order against jacket", String(inside("D"))],
            [EVENT_NAMES.E, day(EVENTS.E.from), day(EVENTS.E.to), "60 % of the conductance", day(seen("E")), "conductance, one scan", String(inside("E"))]]} />
          <P>The ring on day 6, inside the days of the scale, belongs to the change of flow and is counted as none.</P>
          <P>What would have helped?  An alarm on the order of the controller sees the scale.  An alarm on the conductance sees it days earlier.  Only a balance sees the thermometer.  None of the three needs a new instrument.</P>
          <P>The habit behind all five solutions is the same.  Name two stories that fit, find the number on which they differ, and look at that number.  For B and C the other story was even run, because a story that can be run can be wrong in a way that everybody sees.</P>
        </Stack>
      </Hidden>
    </Card>
  );
}

// ---- the problems -----------------------------------------------------------------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const slope = -wallLine(0).slope, Q = meanOf("Q", 7.5, 8.5), need = needed(1.1 * Q), days = (DAILY_UA[7]! - need) / slope, three = 3200 / (22 * CP), hold = (3.2 - (STORE * 1.5) / 86400) * 1000 / (22 * CP), m = MANUAL.back, freed = ENDS.stuck.end.T;
  const list: { id: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: "The jacket is 12 K hotter than yesterday at the same hour, and TT-101 stands on its setpoint.  Which tags should be read, in which order, and what does each outcome mean?",
      a: <>First FI-100 and TI-100, because load is the usual reason.  More flow or a colder feed gives 1 K of jacket for each kilowatt.  If neither moved, compare QI-103 with yesterday.  A duty that has not moved means that the wall passes less, and the conductance will say how much.  A duty that rose without a reason in the feed means that the water is hotter than the panel says, or that heat goes where no meter sees it.  The energy residual then leaves its band, and the mass residual tells whether water is involved.</> },
    { id: "p2", q: `On day 7.5 the management wants to raise the flow by a tenth.  The conductances of days 6, 7 and 8 were ${f(DAILY_UA[5]!, 0)}, ${f(DAILY_UA[6]!, 0)} and ${f(DAILY_UA[7]!, 0)} W/K, and the duty at the present flow is ${f(Q, 1)} kW.  On which day would the jacket reach its limit?`,
      a: <>A tenth more flow needs {f(1.1 * Q, 1)} kW.  With 100 K between jacket and tank this asks for {f(need, 0)} W/K.  The wall loses {f(slope, 0)} W/K a day and had {f(DAILY_UA[7]!, 0)} in the middle of day 8, on day 7.5.  ({f(DAILY_UA[7]!, 0)} − {f(need, 0)})/{f(slope, 0)} = {f(days, 1)} days, so day {f(7.5 + days, 1)}.  With the present flow it was day {f(wallLine(needed(Q)).day, 1)}.  A tenth more flow costs {f(wallLine(needed(Q)).day - 7.5 - days, 1)} days.  The wall has to be cleaned first.</> },
    { id: "p3", q: "On day 11 the energy residual over 24 h is +3.2 kW at 22 mol/s, and the mass residual stands on its baseline.  By how much is TT-101 wrong, and in which direction?",
      a: <>A positive residual means that the feed seems to take up more heat than the steam gives, so the reading is too high.  By 3200/(22 × {f(CP, 1)}) = {f(three, 1)} K, if the error stands still.  If it grows by 1.5 K a day, {f((STORE * 1.5) / 86400, 2)} kW of the residual come from the water that gets colder, and {f(hold, 1)} K remain.  The mean error of day 11 in the runs was {f(WINDOWS.thermometer.TT - WINDOWS.thermometer.T - 0.75, 1)} K.  A balance finds the instrument and the sign, and the size only roughly.</> },
    { id: "p4", q: "The valve was stuck for 18 h, and the tank dipped only after it had been freed.  Why after?  How deep would the dip be if the controller had been switched to manual at its last good output, and back to automatic when the valve moved again?",
      a: <><Text span size="sm">While the valve was stuck, the jacket stood close to what the tank needed, and the order did not matter.  When the valve was freed, the order became real, and it was {f(VALVE.at - ENDS.stuck.end.OP, 0)} K too low.  On manual the order would have waited at {f(VALVE.at, 1)} K, and the valve would have found it there.</Text>
        <ManualFigure />
        <Text span size="sm">This was run from the same tank at the moment of the release.  The tank stands at {f(freed, 1)} K then, because the feed is cold at night.  It goes down by {f(freed - m.low, 2)} K more, returns, and never passes {f(m.high, 1)} K.  As it happened, it went down by {f(freed - ENDS.freed.T[0]!, 1)} K more.  Almost the whole dip was made by the controller, and one switch would have avoided it.</Text></> },
  ];
  return (
    <Card id="problems" title="Four problems, each with its solution" marks={<>{runMark("the record; one more run for problem 4")}{pageMark("each solution shows its working")}</>}>
      <P>The problems and the quiz take the five solutions as known.</P>
      {list.map((p, i) => (
        <Box key={p.id} data-problem={p.id}>
          <Text size="sm"><b>{i + 1}.</b> {p.q}</Text>
          <details><summary style={{ cursor: "pointer" }}><Text span size="sm">Worked solution</Text></summary><Text component="div" size="sm" mt={4}>{p.a}</Text></details>
        </Box>
      ))}
    </Card>
  );
}

// ---- the chapter -------------------------------------------------------------------------------------------------------------------------------------------------------

const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
  ({ id, title: PLANT_HISTORIAN_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

const DOC: LessonDoc = {
  form: "handbook",
  title: PLANT_HISTORIAN_TITLE,
  question: PLANT_HISTORIAN_OPENING,
  openingNumber: (
    <Text component="div" size="sm" data-opening-number="">
      The alarm is on during {f(ALARMS.reduce((s, [a, z]) => s + 24 * (z! - a!), 0), 0)} of the {f(24 * DAYS, 0)} hours.  In the other hours the panel says that all is well, and this is not always true. {runMark("the alarm read on every scan of the record")}
    </Text>
  ),
  steps: PLANT_HISTORIAN_STEPS, quiz: PLANT_HISTORIAN_QUIZ, limits: PLANT_HISTORIAN_LIMITS, predictions: [],
  blocks: [
    section("record", 1, bench(<TankDrawing />), bench(<RecordCard />), bench(<NormalCard />)),
    section("output", 2, bench(<LoadCard />)),
    section("two-questions", 3, bench(<QuestionCard id="A" view="temperatures"><SolutionA /></QuestionCard>)),
    section("window", 4, bench(<WindowCard />), bench(<BaselineCard />)),
    section("slow", 5, bench(<QuestionCard id="B" view="temperatures"><SolutionB /></QuestionCard>)),
    section("silent", 6, bench(<QuestionCard id="C" view="temperatures"><SolutionC /></QuestionCard>)),
    section("flat", 7, bench(<QuestionCard id="D" view="temperatures"><SolutionD /></QuestionCard>)),
    section("limit", 8, bench(<QuestionCard id="E" view="temperatures"><SolutionE /></QuestionCard>)),
    section("alarm", 9, bench(<AlarmCard />)),
    { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
  ],
};

export function PlantHistorianTool(): JSX.Element {
  return <LessonDocument tool="plant-historian" doc={DOC} alerts={<style>{PRINT}</style>} />;
}

export default PlantHistorianTool;
