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
  PlantTestTool -- the chapter "Test and tune" (tool id `plant-test`; BACKLOG
  C1062), handbook form.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The step tests, the fits of gain,
  time constant and dead time, the settings of the rules and the closed loops
  are native runs of copies of ctrl17_step_reaction_curve, stored in
  plantTestTable.json.  The two crossings, the hand balances, the loop by hand
  and the small list of seven pulses are page arithmetic in plantTestFacts.ts;
  the statistics of the loops and the average over the pulses are the
  recorder's.  The two controls choose recorded runs; the page starts none.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, SegmentedControl, Stack, Table, Text, Title } from "@mantine/core";

import {
  ANALYZER, BASE, FCP, FEED, FEEDS, FINE, FIT, FIT_T, HAND, HOT, GUESSES, LAG_T, LAG_X, LOG35, LOG85, LOOPS, NCP, OIL, PER_KMOL, PULSES, PULSE_PERIOD, RECIPE, RISE, RULER, RULER_SETTING, RULES, RULE_NAME, SETTINGS, SEVEN, SEVEN_OUT, SHORT, SIZES, SPOILED, STEPS, STEP_K, T35, T63, T85,
  critical, f, g, guessed, localGain, oilHeater, recipe, ruleOf, sevenMean, span, spoiled, statsOf, twoPoint, waveParts, type FeedSwing, type Guess, type RuleId, type Setting, type Stats,
} from "./plantTestFacts.js";
import { AnalyzerLoopFigure, AnalyzerTestFigure, CrossingsFigure, GuessFigure, LagsFigure, LoopFigure, PulsesFigure, RulerFigure, SpoiledFigure, StatesFigure } from "./PlantTestFigures.js";
import { PLANT_TEST_LIMITS, PLANT_TEST_OPENING, PLANT_TEST_QUIZ, PLANT_TEST_STEPS, PLANT_TEST_TITLE } from "./plantTestLesson.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const CASE = "ctrl/ctrl17_step_reaction_curve";
const runMark = (note: string): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: CASE, commit: "stored results" }} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const declared = (note: string): JSX.Element => <OriginMark of="assumption" note={note} />;
const dash = "none";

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
function Grid({ id, head, rows, mark }: { id: string; head: readonly string[]; rows: readonly (readonly string[])[]; mark?: string }): JSX.Element {
  return (
    <Box style={{ overflowX: "auto", maxWidth: "100%" }}>
      <Table withTableBorder withColumnBorders fz="xs" data-table={id}>
        <Table.Thead><Table.Tr>{head.map((h, i) => <Table.Th key={h} style={i ? undefined : FIRST}>{h}</Table.Th>)}</Table.Tr></Table.Thead>
        <Table.Tbody>{rows.map((r) => <Table.Tr key={r[0]} data-row={r[0]} style={r[0] === mark ? { fontWeight: 700, background: "var(--mantine-color-default-hover)" } : undefined}>{r.map((c, i) => <Table.Td key={head[i]} style={i ? undefined : r[0] === mark ? { ...FIRST, background: "inherit" } : FIRST}>{c}</Table.Td>)}</Table.Tr>)}</Table.Tbody>
      </Table>
    </Box>
  );
}
const Choice = ({ label, value, data, onChange }: { label: string; value: string; data: { value: string; label: string }[]; onChange: (v: string) => void }): JSX.Element =>
  <Box style={{ overflowX: "auto", maxWidth: "100%" }}><SegmentedControl size="xs" styles={{ label: { paddingBlock: 8 } }} aria-label={label} value={value} data={data} onChange={onChange} /></Box>;

// ---- sections 1 to 3 -----------------------------------------------------------------------------------

function RulerCard(): JSX.Element {
  const a = Number(f(BASE.x, 2)), b = Number(f(BASE.x5, 2)), level = a + 0.63 * (b - a), t = Math.round(T63 / 5) * 5;
  return (
    <Card id="ruler" title="Example 1. Read with a ruler"
      marks={<>{runMark("the first step of the shipped test, one point every 5 s")}{pageMark("the readings")}</>}>
      <RulerFigure />
      <Text size="sm">How far: the composition goes from {f(a, 2)} to {f(b, 2)} mol %.  That is {f(b - a, 2)} mol % for {STEP_K} K, or {f((b - a) / STEP_K, 3)} mol % per kelvin.</Text>
      <Text size="sm">How long the wait: the curve lifts off the line somewhere between 10 and 40 s.  Say 25 s.</Text>
      <Text size="sm">How long the climb: 63 % of it is done at {f(a, 2)} + 0.63 × {f(b - a, 2)} = {f(level, 2)} mol %, which the curve reaches at about {t} s.  Without the wait of 25 s, {t - 25} s remain.</Text>
      <Text size="sm">The first reading is good to about 2 %.  The second may be wrong by half of its value.  The third inherits the same seconds, but loses only a few percent by them.</Text>
    </Card>
  );
}

function CrossingsCard(): JSX.Element {
  const a = Number(f(T35, 2)), b = Number(f(T85, 2)), two = twoPoint(a, b), short = recipe(a, b), up = STEPS.x[0]!, down = STEPS.x[1]!;
  return (
    <Card id="crossings" title="Example 2. Two times, three numbers"
      marks={<>{runMark("the record and the least-squares fit of gain, time constant and dead time")}{pageMark("the two crossings on the straight line between samples, and the formula")}</>}>
      <CrossingsFigure />
      <Text size="sm">τ = ({f(b, 2)} − {f(a, 2)})/{f(LOG85 - LOG35, 4)} = {f(two.tau, 1)} s.  θ = {f(a, 2)} − {f(LOG35, 4)} × {f(two.tau, 1)} = {f(two.theta, 1)} s.  K = {f(RISE, 4)}/{STEP_K} = {f(RULER.K, 4)} mol % per K.</Text>
      <Grid id="reading" head={["reading", "K, mol % per K", "τ, s", "θ, s", "misfit, % of the change"]}
        rows={[["two crossings", f(RULER.K, 4), f(RULER.tau, 1), f(RULER.theta, 1), ""], ["fit, step up", f(up.K, 4), f(up.tau, 1), f(up.theta, 1), f(100 * up.misfit, 2)], ["fit, step back down", f(down.K, 4), f(down.tau, 1), f(down.theta, 1), f(100 * down.misfit, 2)]]} />
      <Text size="sm">Three honest readings of one reactor.  They agree on K.  They differ by {f(FIT.tau - RULER.tau, 0)} s in τ, which is little, and by {f(RULER.theta - down.theta, 0)} s in θ, which is a quarter of it.  The dead time is not a thing inside the reactor that waits to be measured.  It is the best place for a corner on a curve without corners.</Text>
      <Text size="sm">Books print the same two formulas with rounded numbers, τ = {RECIPE.span}(t₈₅ − t₃₅) and θ = {RECIPE.first} t₃₅ − {RECIPE.second} t₈₅.  They give {f(short.tau, 1)} and {f(short.theta, 1)} s here.  The {f(short.theta - two.theta, 1)} s in θ come from the rounding alone: {RECIPE.first} − {RECIPE.second} is 1.01 and not 1, so a clock that starts 100 s early adds 101 s to θ.</Text>
      <Text size="sm">Would a finer record help?  One point per second in place of one per 5 s gives θ = {f(FINE.theta, 1)} s and τ = {f(FINE.tau, 1)} s.  The points were not the problem.</Text>
    </Card>
  );
}

function LagsCard(): JSX.Element {
  return (
    <Card id="lags" title="Example 3. Both lags from the size of the vessel"
      marks={<>{runMark("temperature and composition after the same step, and the fit of each")}{pageMark("the two lags from holdup, flow, heat capacity and heat transfer of the case")}</>}>
      <LagsFigure />
      <Text size="sm">The reactor holds {f(1000 * BASE.holdup, 0)} mol of liquid at {f(HAND.cp, 0)} J/(mol K), so {f(NCP, 0)} J warm it by one kelvin.  Each kelvin of difference brings {f(HAND.UA, 0)} W through the jacket, and the feed of {f(1000 * BASE.feed, 2)} mol/s takes {f(FCP, 0)} W more.  The first lag is {f(NCP, 0)}/({f(HAND.UA, 0)} + {f(FCP, 0)}) = {f(LAG_T, 1)} s.  The fit of the temperature gives {f(FIT_T.tau, 1)} s: the heat of reaction, which grows with the temperature, slows the approach a little.</Text>
      <Text size="sm">The second lag is {f(1000 * BASE.holdup, 0)}/{f(1000 * BASE.feed, 2)} = {f(LAG_X, 0)} s.  This is the pace at which the contents are renewed.  The reaction, which uses up A, shortens it by the part of A converted, about {f(BASE.x, 0)} %, and that is left out here.  The fit of the composition gives τ = {f(FIT.tau, 1)} s and θ = {f(FIT.theta, 1)} s.  Added, the two numbers of the fit make {f(FIT.tau + FIT.theta, 0)} s, and the two lags {f(LAG_T + LAG_X, 0)} s.  The model has not lost the short lag.  It has written it down as a dead time.</Text>
      <Text size="sm">For the temperature the engine finds θ = {f(FIT_T.theta, 3)} s on a record with one point every 5 s.  Such a number cannot be told from zero.  The engine then refuses the settings of Ziegler and Nichols and of Cohen and Coon, which divide by it, and gives only those of IMC.</Text>
    </Card>
  );
}

// ---- sections 4 and 5 -------------------------------------------------------------------------------------

const AIM: Record<RuleId, string> = { zn: "quick recovery from a disturbance, some swinging allowed", cc: "the same, for plants with a long dead time", imc: "the response time that the engineer asks for, no swinging" };

function RulesCard(): JSX.Element {
  const K = Number(f(FIT.K, 4)), tau = Number(f(FIT.tau, 1)), th = Number(f(FIT.theta, 2)), kc = (0.9 * tau) / (K * th), zn = SETTINGS.zn;
  const [guess, setGuess] = useState<Guess>(20), low = guessed(GUESSES[0]), high = guessed(GUESSES[GUESSES.length - 1]!);
  return (
    <Card id="rules" title="Example 4. From one test to three controllers"
      marks={<>{runMark("the settings printed by the engine from its own fit")}{declared("λ = τ, the response time asked of IMC")}{pageMark("the first row by hand; the change of units")}</>}>
      <Text size="sm">Ziegler and Nichols by hand: Kc = 0.9 × {f(tau, 1)}/({f(K, 4)} × {f(th, 2)}) = {f(kc, 1)} K per mol %, and the integral time 3.33 × {f(th, 2)} = {f(3.33 * th, 1)} s.  In words: for an error of 1 mol % the jacket moves by {f(kc, 0)} K at once.</Text>
      <Grid id="settings" head={["rule", "made for", "Kc, K per mol %", "integral time, s", "Kc × K", "first move of the jacket for the setpoint of section 5, K"]}
        rows={RULES.map((r) => [RULE_NAME[r], AIM[r], f(SETTINGS[r].Kc, 1), f(SETTINGS[r].Ti, 1), f(SETTINGS[r].KcK, 2), f(SETTINGS[r].Kc * RISE, 1)])} />
      <Text size="sm">The product Kc × K is a pure number.  It says how strongly the loop pushes: for IMC with λ = τ it is 1, so an error moves the jacket by exactly what will remove it in the end.  The other two push {f(zn.KcK / SETTINGS.imc.KcK, 0)} times harder, and rely on taking the push back in time.</Text>
      <Text size="sm">How much of this hangs on the wait?  Example 1 took 25 s, and another person might take {GUESSES[0]} or {GUESSES[GUESSES.length - 1]}.  Choose a value.  The model is then made to pass through the record at 63 % of the climb.</Text>
      <Choice label="dead time read from the record" value={String(guess)} onChange={(v) => setGuess(Number(v) as Guess)} data={GUESSES.map((v) => ({ value: String(v), label: `θ = ${v} s` }))} />
      <GuessFigure theta={guess} />
      <Text size="sm">None of the four models is ever more than {f(100 * Math.max(...GUESSES.map((v) => guessed(v).gap)), 1)} % of the change away from the record.  Yet the gain of Ziegler and Nichols goes from {f(low.Kc, 0)} down to {f(high.Kc, 0)} K per mol %.  A line that looks good is no proof of a good θ.</Text>
      <Text size="sm">A word on units, because they are easily mixed up here.  The record of the engine holds kmol of B, and the controller reads a composition.  The vessel always holds {BASE.holdup} kmol, so 1 mol % is {g(1 / PER_KMOL, 2)} kmol.  The engine prints Kc = {f(zn.KcRaw, 0).replace(/(\d)(?=(\d{3})+$)/g, "$1 ")} K/kmol, which is the same {f(zn.Kc, 1)} K per mol %.</Text>
    </Card>
  );
}

const statRow = (name: string, s: Stats): string[] => [name, s.overshoot > 0.5 ? f(s.overshoot, 0) : dash, s.settles === null ? "not in the record" : f(s.settles, 0), s.decay === null ? dash : f(s.decay, 2), `${f(s.low, 1)} to ${f(s.high, 1)}`, f(s.iae, 0), f(s.iaeAfter!, 2)];
const STAT_HEAD = ["settings", "overshoot, %", "settled after, s", "second swing over first", "jacket, K", "area of the error, setpoint, mol % s", "area of the error, feed, mol % s"] as const;

function LoopCard(): JSX.Element {
  const [rule, setRule] = useState<RuleId>("zn"), zn = statsOf("zn"), imc = statsOf("imc"), znd = statsOf("znd"), triple = statsOf("triple");
  return (
    <Card id="loop" title="Example 5. The same setpoint, the same cold feed"
      marks={<>{runMark("closed loops from the settled reactor, jacket limited to 280 to 420 K, records of 1 s")}{pageMark("overshoot, settling time, swings and areas, read from the records")}</>}>
      <Choice label="settings" value={rule} onChange={(v) => setRule(v as RuleId)} data={RULES.map((r) => ({ value: r, label: RULE_NAME[r] }))} />
      <LoopFigure rule={rule} />
      <Grid id="loops" head={STAT_HEAD} mark={RULE_NAME[rule]}
        rows={[...RULES.map((r) => statRow(RULE_NAME[r], statsOf(r))), statRow("Ziegler and Nichols, with derivative action", znd), statRow("a fifth of the gain of Ziegler and Nichols", statsOf("fifth")), statRow("three times their gain", triple)]} />
      <Text size="sm">How to read the columns.  The overshoot is the part of the step by which the composition passes the setpoint.  The loop has settled when the error stays below 5 % of the step.  The area of the error adds up the distance to the setpoint, second by second and always as a positive number: first from the setpoint change to {FEED.at} s, then from the colder feed to the end of the run at 3000 s.</Text>
      <Text size="sm">Ziegler and Nichols need {f(zn.settles!, 0)} s and swing the jacket over {f(zn.high - zn.low, 0)} K for a final move of {STEP_K} K.  IMC needs {f(imc.settles!, 0)} s and swings it over {f(imc.high - imc.low, 1)} K.  After the colder feed the areas are {f(zn.iaeAfter!, 2)} and {f(imc.iaeAfter!, 2)} mol % s: IMC leaves {f(imc.iaeAfter! / zn.iaeAfter!, 0)} times as much error.  A quick repair is the job Ziegler and Nichols had in mind.</Text>
      <Text size="sm">A second swing of {f(zn.decay!, 2)} of the first is far from the quarter that the rule aims at.  Even three times the gain settles, although the jacket then runs into both of its limits.  With two lags and no true delay, this loop is hard to upset.  The next section adds what upsets it.</Text>
    </Card>
  );
}

// ---- section 6 ---------------------------------------------------------------------------------------------

function AnalyzerCard(): JSX.Element {
  const a = ANALYZER.fit, zn = SETTINGS.zn, tiny = SIZES[0]!.K, c = critical(tiny, zn, ANALYZER.line)!, q = waveParts(c.w, tiny, zn, ANALYZER.line), p = ANALYZER.old.peaks.map((q) => q[1]! - ANALYZER.old.step);
  const wave = (name: string, K: number, s: Setting): string[] => { const v = critical(K, s, ANALYZER.line)!; return [name, f(K, 4), f(s.Kc, 1), f(s.Ti, 1), f(v.w, 5), f(v.gain, 2)]; };
  return (
    <Card id="analyzer" title="Example 6. Sixty seconds late"
      marks={<>{runMark("the test and the loops with five stirred vessels of 12 s after the reactor, the controller reading the last one")}{pageMark("the loop by hand from the two lags of Example 3 and the five of the line")}</>}>
      <AnalyzerTestFigure />
      <Grid id="line-fit" head={["test read at", "K, mol % per K", "τ, s", "θ, s", "Kc of Ziegler and Nichols, K per mol %"]}
        rows={[["the reactor", f(FIT.K, 4), f(FIT.tau, 0), f(FIT.theta, 0), f(zn.Kc, 1)], ["the analyzer", f(a.K, 4), f(a.tau, 0), f(a.theta, 0), f(ANALYZER.settings.zn.Kc, 1)]]} />
      <Text size="sm">The line holds the sample for 60 s, and θ has grown by {f(a.theta - FIT.theta, 0)} s.  The gain that the rule allows falls to {f(ANALYZER.settings.zn.Kc / zn.Kc, 1)} of the old one.</Text>
      <AnalyzerLoopFigure />
      <Text size="sm">With the old settings the first three swings rise {f(p[0]!, 3)}, {f(p[1]!, 3)} and {f(p[2]!, 2)} mol % above the setpoint.  Each is {f(p[1]! / p[0]!, 1)} and {f(p[2]! / p[1]!, 1)} times the one before.  After {ANALYZER.old.leaves} s the reactor leaves the range of its data.  With the full change of the setpoint it does so after {f(ANALYZER.old.fullLeaves, 0)} s, and that run is not drawn.</Text>
      <Text size="sm">The same by hand.  A slow wave goes round the loop: through the controller, through the two lags of the reactor, through the five vessels.  Each lag turns it back by an angle and shrinks it.  At {f(c.w, 5)} radians per second the angles add to half a turn, so the correction arrives upside down.</Text>
      <Text size="sm">How large is it then?  The setpoint moved by only {ANALYZER.old.step} mol %, so the gain is the one of a small step, {f(tiny, 4)} mol % per K (Example 9), and not the {f(FIT.K, 4)} of the 5 K step.  K × Kc is {f(tiny, 4)} × {f(zn.Kc, 1)} = {f(q.push, 2)}.  The integral part multiplies it by {f(q.integral, 2)}.  The lags of {f(LAG_T, 1)} and {f(LAG_X, 0)} s leave {f(q.lags[0], 2)} and {f(q.lags[1], 3)} of the wave, and the five vessels {f(q.line, 3)}.  The product is {f(c.gain, 1)}.  Anything above 1 grows.</Text>
      <Grid id="wave" head={["settings", "K, mol % per K", "Kc, K per mol %", "integral time, s", "half a turn at, rad/s", "size of the wave that comes back"]}
        rows={[wave("old, Ziegler and Nichols", tiny, zn), ...RULES.map((r) => wave(`new, ${RULE_NAME[r]}`, a.K, ANALYZER.settings[r]))]} />
      <Text size="sm">With the new settings the wave comes back smaller, and it dies.  Those rows use the gain of the 5 K step, because those runs make the full change.  Without the line the two lags of the reactor never add to half a turn at all, which is why three times the gain still settled in Example 5.</Text>
      <Grid id="line-loops" head={STAT_HEAD} rows={RULES.map((r) => statRow(`${RULE_NAME[r]}, new test`, ANALYZER.loops[r].stats))} />
      <Text size="sm">Now the dead time is over a third of τ, and most of it is a real delay.  Cohen and Coon, who had such plants in mind, get the quarter they aim at: {f(ANALYZER.loops.cc.stats.decay!, 2)}.</Text>
    </Card>
  );
}

// ---- section 7 ---------------------------------------------------------------------------------------------

function PulsesCard(): JSX.Element {
  const c = [0, 1, 2].map((k) => Math.round(7 * sevenMean(k))), late = c[2]!, local = localGain(), sign = (v: number): string => (v > 0 ? `+${v}` : `−${-v}`);
  return (
    <Card id="pulses" title="Example 7. Seven pulses by hand, and then 127"
      marks={<>{declared("the plant of seven moves is invented for the hand calculation")}{runMark("three periods of 127 moves of 30 s, ±2.5 K about 320 K, on the jacket; the second period is read")}{pageMark("the average over the pulses, computed when the run was recorded; the gain from the steady balances")}</>}>
      <Text size="sm">An invented plant answers a pulse of 1 K with 2 units at once and 1 unit one move later.  The list has seven moves and repeats.</Text>
      <Grid id="seven" head={["move", ...SEVEN.map((_, i) => String(i + 1))]} rows={[["sign", ...SEVEN.map(sign)], ["output", ...SEVEN_OUT.map(sign)]]} />
      <Text size="sm">Move 4 is down after an up, so the output is −2 + 1 = −1.  Now forget the plant and keep the table.  Multiply each sign by the output of the same move and add: the sum is {c[0]}.  Multiply each sign by the output one move later: {c[1]}.  From two to six moves later: always {f(late, 0)}.  Seven moves later the list begins again, and so do the sums.  Divide by 7 for the averages.  The value from two to six is the level at which the answer has died, and it is taken away: ({c[0]} + 3)/7 = {c[0]! + 3}/7 and ({c[1]} + 3)/7 = {c[1]! + 3}/7.  Times 7/8, these are {(c[0]! - late) / 8} and {(c[1]! - late) / 8}.  The plant has been found again, without ever holding it still.</Text>
      <PulsesFigure />
      <Grid id="cost" head={["test", "largest move of B, % of its value", "time needed for the reading, s", "gain, mol % per K"]}
        rows={[["one step of 5 K", f(100 * RISE / BASE.x, 0), "3000", f(FIT.K, 4)], ["127 pulses of 2.5 K, twice", f(100 * Math.abs(PULSES.largest) / BASE.x, 0), f(2 * PULSE_PERIOD, 0), f(PULSES.K, 4)], ["one step of 1 K", f(100 * SIZES[0]!.K / BASE.x, 0), "3000", f(SIZES[0]!.K, 4)]]} />
      <Text size="sm">The pulses give a gain {f(100 * (1 - PULSES.K / FIT.K), 0)} % below that of the 5 K step.  Which one is right for the normal state?  The steady balances of the reactor, differentiated at 320 K, give {f(local, 4)}.  The pulses gave {f(PULSES.K, 4)}.</Text>
      <Text size="sm">The last row spoils the triumph a little.  A single step of 1 K moves the product no more than the pulses, takes less time and reads almost the same gain.  That works here because nothing else moves.  In a restless plant 1 K would drown, while an average over 127 moves can cancel much of what does not follow the list.</Text>
    </Card>
  );
}

// ---- section 8 ---------------------------------------------------------------------------------------------

function SpoiledCard(): JSX.Element {
  const [feed, setFeed] = useState<FeedSwing>(3), ten = spoiled(10).days!, three = spoiled(3).days!, zn = span(three.zn), wide = span(ten.zn), none = ten.zn.filter((v) => v === null).length;
  const pair = (v: readonly (number | null)[], d: number): string => { const [a, b] = span(v); return `${f(a, d)} to ${f(b, d)}`; };
  return (
    <Card id="spoiled" title="Example 8. Thirty-one days"
      marks={<>{runMark("the 5 K step while the feed temperature follows a list of 31 moves of 60 s, started at each of its moves; fits with the limit for rest opened")}{declared("the size and the rhythm of the jumps in the feed")}</>}>
      <Choice label="jumps of the feed temperature" value={String(feed)} onChange={(v) => setFeed(Number(v) as FeedSwing)} data={FEEDS.map((v) => ({ value: String(v), label: v ? `feed ± ${v} K` : "quiet feed" }))} />
      <SpoiledFigure feed={feed} />
      <Grid id="days" mark={feed ? `± ${feed}` : "quiet"} head={["feed, K", "K, mol % per K", "τ, s", "θ, s", "Kc of Ziegler and Nichols, K per mol %", "tests refused by the engine"]}
        rows={SPOILED.map((s) => (s.days ? [`± ${s.feed}`, pair(s.days.K, 3), pair(s.days.tau, 0), pair(s.days.theta, 0), pair(s.days.zn, 0), `${s.days.refused} of 31`] : ["quiet", f(s.fit.K, 3), f(s.fit.tau, 0), f(s.fit.theta, 0), f(s.zn.Kc, 0), "0"]))} />
      <Text size="sm">Jumps of 3 K in the feed are smaller than the step of 5 K in the jacket, and they act through a much smaller flow of heat, {f(FCP, 0)} W per kelvin against {f(HAND.UA, 0)}.  Still the gain of the controller comes out anywhere between {f(zn[0], 0)} and {f(zn[1], 0)} K per mol %, with {f(SETTINGS.zn.Kc, 0)} as the undisturbed value.  With 10 K the range is {f(wide[0], 0)} to {f(wide[1], 0)}, and that is the range of {31 - none} days only.  On the other {none} the fit finds so little dead time that the rule cannot be used.</Text>
      <Text size="sm">Which number suffers most?  K moves least.  θ suffers most, and the fast rules divide by it.  The reading that was hardest with the ruler is also the first one that a disturbance destroys.</Text>
      <Text size="sm">Impatience spoils a test too.  Stopped {SHORT[0]!.held} s after the step, the composition was still moving by {f(100 * SHORT[0]!.metric, 1)} % of its change at the end of the record, and after {SHORT[1]!.held} s by {f(100 * SHORT[1]!.metric, 1)} %.  The engine refused both.  The end of the climb is needed for K, and everything else is measured against it.</Text>
    </Card>
  );
}

// ---- section 9 ---------------------------------------------------------------------------------------------

function StatesCard(): JSX.Element {
  const zn = HOT.loops.zn, imc = HOT.loops.imc, up = STEPS.x[2]!, down = STEPS.x[3]!, edge = critical(HOT.fit.K, ANALYZER.settings.zn, ANALYZER.line)!.gain;
  return (
    <Card id="states" title="Example 9. The same reactor, 20 K hotter"
      marks={<>{runMark("steps of 1 to 20 K from the same state, a step of 1 K at 340 K, and four closed loops")}{pageMark("ratios; the wave round the loop with the gain read at 340 K and the lags of 320 K")}</>}>
      <StatesFigure />
      <Grid id="sizes" head={["step of the jacket", "K, mol % per K", "τ, s", "θ, s"]}
        rows={[...SIZES.map((s) => [`320 to ${320 + s.du} K`, f(s.K, 4), f(s.tau, 0), f(s.theta, 0)]), ["340 to 320 K", f(down.K, 4), f(down.tau, 0), f(down.theta, 0)], ["340 to 341 K", f(HOT.fit.K, 4), f(HOT.fit.tau, 0), f(HOT.fit.theta, 0)]]} />
      <Text size="sm">From 1 to 20 K the gain grows from {f(SIZES[0]!.K, 3)} to {f(SIZES[4]!.K, 3)}.  Up and down between 320 and 340 K give the same gain, as they must, because they join the same two states.  They do not give the same dead time: {f(up.theta, 0)} s up and {f(down.theta, 0)} s down.</Text>
      <Text size="sm">At 340 K the reactor answers a small step with {f(HOT.fit.K, 3)} mol % per K, {f(HOT.fit.K / SIZES[0]!.K, 1)} times the value at 320 K.  The Ziegler and Nichols settings overshoot by {f(zn.base.stats.overshoot, 0)} % at the first state and by {f(zn.hot.stats.overshoot, 0)} % at the second, and the second swing grows from {f(zn.base.stats.decay!, 2)} to {f(zn.hot.stats.decay!, 2)} of the first.</Text>
      <Text size="sm">With the IMC settings the change is welcome.  They were slow, and the larger gain of the reactor makes the loop faster: it settles in {f(imc.hot.stats.settles!, 0)} s in place of {f(imc.base.stats.settles!, 0)}, and still without overshoot.</Text>
      <Text size="sm">With the sample line there is less room.  The wave of Example 6, sent round the loop with the settings of the new test, comes back {f(critical(ANALYZER.fit.K, ANALYZER.settings.zn, ANALYZER.line)!.gain, 2)} times as large at the first state.  With the gain of 340 K in its place the number is {f(edge, 2)}, just below the 1 at which a swing no longer dies.  A gain 2 % larger would reach it.</Text>
    </Card>
  );
}

// ---- the problems --------------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const a = Number(f(T35, 2)), b = Number(f(T85, 2)), tau = Number(f(twoPoint(a, b).tau, 1)), th = Number(f(twoPoint(a, b).theta, 1)), K = Number(f(FIT.K, 4)), kc = (0.9 * tau) / (K * th), oil = oilHeater(), ruler = LOOPS.ruler.stats, zn = statsOf("zn"), guess = ruleOf("zn", FIT.K, FIT.tau, FIT.theta + 60), real = ANALYZER.settings.zn;
  const list: { id: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: `Take the two crossings, ${f(a, 2)} and ${f(b, 2)} s, and K = ${f(K, 4)} mol % per K.  Find the settings of Ziegler and Nichols.  They differ from those of Example 4.  What does the difference say about the method?`,
      a: <>τ = {f(tau, 1)} s and θ = {f(th, 1)} s, as in Example 2.  Kc = 0.9 × {f(tau, 1)}/({f(K, 4)} × {f(th, 1)}) = {f(kc, 1)} K per mol %, and the integral time 3.33 × {f(th, 1)} = {f(3.33 * th, 0)} s.  The fit gave {f(SETTINGS.zn.Kc, 1)} and {f(SETTINGS.zn.Ti, 0)}, so the gain is {f(100 * (1 - RULER_SETTING.Kc / SETTINGS.zn.Kc), 0)} % lower.  The {f(th - FIT.theta, 0)} s between the two values of θ do nearly all of that.  Neither value is the true one, because θ belongs to the model and not to the reactor.  Two sound readings of one clean record differ by this much; a disturbed record is worse, as Example 8 shows.  Does it matter?  The loop with the hand settings overshoots by {f(ruler.overshoot, 0)} % and settles in {f(ruler.settles!, 0)} s, against {f(zn.overshoot, 0)} % and {f(zn.settles!, 0)} s.  A loop with some reserve forgives such a difference.</> },
    { id: "p2", q: "The jacket may not go above 330 K.  Which settings of the table in Example 5 can be used as they are?",
      a: <>The column of the jacket decides.  IMC reaches {f(statsOf("imc").high, 1)} K and can be used.  A fifth of the gain of Ziegler and Nichols reaches {f(statsOf("fifth").high, 1)} K, just too much.  All the others go far above.  A limit in the controller would hold the jacket at 330 K, but the loop would then no longer be the one of the table.</> },
    { id: "p3", q: "An analyzer with a line of 60 s is on order.  Estimate the new gain of Ziegler and Nichols before it arrives.",
      a: <>Add the 60 s to the dead time: θ = {f(FIT.theta, 1)} + 60 = {f(FIT.theta + 60, 1)} s.  K and τ stay.  Kc = 0.9 × {f(FIT.tau, 1)}/({f(FIT.K, 4)} × {f(FIT.theta + 60, 1)}) = {f(guess.Kc, 1)} K per mol %.  The test through the line gave {f(real.Kc, 1)}.  The estimate is good enough to start with.  The test is still worth making, because a real analyzer also needs time to analyze.</> },
    { id: "p4", q: "For a larger plant with τ = 40 min somebody proposes the same list, 127 moves of 30 s.  What goes wrong, and how can it be repaired?",
      a: <>The list lasts 127 × 0.5 = 63.5 min.  The answer to one pulse needs about 5τ = 200 min to die.  When the list starts again, the plant is still answering the previous round, and the average mixes the two.  The answer never dies before the next round begins.  The list has to last longer than 200 min.  With 127 moves each one must last more than 200/127 = {f(200 / 127, 1)} min; 2 or 3 min are a sensible choice.  Single moves of 30 s would also be too short to be seen by so slow a plant.</> },
    { id: "p5", q: `A last problem, with no formula given.  Steam heats an oil.  With the loop open, the valve was opened ${OIL.step} % further.  The oil left ${OIL.rise} °C hotter in the end.  It had done 35.3 % of this after ${OIL.t35} s and 85.3 % after ${OIL.t85} s.  The recorder keeps one value every ${OIL.record} s.  The oil must not go more than 1 °C above a new setpoint.  What should be typed into the controller for a first trial?`,
      a: <>What can be computed: K = {OIL.rise}/{OIL.step} = {f(oil.K, 2)} °C per %, τ = ({OIL.t85} − {OIL.t35})/{f(LOG85 - LOG35, 4)} = {f(oil.tau, 1)} s and θ = {OIL.t35} − {f(LOG35, 4)} × {f(oil.tau, 1)} = {f(oil.theta, 1)} s.  The limit on the overshoot rules out the two settings that accept swings, so IMC is the choice.  With λ = τ it gives Kc = 1/K = {f(oil.imc.Kc, 2)} % per °C and an integral time of {f(oil.tau, 1)} + {f(oil.theta, 1)}/2 = {f(oil.imc.Ti, 0)} s.  Ziegler and Nichols would give {f(oil.zn.Kc, 2)}.  What had to be assumed: the oil was at rest before the step, nothing else moved, the last value was final, and the plant answers a setpoint change like this step.  What is still needed: a record from before the step, a second test in the other direction, and the oil flow at which the loop will work.  The slow recorder counts as well.  If the first crossing was in truth {OIL.record} s earlier, θ is {f(oil.theta - oil.early, 0)} s shorter.  That raises the gain of Ziegler and Nichols by {f(100 * (ruleOf("zn", oil.K, oil.t2, oil.early).Kc / oil.zn.Kc - 1), 0)} % and leaves the gain of IMC as it was.  The trial begins with a small setpoint change, far from any limit.</> },
  ];
  return (
    <Card id="problems" title="Five problems, each with its solution" marks={<>{runMark("the fits, the settings and the loops")}{declared("the plants of Problems 4 and 5")}{pageMark("each solution shows its working")}</>}>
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
  ({ id, title: PLANT_TEST_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function PlantTestTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: PLANT_TEST_TITLE,
    question: PLANT_TEST_OPENING,
    openingNumber: (
      <Text component="div" size="sm" data-opening-number="">
        One step of {STEP_K} K on the jacket gives three numbers, and three well-known rules turn them into controllers whose gains lie between {f(SETTINGS.imc.Kc, 0)} and {f(SETTINGS.cc.Kc, 0)} kelvin per mol %.  All of them hold the reactor.  With an analyzer one minute away, the strong ones no longer do. {runMark("the test, the rules and the closed loops")}
      </Text>
    ),
    steps: PLANT_TEST_STEPS, quiz: PLANT_TEST_QUIZ, limits: PLANT_TEST_LIMITS, predictions: [],
    blocks: [
      section("ruler", 1, bench(<RulerCard />)),
      section("crossings", 2, bench(<CrossingsCard />)),
      section("lags", 3, bench(<LagsCard />)),
      section("rules", 4, bench(<RulesCard />)),
      section("loop", 5, bench(<LoopCard />)),
      section("analyzer", 6, bench(<AnalyzerCard />)),
      section("pulses", 7, bench(<PulsesCard />)),
      section("spoiled", 8, bench(<SpoiledCard />)),
      section("states", 9, bench(<StatesCard />)),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="plant-test" doc={doc} />;
}

export default PlantTestTool;
