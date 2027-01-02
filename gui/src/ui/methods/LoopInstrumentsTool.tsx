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
  LoopInstrumentsTool -- the chapter "Loop instruments" (tool id
  `loop-instruments`; BACKLOG C1062), handbook form, after `plant-test`.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The closed loops are native runs
  of copies of ctrl17_step_reaction_curve, stored in loopInstrumentsTable.json;
  sensors are not modeled by the engine, so pocket, tube and filter are small stirred
  vessels after the reactor, and every caption says so.  The angles of a wave,
  the hand balances and the resolution of a signal are page arithmetic in
  loopInstrumentsFacts.ts; overshoot, scatter and travel are the recorder's.
  The two controls choose recorded runs; the page starts none.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, SegmentedControl, Stack, Table, Text, Title } from "@mantine/core";

import {
  BASE, FCP, FILTERS, FILTER_LAGS, HAND, LAGS, LINE, NOISE, POCKETS, PUSH, REMEDIES, SAMPLING, SLOW_GENTLE, SPEEDS, STEP, WRONG,
  comesBack, f, filterOf, g, halfTurn, holdupOf, limitedAt, marginGain, pocket, readingError, resolution, samplingAt, tops, turn, volumeOf, wrongAt, type FilterLag, type Lag, type Speed, type Stats,
} from "./loopInstrumentsFacts.js";
import { FilterFigure, LimitFigure, LineFigure, LoopDrawing, NoiseFigure, PocketFigure, REMEDY_NAME, RemedyFigure, SamplingFigure, SpeedFigure, WrongFigure } from "./LoopInstrumentsFigures.js";
import { LOOP_INSTRUMENTS_LIMITS, LOOP_INSTRUMENTS_OPENING, LOOP_INSTRUMENTS_QUIZ, LOOP_INSTRUMENTS_STEPS, LOOP_INSTRUMENTS_TITLE } from "./loopInstrumentsLesson.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const runMark = (note: string): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: "ctrl/ctrl17_step_reaction_curve", commit: "stored results" }} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const declared = (note: string): JSX.Element => <OriginMark of="assumption" note={note} />;

function Card({ id, title, marks, children }: { id: string; title: string; marks: React.ReactNode; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Title order={5}>{title}</Title>
      <Box>{marks}</Box>
      <Stack gap={8} mt={6}>{children}</Stack>
    </Box>
  );
}
/** The first column stays in view while a wide table slides. */
const FIRST: React.CSSProperties = { position: "sticky", left: 0, background: "light-dark(var(--mantine-color-gray-0), var(--mantine-color-dark-7))", zIndex: 1 };
function Grid({ id, head, rows, mark }: { id: string; head: readonly string[]; rows: readonly (readonly string[])[]; mark?: readonly string[] }): JSX.Element {
  return (
    <Box style={{ overflowX: "auto", maxWidth: "100%" }}>
      <Table withTableBorder withColumnBorders fz="xs" data-table={id}>
        <Table.Thead><Table.Tr>{head.map((h, i) => <Table.Th key={h} style={i ? undefined : FIRST}>{h}</Table.Th>)}</Table.Tr></Table.Thead>
        <Table.Tbody>{rows.map((r) => <Table.Tr key={r[0]} data-row={r[0]} style={mark?.includes(r[0]!) ? { fontWeight: 700, background: "var(--mantine-color-default-hover)" } : undefined}>{r.map((c, i) => <Table.Td key={head[i]} style={i ? undefined : mark?.includes(r[0]!) ? { ...FIRST, background: "inherit" } : FIRST}>{c}</Table.Td>)}</Table.Tr>)}</Table.Tbody>
      </Table>
    </Box>
  );
}
const Choice = ({ label, value, data, onChange }: { label: string; value: string; data: { value: string; label: string }[]; onChange: (v: string) => void }): JSX.Element =>
  <Box style={{ overflowX: "auto", maxWidth: "100%" }}><SegmentedControl size="xs" styles={{ label: { paddingBlock: 8 } }} aria-label={label} value={value} data={data} onChange={onChange} /></Box>;

const over = (v: number): string => (v > 0.5 ? f(v, 0) : "none");
const settled = (v: number | null): string => (v === null ? "never" : f(v, 0));
const sag = (v: number | null): string => (v === null ? "" : f(-v, 2));
const LOOP_HEAD = ["overshoot of the reactor, %", "overshoot of the reading, %", "settled after, s", "jacket, K", "sag after the colder feed, K"] as const;
const loopRow = (name: string, s: Stats): string[] => [name, over(s.overshoot), over(s.seen), settled(s.settles), `${f(s.low, 0)} to ${f(s.high, 0)}`, sag(s.dip)];

// ---- sections 1 and 2 ------------------------------------------------------------------------------------

function BaseCard(): JSX.Element {
  const s = pocket(0).stats, lambda = BASE.tau / 4, [speed, setSpeed] = useState<Speed>(4);
  return (
    <Card id="base" title="Example 1. The perfect loop, by hand and by the engine"
      marks={<>{runMark("gain and time constant from the step test; the closed loop from the settled reactor, one record per second")}{declared("the response time asked for, a quarter of the time constant")}{pageMark("the settings by hand")}</>}>
      <LoopDrawing />
      <Text size="sm">The settings.  The wanted response time is {f(BASE.tau, 1)}/4 = {f(lambda, 1)} s.  Then τ/λ is 4, and the gain is 4/{f(BASE.K, 3)} = {f(BASE.tight, 2)} kelvin of jacket for each kelvin of error.  The integral time is {f(BASE.Ti, 0)} s.</Text>
      <Choice label="speed of the loop" value={String(speed)} onChange={(v) => setSpeed(Number(v) as Speed)} data={SPEEDS.map((v) => ({ value: String(v), label: v === 1 ? "as fast as the reactor" : `${v} times as fast` }))} />
      <SpeedFigure speed={speed} />
      <Text size="sm">The task.  The reactor rests at {f(BASE.T, 2)} K with its jacket at {BASE.feedFrom} K.  At time 0 the setpoint moves to {f(BASE.setpoint, 2)} K, {f(STEP, 1)} K higher.  The controller answers at once with {f(BASE.tight, 2)} × {f(STEP, 1)} = {f(PUSH, 0)} K more in the jacket.  Much later the feed becomes 10 K colder, from {BASE.feedFrom} to {BASE.feedTo} K.</Text>
      <Text size="sm">The answer.  A loop with a response time of {f(lambda, 1)} s should do 95 % of the way in three of them, {f(3 * lambda, 0)} s.  The engine finds {f(s.settles!, 0)} s, and no overshoot.  When the feed gets colder, the reactor sags by {f(-s.dip!, 2)} K and comes back.  Every later table is to be read against these three numbers.</Text>
    </Card>
  );
}

function PocketCard(): JSX.Element {
  const [tau, setTau] = useState<Lag>(30), p = pocket(30), top = tops(30), slow = pocket(120).stats, reads = Number(f(p.reads!, 2)), goal = Number(f(BASE.setpoint, 2));
  return (
    <Card id="pocket" title="Example 2. The pocket hides what it causes"
      marks={<>{runMark("one stirred vessel after the reactor, its temperature read by the controller; the settings of Example 1")}{declared("the residence times")}</>}>
      <Choice label="residence time of the pocket" value={String(tau)} onChange={(v) => setTau(Number(v) as Lag)} data={LAGS.map((v) => ({ value: String(v), label: v ? `${v} s` : "no pocket" }))} />
      <PocketFigure tau={tau} />
      <Grid id="pockets" head={["pocket", ...LOOP_HEAD]} mark={[tau ? `${tau} s` : "none"]} rows={POCKETS.map((r) => loopRow(r.tau ? `${r.tau} s` : "none", r.stats))} />
      <Text size="sm">How to read the columns.  The overshoot is the height above the setpoint as a part of the {f(STEP, 1)} K step.  The reactor has settled when it stays within 5 % of the step.  The sag is the largest fall after the feed has become 10 K colder.</Text>
      <Text size="sm">Take the pocket of 30 s.  The reactor reaches the setpoint after {p.passes} s.  At that moment the pocket shows {f(reads, 2)} K, and for the controller {f(goal - reads, 2)} of the {f(goal - Number(f(BASE.T, 2)), 2)} K are still to be gained.  It keeps heating.  The reactor is highest after {top.reactor} s, {f(p.stats.peak, 1)} K above the setpoint.  The reading is highest later, after {top.reading} s, and only {f(p.stats.peakSeen, 1)} K above it.  At that second instant reactor and reading are equal, because a pocket stops warming only when it is as hot as the liquid that enters.</Text>
      <Text size="sm">With 120 s the reactor rises {f(slow.peak, 0)} K too high and the panel never shows more than {f(slow.peakSeen, 1)} K.  From row to row the panel gets a little worse and the reactor much worse.  The controller has the same settings in all of them.  They were right for a loop that no longer exists.</Text>
    </Card>
  );
}

// ---- sections 3 and 4 --------------------------------------------------------------------------------------

function LineCard(): JSX.Element {
  const n = LINE.taus.length, w = halfTurn(30, n)!, each = 90 / n, dead = halfTurn(30, 0)!;
  return (
    <Card id="line" title="Example 3. The same thirty seconds, in a row"
      marks={<>{runMark("one vessel of 30 s and five of 6 s after the reactor, the last one read by the controller")}{pageMark("the angle and the size of a wave after one trip")}</>}>
      <LineFigure />
      <Text size="sm">Where does the tube turn the wave by half a turn?  The controller and the reactor give the first quarter.  The five vessels have to give the second, {f(each, 0)}° each.  For one vessel this means ω × 6 s = tan {f(each, 0)}° = {f(w * 6, 3)}, so ω = {f(w, 3)} rad/s.  One such wave takes about {f((2 * Math.PI) / w, 0)} s.</Text>
      <Text size="sm">How large does this wave come back?  Without the vessels, {f(BASE.K, 3)} × {f(BASE.tight, 2)}/({f(BASE.Ti, 1)} × {f(w, 3)}) = {f(comesBack(w, BASE.tight, 0, 0), 2)} times its size.  The five vessels shrink it by the factor (1 + {f(w * 6, 3)}²) to the power −5/2, which is {f(comesBack(w, BASE.tight, 30, n) / comesBack(w, BASE.tight, 0, 0), 2)}.  The product is {f(comesBack(w, BASE.tight, 30, n), 1)}.  More than 1 arrives, upside down, so the swing grows.  The run agrees: the jacket reaches its first limit after {LINE.atLimit} s.</Text>
      <Text size="sm">With the pocket no wave is ever turned by half a turn.  At ω = {f(w, 3)} rad/s the single vessel gives {f(turn(w, 30, 1), 0)}° in place of 90.  By this arithmetic that loop swings and still settles, however large its gain.  This holds for one pocket alone and a controller that never stops looking; section 8 takes the second away.  A true delay would reach 90° already at {f(dead, 3)} rad/s, and the wave would come back {f(comesBack(dead, BASE.tight, 30, 0), 1)} times as large.</Text>
      <Grid id="lines" head={["instrument", ...LOOP_HEAD]} rows={[loopRow("one vessel of 30 s", pocket(30).stats), loopRow("five vessels of 6 s", LINE.stats), loopRow("five vessels, a quarter of the gain", LINE.gentle)]} />
      <Text size="sm">The last row shows that the tube is not hopeless.  With a quarter of the gain the wave comes back {f(comesBack(w, BASE.gentle, 30, n), 2)} times as large, and the loop settles.  The sag after the colder feed is empty in the second row, because the loop was still swinging when the feed changed.</Text>
    </Card>
  );
}

function RemedyCard(): JSX.Element {
  const m = REMEDIES.margin.stats, gentle = REMEDIES.gentle.stats, der = REMEDIES.derivative.stats, tight = REMEDIES.tight.stats;
  return (
    <Card id="remedies" title="Example 4. How much gain does a pocket of 30 s allow?"
      marks={<>{runMark("the pocket of 30 s with four controllers")}{declared("a phase margin of 45°; a derivative time of 30 s")}{pageMark("the gain by hand")}</>}>
      <RemedyFigure />
      <Text size="sm">The gain by hand.  A margin of 45° means: where the wave comes back as large as it left, the pocket has turned it by 45° and not more.  A single vessel turns a wave by 45° at ω = 1/30 rad/s, and shrinks it there by √2.  So the rest of the loop has to give √2.  From {f(BASE.K, 3)} × Kc/({f(BASE.Ti, 1)} × 0.0333) = 1.414 follows Kc = {f(marginGain(30), 2)}, about a third of the {f(BASE.tight, 2)} of Example 1.</Text>
      <Grid id="remedies" head={["controller", ...LOOP_HEAD]} rows={[loopRow(REMEDY_NAME.tight, tight), loopRow(`gain found by hand, ${f(REMEDIES.marginKc, 2)}`, m), loopRow(REMEDY_NAME.gentle, gentle), loopRow(REMEDY_NAME.derivative, der)]} />
      <Text size="sm">A margin of 45° is no promise of a quiet reactor.  The panel shows {f(m.seen, 0)} % of overshoot and the reactor makes {f(m.overshoot, 0)} %.  With a quarter of the gain it is {f(gentle.overshoot, 0)} %.</Text>
      <Text size="sm">The price is in the last column.  The gentle controller lets the reactor sag by {f(-gentle.dip!, 2)} K after the colder feed, against {f(-tight.dip!, 2)} K with the strong one.  Derivative action brings the sag down to {f(-der.dip!, 2)} K, almost the {f(-pocket(0).stats.dip!, 2)} K of the perfect loop.</Text>
    </Card>
  );
}

// ---- sections 5 to 7 ------------------------------------------------------------------------------------------

function WrongCard(): JSX.Element {
  const row = wrongAt(1), low = wrongAt(0.3);
  return (
    <Card id="wrong" title="Example 5. The error by a heat balance"
      marks={<>{runMark("a vessel of 5 s that loses heat to a room at 300 K, at rest 3000 s after the setpoint change")}{declared("the heat losses; the ranges and the 12 digits of the signal")}{pageMark("the balance of the pocket; the resolution")}</>}>
      <WrongFigure />
      <Text size="sm">The stream carries {f(1000 * BASE.feed, 2)} mol/s at {f(HAND.cp, 0)} J/(mol K), so each kelvin that it loses pays for {f(FCP, 0)} W.  A pocket with a loss of 1 W/K, {f(BASE.setpoint - WRONG.room, 2)} K above the room, loses {f(BASE.setpoint - WRONG.room, 2)} W.  The stream therefore cools by {f(BASE.setpoint - WRONG.room, 2)}/{f(FCP, 0)} = {f(readingError(1), 2)} K on its way through the pocket.  The run gives {f(row.T - row.reading, 2)} K.</Text>
      <Text size="sm">With a loss of 0.3 W/K the reactor stands {f(low.T - low.reading, 1)} K too hot.  Is that much?  A reaction whose rate doubles every 10 K runs {f(100 * (2 ** ((low.T - low.reading) / 10) - 1), 0)} % faster at {f(low.T - low.reading, 1)} K more.  Nobody has decided that, and nobody can see it.</Text>
      <Text size="sm">A signal has a smallest step too.  A transmitter with 12 binary digits divides its range into 2¹² − 1 = 4095 steps.  On a range from 0 to 200 °C one step is {f(resolution(200), 3)} K.  On a range from 0 to 1000 °C it is {f(resolution(1000), 2)} K, more than the whole sag of the perfect loop.  A range should be only as wide as the job.</Text>
    </Card>
  );
}

function NoiseCard(): JSX.Element {
  const n = NOISE.rows, names = { off: "controller off", tight: "strong", gentle: "a quarter of the gain", derivative: "strong, derivative time 5 s" } as const;
  return (
    <Card id="noise" title="Example 6. From a trembling reading to a trembling reactor"
      marks={<>{runMark("the pocket of 5 s that loses 0.3 W/K, the room moving between 280 and 320 K")}{declared("the size and the rhythm of the noise")}{pageMark("gain times scatter; the scatters and the travel were computed when the runs were recorded")}</>}>
      <NoiseFigure />
      <Grid id="noise" head={["controller", "scatter of the reading, K", "scatter of the jacket, K", "travel of the jacket, K per min", "scatter of the reactor, K"]}
        rows={(["off", "tight", "gentle", "derivative"] as const).map((k) => [names[k], f(n[k].pv.sd, 2), f(n[k].u.sd, 2), f(n[k].travel, 0), f(n[k].T.sd, 2)])} />
      <Text size="sm">Scatter means standard deviation, taken over one whole round of the irregular list, {NOISE.bits} moves of {NOISE.bit} s.  The first row is the instrument alone.  It trembles by {f(n.off.pv.sd, 2)} K while the reactor stands still.  The jacket is the temperature that the controller asks for.</Text>
      <Text size="sm">The strong controller multiplies by {f(BASE.tight, 2)}: {f(BASE.tight, 2)} × {f(n.tight.pv.sd, 2)} = {f(BASE.tight * n.tight.pv.sd, 1)} K, and the jacket of the run scatters by {f(n.tight.u.sd, 1)} K.  With a quarter of the gain the product is {f(BASE.gentle * n.gentle.pv.sd, 2)} K and the run gives {f(n.gentle.u.sd, 2)} K; the rest comes from the integral part.</Text>
      <Text size="sm">Derivative action adds the slope.  The reading becomes a little quieter, {f(n.derivative.pv.sd, 2)} K, and the jacket travels {f(n.derivative.travel, 0)} K every minute, {f(n.derivative.travel / n.tight.travel, 0)} times as much as before.  The reactor gains nothing from it.  The cheapest cure for this noise is less gain: it halves the scatter of the reactor and takes three quarters off the travel.</Text>
    </Card>
  );
}

function FilterCard(): JSX.Element {
  const [tau, setTau] = useState<FilterLag>(30), none = FILTERS[0]!, slow = filterOf(30);
  const name = (t: number, who: string): string => `${t ? `${t} s` : "none"}, ${who}`;
  return (
    <Card id="filter" title="Example 7. A calm panel and a restless reactor"
      marks={<>{runMark("a second vessel after the noisy pocket; the sag read on a run with a quiet room")}{declared("the residence times of the filter")}</>}>
      <Choice label="residence time of the filter" value={String(tau)} onChange={(v) => setTau(Number(v) as FilterLag)} data={FILTER_LAGS.map((v) => ({ value: String(v), label: v ? `filter ${v} s` : "no filter" }))} />
      <FilterFigure tau={tau} />
      <Grid id="filters" mark={[name(tau, "strong"), name(tau, "gentle")]} head={["filter and controller", "scatter of the reading, K", "scatter of the reactor, K", "travel of the jacket, K per min", "sag after the colder feed, K"]}
        rows={(["tight", "gentle"] as const).flatMap((k) => FILTERS.map((r) => [name(r.tau, k === "tight" ? "strong" : "gentle"), f(r[k].pv.sd, 2), f(r[k].T.sd, 2), f(r[k].travel, r[k].travel < 10 ? 1 : 0), f(-r[k].dip, 2)]))} />
      <Text size="sm">Strong controller, filter of 30 s.  The reading scatters by {f(slow.tight.pv.sd, 2)} K instead of {f(none.tight.pv.sd, 2)}, and the reactor by {f(slow.tight.T.sd, 2)} instead of {f(none.tight.T.sd, 2)}.  The sag after the colder feed doubles, from {f(-none.tight.dip, 2)} to {f(-slow.tight.dip, 2)} K.  Only the jacket is calmer: its travel falls from {f(none.tight.travel, 0)} to {f(slow.tight.travel, 0)} K per minute.</Text>
      <Text size="sm">Gentle controller, same filter.  The reading falls to {f(slow.gentle.pv.sd, 2)} K, the travel to less than 1 K per minute, and the reactor keeps its {f(slow.gentle.T.sd, 1)} K.  The bill comes with the colder feed: the reactor sags by {f(-slow.gentle.dip, 2)} K, against {f(-none.gentle.dip, 2)} K for the gentle controller without a filter.</Text>
      <Text size="sm">So a filter is worth having when the valve needs rest and disturbances are small.  It has to be chosen together with the gain, never after it.</Text>
    </Card>
  );
}

// ---- sections 8 and 9 -------------------------------------------------------------------------------------------

function SamplingCard(): JSX.Element {
  const hand = BASE.T + BASE.K * PUSH * (1 - Math.exp(-30 / BASE.tau)), c = samplingAt(30).curve!, last = SAMPLING[SAMPLING.length - 1]!, ten = samplingAt(10).stats!, base = samplingAt(1).stats!;
  return (
    <Card id="sampling" title="Example 8. The first thirty seconds by hand"
      marks={<>{runMark("the controller awake every 1 to 60 s, the reactor integrated in finer steps between, no pocket")}{pageMark("the exponential of the first interval")}</>}>
      <SamplingFigure />
      <Text size="sm">At time 0 the controller sees an error of {f(STEP, 1)} K and sets the jacket {f(PUSH, 0)} K hotter.  Then it closes its eyes for 30 s.  Left alone, the reactor would climb by {f(BASE.K, 3)} × {f(PUSH, 0)} = {f(BASE.K * PUSH, 1)} K.  In 30 s it does the part 1 − exp(−30/{f(BASE.tau, 1)}) = {f(1 - Math.exp(-30 / BASE.tau), 2)} of that and arrives at {f(hand, 1)} K, {f(hand - BASE.setpoint, 1)} K above the setpoint.  The run gives {f(c.T[30]!, 1)} K.</Text>
      <Text size="sm">Now the controller looks, is shocked, and orders {f(c.u[31]!, 0)} K.  That is again a good order for a short time, and it also stands for 30 s.</Text>
      <Grid id="sampling" head={["a look every", "overshoot of the reactor, %", "settled after, s", "sag after the colder feed, K"]}
        rows={[...SAMPLING.map((r) => (r.stats ? [`${r.every} s`, over(r.stats.overshoot), settled(r.stats.settles), sag(r.stats.dip)] : [`${r.every} s`, `grows; stopped after ${r.leaves} s`, "never", ""])),
          [`${SLOW_GENTLE.every} s, a quarter of the gain`, over(SLOW_GENTLE.stats.overshoot), settled(SLOW_GENTLE.stats.settles), sag(SLOW_GENTLE.stats.dip)]]} />
      <Text size="sm">Up to 5 s nothing much is lost.  At 10 s, about a third of the time constant, the overshoot is {f(ten.overshoot, 0)} % and the sag after the colder feed has grown from {f(-base.dip!, 2)} to {f(-ten.dip!, 2)} K.  With a look every {last.every} s the swings grow, and after {last.leaves} s the reactor leaves the range of its data.  An analyzer with one result a minute cannot serve a controller this strong.</Text>
    </Card>
  );
}

function LimitCard(): JSX.Element {
  const c = limitedAt(326), more = (10 * FCP) / HAND.UA, open = limitedAt(420), p = pocket(30).stats, w = wrongAt(0.3), s = samplingAt(30).stats!, slow = filterOf(30).tight, none = filterOf(0).tight;
  return (
    <Card id="limit" title="Example 9. Sixty watts, and then the whole chapter in one table"
      marks={<>{runMark("the perfect loop of Example 1 with a lower limit on the jacket; the last table repeats runs of the earlier examples")}{pageMark("the heat balance of the colder feed")}</>}>
      <LimitFigure />
      <Text size="sm">How hot must the jacket be?  At the new setpoint it rests at {f(BASE.feedFrom + 5, 1)} K.  A feed that is 10 K colder needs 10 × {f(FCP, 0)} = {f(10 * FCP, 0)} W more.  The jacket gives {f(HAND.UA, 0)} W for each kelvin, so it has to be {f(10 * FCP, 0)}/{f(HAND.UA, 0)} = {f(more, 1)} K hotter: {f(BASE.feedFrom + 5 + more, 1)} K.  The free loop ends there, at {f(open.endU, 1)} K.  With a limit of 326 K the jacket is a fifth of a kelvin short, and the reactor stays {f(BASE.setpoint - c.endT, 2)} K below its setpoint.</Text>
      <Grid id="limits" head={["upper limit of the jacket", "settled after the setpoint change, s", "reactor at the end, feed 10 K colder, K", "jacket at the end, feed 10 K colder, K"]}
        rows={([420, 340, 330, 327, 326] as const).map((h) => { const r = limitedAt(h); return [`${h} K`, settled(r.stats.settles), f(r.endT, 2), f(r.endU, 1)]; })} />
      <Text size="sm">None of these loops overshoots after its wait at the limit, because the integral stands still there.</Text>
      <Text size="sm"><b>What the panel shows, and what the reactor does.</b>  All rows belong to the strong controller.</Text>
      <Grid id="panel" head={["change", "on the panel", "in the reactor", "what would show it"]} rows={[
        ["pocket of 30 s", `overshoot ${f(p.seen, 0)} %`, `overshoot ${f(p.overshoot, 0)} %`, "a faster thermometer beside it"],
        ["tube of 30 s", "swings that grow", "swings that grow, wider still", "the panel itself"],
        ["heat loss of 0.3 W/K", "exactly on the setpoint", `${f(w.T - w.reading, 1)} K too hot`, "nothing in the reading; a jacket hotter than it used to be"],
        ["noise in the pocket", `scatter ${f(none.pv.sd, 2)} K`, `scatter ${f(none.T.sd, 2)} K, made by the loop`, "the controller switched off: the reading still trembles"],
        ["filter of 30 s", `scatter ${f(slow.pv.sd, 2)} K, better`, `scatter ${f(slow.T.sd, 2)} K, worse`, "the reading before the filter"],
        ["a look every 30 s", `overshoot ${f(s.overshoot, 0)} % at a look`, "the same, and all that happens between looks", "a recorder that looks more often"],
        ["jacket at its limit", `${f(BASE.setpoint - c.endT, 2)} K below the setpoint`, "the same", "the order to the jacket, which lies on its limit"]]} />
      <Text size="sm">The two dangerous rows are the quiet ones, the heat loss and the filter.  Growing swings bring somebody running.  A calm line does not.</Text>
    </Card>
  );
}

// ---- the problems -----------------------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const small = 2, tauSmall = (small * BASE.holdup) / 1000 / BASE.feed, half = wrongAt(0.5), k15 = marginGain(15), n = NOISE.rows, largest = 0.5 / n.tight.pv.sd, dry = wrongAt(0), low = wrongAt(0.3), gap = Number(f(low.u, 2)) - Number(f(dry.u, 2));
  const list: { id: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: `The reactor holds 1 L, or ${f(1000 * BASE.holdup, 0)} mol, and ${f(1000 * BASE.feed, 2)} mol/s flow through it.  A pocket in this stream holds ${small} mL.  What is its residence time, and how large is the pocket of 30 s of this chapter?`,
      a: <>{small} mL hold {g(1000 * small * BASE.holdup / 1000, 2)} mol, and {g(small * BASE.holdup, 2)}/{f(1000 * BASE.feed, 2)} = {f(tauSmall, 2)} s.  Beside a loop with a response time of {f(BASE.tau / 4, 1)} s this is nothing.  The pocket of 30 s holds 30 × {f(1000 * BASE.feed, 2)} = {f(1000 * holdupOf(30), 1)} mol, or {f(volumeOf(30), 0)} mL, an eighth of the reactor.  A slow reading from a small pocket has another cause, then: a thick wall, or a sample stream that is far smaller than the one in the plant.</> },
    { id: "p2", q: `A pocket loses 0.5 W/K to the room at ${f(WRONG.room, 0)} K, and the controller holds a reading of ${f(BASE.setpoint, 2)} K.  Where is the reactor?  Which setpoint would bring it to ${f(BASE.setpoint, 2)} K?`,
      a: <>The error is 0.5 × {f(BASE.setpoint - WRONG.room, 2)}/{f(FCP, 0)} = {f(readingError(0.5), 1)} K, so the reactor stands at {f(BASE.setpoint + readingError(0.5), 1)} K; the run gives {f(half.T, 1)}.  For the second question the reactor is known and the reading is not.  From {f(FCP, 0)} × ({f(BASE.setpoint, 2)} − x) = 0.5 × (x − {f(WRONG.room, 0)}) follows x = {f((FCP * BASE.setpoint + 0.5 * WRONG.room) / (FCP + 0.5), 1)} K.  The setpoint has to go down by {f(BASE.setpoint - (FCP * BASE.setpoint + 0.5 * WRONG.room) / (FCP + 0.5), 1)} K.  This holds only as long as the room and the flow stay as they are.</> },
    { id: "p3", q: "Find the gain that leaves a phase margin of 45° with a pocket of 15 s.  How does the allowed gain change with the pocket?",
      a: <>The pocket turns the wave by 45° at ω = 1/15 rad/s, twice the value of Example 4.  The rest of the loop has to give √2 there: Kc = 1.414 × {f(BASE.Ti, 1)}/({f(BASE.K, 3)} × 15) = {f(k15, 2)}.  That is twice the {f(marginGain(30), 2)} found for 30 s.  The allowed gain is inversely proportional to the residence time of the pocket.  A pocket of half the size buys a controller of twice the strength.</> },
    { id: "p4", q: `The noise of Example 6 scatters the reading by about ${f(n.tight.pv.sd, 2)} K.  The jacket may scatter by no more than 0.5 K.  Estimate the largest gain that can be allowed.  Which run of the table comes closest?`,
      a: <>Gain times scatter gives 0.5/{f(n.tight.pv.sd, 2)} = {f(largest, 1)} K/K.  The gentle controller has {f(BASE.gentle, 2)}, and the jacket of its run scatters by {f(n.gentle.u.sd, 2)} K.  This is a first estimate, for a controller without derivative action.  So noise can fix the gain before stability does.  What if that gain is too low for the disturbances of the plant?  A quieter sensor is the clean way out.  A filter behind a strong controller moves the trouble into the reactor, as in Example 7.  With a low gain it calms reading and jacket, and is paid with a deeper sag.</> },
    { id: "p5", q: `A last problem, with no formula given.  The panel shows ${f(BASE.setpoint, 2)} K, exactly on the setpoint, and the trend is flat.  Nobody has touched the controller.  But the jacket now rests at ${f(low.u, 2)} K.  Last month, at the same setpoint, it rested at ${f(dry.u, 2)} K.  The laboratory reports a little more B in the product.  What has happened?`,
      a: <>What can be computed: the jacket is {f(gap, 2)} K hotter, and each kelvin of jacket makes the reactor {f(BASE.K, 3)} K hotter.  If nothing else has changed, the reactor stands {f(BASE.K, 3)} × {f(gap, 2)} = {f(BASE.K * gap, 2)} K above its reading.  A pocket that loses {low.loss} W/K to the room does exactly this; its run in Example 5 gives {f(low.T - low.reading, 2)} K.  What was assumed: feed, flow and reaction are as before.  A colder feed would also ask for a hotter jacket, about {f(gap, 2)} × {f(HAND.UA, 0)}/{f(FCP, 0)} = {f((gap * HAND.UA) / FCP, 0)} K colder for this gap.  But then the reactor would be on its setpoint, and the product would not have changed.  Dirt on the jacket is no explanation either: here the reactor is hotter than its jacket and gives heat to it, so a dirty jacket would have to be colder.  What is still needed: the temperature of the feed, and a second thermometer in the reactor.  One reading of each settles the matter.</> },
  ];
  return (
    <Card id="problems" title="Five problems, each with its solution" marks={<>{runMark("the runs quoted beside the hand results")}{pageMark("each solution shows its working")}</>}>
      {list.map((p, i) => (
        <Box key={p.id} data-problem={p.id}>
          <Text size="sm"><b>{i + 1}.</b> {p.q}</Text>
          <details><summary style={{ cursor: "pointer" }}><Text span size="sm">Worked solution</Text></summary><Text size="sm" mt={4}>{p.a}</Text></details>
        </Box>
      ))}
    </Card>
  );
}

// ---- the chapter --------------------------------------------------------------------------------------------------------

const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
  ({ id, title: LOOP_INSTRUMENTS_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function LoopInstrumentsTool(): JSX.Element {
  const p = pocket(30).stats;
  const doc: LessonDoc = {
    form: "handbook",
    title: LOOP_INSTRUMENTS_TITLE,
    question: LOOP_INSTRUMENTS_OPENING,
    openingNumber: (
      <Text component="div" size="sm" data-opening-number="">
        With a pocket that answers in 30 s, the panel never shows more than {f(p.peakSeen, 1)} K above the setpoint.  A little earlier the reactor has been {f(p.peak, 1)} K above it. {runMark("one setpoint change of the loop")}
      </Text>
    ),
    steps: LOOP_INSTRUMENTS_STEPS, quiz: LOOP_INSTRUMENTS_QUIZ, limits: LOOP_INSTRUMENTS_LIMITS, predictions: [],
    blocks: [
      section("perfect-loop", 1, bench(<BaseCard />)),
      section("pocket", 2, bench(<PocketCard />)),
      section("line", 3, bench(<LineCard />)),
      section("remedies", 4, bench(<RemedyCard />)),
      section("steady-error", 5, bench(<WrongCard />)),
      section("noise", 6, bench(<NoiseCard />)),
      section("filter", 7, bench(<FilterCard />)),
      section("sample-time", 8, bench(<SamplingCard />)),
      section("limit", 9, bench(<LimitCard />)),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="loop-instruments" doc={doc} />;
}

export default LoopInstrumentsTool;
