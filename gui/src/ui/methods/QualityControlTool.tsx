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
/*---------------------------------------------------------------------------*\
  QualityControlTool -- the chapter "Quality control" (tool id
  `quality-control`; BACKLOG C416), handbook form.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The CO of every lot is a native
  run of a copy of pfr02_reversible_wgs with four declared random inputs, stored
  in qualityControlTable.json.  Means, indices, charts, run lengths and the
  factors of the charts are page arithmetic in qualityControlFacts.ts.  The
  controls choose recorded lots or count them again; no lot is made on the page.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, SegmentedControl, Stack, Table, Text, Title } from "@mantine/core";

import {
  AS_RUN, BASE, CONTROL, CO_FEED, CONSTANTS, CURVE_ACTIVITY, CURVE_T, DRIFT, DRIFT_SPEC, FAILED, INPUTS, INPUT_NAME, LIMIT, LIMIT_KNOB, ONLY, SCATTER, SETS, SLOPES, TAMPER, TAMPER_SPEC, WIDER_LIMIT, WINDOW,
  above, averagesAndRanges, below, bend, bissell, coAt, coin, constantsFor, correlation, countError, cpkOf, cpkUpper, driftActivity, f, g, gaussFails, inputOf, mean, middle, paired, runAbove, runLength, sBySlopes, sRange, samples, sd, share, signalChance, singles, skewness, slopeStep, upperTail, type SetId,
} from "./qualityControlFacts.js";
import { CloudsFigure, ChartsFigure, DriftFigure, LotsFigure, PROPOSALS, ProposalsFigure, SamplesFigure, TailFigure, TamperFigure, TwoLimitsFigure, ValleyFigure, valleySet, type Moving } from "./QualityControlFigures.js";
import { QUALITY_LIMITS, QUALITY_OPENING, QUALITY_QUIZ, QUALITY_STEPS, QUALITY_TITLE } from "./qualityControlLesson.js";
import { KnobSlider } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const CASE = "steady/reactors/pfr02_reversible_wgs";
const runMark = (note: string): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: CASE, commit: "stored results" }} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const declared = (note: string): JSX.Element => <OriginMark of="assumption" note={note} />;
const SCATTERS = "the scatter of the four inputs (6 K, 0.5 %, 1 %, 5 %) is declared by the chapter";

const N = AS_RUN.length, M = mean(AS_RUN), S = sd(AS_RUN), CPK = cpkOf(AS_RUN, LIMIT);
const pct = (k: number, n: number, d = 2): string => f((100 * k) / n, d);
/** A count of rare events with its uncertainty. */
const count = (k: number): string => `${k} ± ${f(countError(k), 0)}`;
const lots = (k: number): string => `${k} ${k === 1 ? "lot" : "lots"}`;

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
const Choice = ({ label, value, data, onChange }: { label: string; value: string; data: { value: string; label: string }[]; onChange: (v: string) => void }): JSX.Element =>
  <Box style={{ overflowX: "auto", maxWidth: "100%" }}><SegmentedControl size="xs" aria-label={label} value={value} data={data} onChange={onChange} /></Box>;

// ---- sections 1 to 3 -----------------------------------------------------------------------------------

function LotsCard(): JSX.Element {
  const five = AS_RUN.slice(0, 5), m = Number(mean(five).toFixed(3)), d = five.map((v) => v - m), sum = d.reduce((s, v) => s + v * v, 0);
  return (
    <Card id="lots" title="Example 1. Five lots by hand"
      marks={<>{runMark(`${N} lots, one run each, with ${CO_FEED} kmol/h of CO and ${BASE.steam} kmol/h of steam at ${BASE.T} K and 10 bar as set points`)}{declared(SCATTERS)}{pageMark("mean and standard deviation")}</>}>
      <LotsFigure />
      <Grid id="five" head={["lot", "CO, %", "minus the mean", "square"]} rows={five.map((v, i) => [String(i + 1), f(v, 3), f(d[i]!, 3), f(d[i]! ** 2, 4)])} />
      <Text size="sm">The mean of the five is {f(m, 3)} % CO.  The squares add to {f(sum, 4)}.  Divided by 4 this gives {f(sum / 4, 4)}, and the square root is s = {f(sd(five), 3)} % CO.  All {N} lots give a mean of {f(M, 3)} and a standard deviation of {f(S, 3)}.  The five lots were close in the mean and {f(100 * (1 - sd(five) / S), 0)} % low in the standard deviation.</Text>
      <Text size="sm">In the first hundred lots {above(AS_RUN.slice(0, 100), LIMIT) === 0 ? "none passes" : `${lots(above(AS_RUN.slice(0, 100), LIMIT))} pass`} the limit of {LIMIT} %.  In all {N} there are {FAILED.length} that do.  A hundred lots can look perfect while one lot in {f(N / FAILED.length, 0)} is bad.</Text>
    </Card>
  );
}

function SamplesCard(): JSX.Element {
  const [n, setN] = useState("5"), five = samples(AS_RUN, 5).map(sd), low = Math.min(...five), high = Math.max(...five);
  return (
    <Card id="samples" title="Example 2. Forty samples of the same process"
      marks={<>{runMark("the lots of Example 1, cut into consecutive samples")}{pageMark("standard deviation of each sample; the Gaussian range from the chi-square distribution")}</>}>
      <Choice label="lots in a sample" value={n} onChange={setN} data={["5", "25", "100"].map((v) => ({ value: v, label: `${v} lots` }))} />
      <SamplesFigure n={Number(n)} />
      <Grid id="samples" mark={n} head={["lots in a sample", "samples", "middle 95 % of the standard deviations", "the same for Gaussian lots", "standard error of the mean"]}
        rows={[5, 25, 100].map((k) => { const s = samples(AS_RUN, k).map(sd), q = middle(s), r = sRange(k); return [String(k), String(s.length), `${f(q[0], 3)} to ${f(q[1], 3)}`, `${f(S * r[0], 3)} to ${f(S * r[1], 3)}`, f(S / Math.sqrt(k), 3)]; })} />
      <Text size="sm">The reactor never changed.  Its samples of five lots still gave standard deviations between {f(low, 3)} and {f(high, 3)}, a factor of {f(high / low, 0)}.  Samples of 100 lots stay between {f(middle(samples(AS_RUN, 100).map(sd))[0], 2)} and {f(middle(samples(AS_RUN, 100).map(sd))[1], 2)} in 95 % of the cases.  That is wider than the Gaussian range, because the few high lots of the tail fall into some samples and not into others.</Text>
    </Card>
  );
}

function TwoLimitsCard(): JSX.Element {
  const here = AS_RUN.slice(WINDOW - 1, WINDOW + 99), inside = here.flatMap((v, i) => (v > LIMIT && v <= CONTROL.high ? [WINDOW + i] : [])), out = here.flatMap((v, i) => (v > CONTROL.high ? [WINDOW + i] : [])), of = (i: number): string => `lot ${i} with ${f(AS_RUN[i - 1]!, 3)} %`, list = (v: string[]): string => (v.length > 1 ? `${v.slice(0, -1).join(", ")} and ${v[v.length - 1]!}` : v.join(""));
  const high = above(AS_RUN, CONTROL.high), low = below(AS_RUN, CONTROL.low), expected = N * upperTail(3);
  return (
    <Card id="two-limits" title="Example 3. Bad lot, or signal?"
      marks={<>{runMark("a hundred consecutive lots")}{declared(`the customer's limit of ${LIMIT} %`)}{pageMark("mean plus and minus three standard deviations of all lots")}</>}>
      <TwoLimitsFigure from={WINDOW} limits={CONTROL} />
      <Text size="sm">The control limits are {f(M, 3)} ± 3 × {f(S, 3)}, that is {f(CONTROL.low, 2)} and {f(CONTROL.high, 2)} %.  Between the two upper lines lie {list(inside.map(of))}.  These lots go back to the plant, and a search for a cause would find nothing.  Above both lines lie {list(out.map(of))}.</Text>
      <Text size="sm">Is a point outside always a sign of change?  Nothing changed in these {N} lots.  Still, {high} of them lie above the upper control limit and {low === 0 ? "none" : low} below the lower one.  Gaussian lots would give about {f(expected, 0)} on each side.  The tail of this process makes its own false alarms.</Text>
    </Card>
  );
}

// ---- section 4 -------------------------------------------------------------------------------------------

function CapabilityCard(): JSX.Element {
  const t = { low: 190, high: 210, mean: 203, s: 2.5 }, cp = (t.high - t.low) / (6 * t.s), cpk = (t.high - t.mean) / (3 * t.s), centered = 10 / (3 * t.s), m = Number(M.toFixed(3)), s = Number(S.toFixed(3));
  const n25 = samples(AS_RUN, 25).map((q) => cpkOf(q, LIMIT)), q25 = middle(n25);
  return (
    <Card id="capability" title="Example 4. Tablets, and then the reactor"
      marks={<>{declared("the tablets are a hand example with invented numbers")}{runMark(`the ${N} lots of the reactor`)}{pageMark("indices, their standard error after Bissell, and the area of the Gaussian tail")}</>}>
      <Text size="sm">Tablets must weigh 200 ± 10 mg.  A press makes them with a mean of {t.mean} mg and a standard deviation of {t.s} mg.  The width allowed is 20 mg and the width used is 6 × {t.s} = 15 mg, so the first index is 20/15 = {f(cp, 2)}.  The nearer limit is {t.high} mg.  The second index is ({t.high} − {t.mean})/(3 × {t.s}) = 7/7.5 = {f(cpk, 2)}.  The press is precise and badly centered.  Set to 200 mg, it would reach {f(centered, 2)} on both.</Text>
      <TailFigure />
      <Text size="sm">The reactor has one limit.  Its index is ({LIMIT} − {f(m, 3)})/(3 × {f(s, 3)}) = {f(CPK, 2)}.  With {N} lots the standard error is {f(bissell(CPK, N), 3)}; with 25 lots it would be {f(bissell(CPK, 25), 2)}, and samples of 25 of these very lots gave indices from {f(q25[0], 2)} to {f(q25[1], 2)}.</Text>
      <Text size="sm">A Gaussian process with this index puts {f(100 * gaussFails(CPK), 2)} % of its lots above the limit, about {f(N * gaussFails(CPK), 0)} in {N}.  The reactor put {count(FAILED.length)} there, or {pct(FAILED.length, N)} ± {pct(countError(FAILED.length), N)} %.  The ± is the square root of the count, the usual uncertainty of a number of rare events.  The gap between {f(N * gaussFails(CPK), 0)} and {FAILED.length} is far larger.  The index is right about the mean and the width, and wrong about the tail.</Text>
    </Card>
  );
}

// ---- section 5 -------------------------------------------------------------------------------------------

function ValleyCard(): JSX.Element {
  const [moving, setMoving] = useState<Moving>("T"), c = bend(537, "T"), only = SETS.onlyT, base = SLOPES["537"].base, at = (t: 537 | 550): readonly number[] => SETS[valleySet(t, moving)];
  const cold = coAt(519), hot = coAt(555);
  return (
    <Card id="valley" title="Example 5. The same bell at two set points"
      marks={<>{runMark("the curve from runs 2 K apart; lots with the temperature alone and with all four inputs; two runs on either side of each set point for the slopes")}{declared(SCATTERS)}{pageMark("slopes from differences of runs; squares added; the valley rule")}</>}>
      <Choice label="inputs that move" value={moving} onChange={(v) => setMoving(v as Moving)} data={[{ value: "T", label: "temperature alone" }, { value: "all", label: "all four inputs" }]} />
      <ValleyFigure moving={moving} />
      <Text size="sm">In the figure the lots at 537 K have a mean of {f(mean(at(537)), 2)} % and a skewness of {f(skewness(at(537)), 1)}.  Those at 550 K have {f(mean(at(550)), 2)} % and {f(skewness(at(550)), 1)}.  The skewness is zero for a symmetric cloud and positive for a tail on the high side.  Above {LIMIT} % lie {pct(above(at(537), LIMIT), at(537).length, 1)} % of the lots at 537 K and {pct(above(at(550), LIMIT), at(550).length, 0)} % of those at 550 K.</Text>
      <Text size="sm">The two walls are not equally steep.  Eighteen kelvin below the set point, three standard deviations, the CO is {f(cold, 2)} %.  Eighteen kelvin above, it is {f(hot, 2)} %.  At 537 K it is {f(base, 2)} %.</Text>
      <Grid id="slopes" head={["set point, K", ...INPUTS.map((k) => `slope × scatter, ${INPUT_NAME[k]}`), "s by slopes, % CO", "s of the lots, % CO"]}
        rows={([537, 550] as const).map((t) => [String(t), ...INPUTS.map((k) => f(slopeStep(t, k), 3)), f(sBySlopes(t), 3), f(sd(SETS[t === 537 ? "asRun" : "at550"]), 3)])} />
      <Text size="sm">Each number in the middle columns is what one standard deviation of that input does to the CO.  At 550 K their squares add to {f(sBySlopes(550) ** 2, 4)}, and the root is {f(sBySlopes(550), 3)}.  The lots gave {f(sd(SETS.at550), 3)}.  At 537 K the rule gives {f(sBySlopes(537), 3)} and the lots {f(S, 3)}: the rule sees {f(100 * sBySlopes(537) / S, 0)} % of the scatter and none of the tail.</Text>
      <Text size="sm">The valley rule repairs most of it.  One standard deviation of temperature raises the CO by c = {f(c, 3)} % on average over the hot and the cold side.  The rule predicts that the mean moves up by {f(c, 3)} and that s = √2 × {f(c, 3)} = {f(Math.SQRT2 * c, 3)}.  The {only.length} lots with the temperature alone moved up by {f(mean(only) - base, 3)} and have s = {f(sd(only), 3)}.  The lots are a little wider than the rule, because the cold wall is steeper than a parabola.</Text>
    </Card>
  );
}

// ---- section 6 -------------------------------------------------------------------------------------------

function SharesCard(): JSX.Element {
  const T = AS_RUN.map((_, i) => inputOf("T", i)), col = (k: (typeof INPUTS)[number]): number[] => AS_RUN.map((_, i) => inputOf(k, i)), squares = T.map((t) => (t - BASE.T) ** 2);
  const far = FAILED.filter((i) => Math.abs(T[i]! - BASE.T) > 1.5 * SCATTER.T).length, coldOnes = FAILED.filter((i) => T[i]! < BASE.T).length, all = T.filter((t) => Math.abs(t - BASE.T) > 1.5 * SCATTER.T).length;
  const rows = INPUTS.map((k) => { const y = SETS[ONLY[k]]; return [INPUT_NAME[k], f(sd(y), 3), f(100 * share(k), 0), `${above(y, LIMIT)} of ${y.length}`, f(correlation(col(k), AS_RUN), 2)]; });
  return (
    <Card id="shares" title="Example 6. One input at a time"
      marks={<>{runMark(`four sets of ${SETS.onlyT.length} lots with one input moving, and the ${N} lots with all`)}{declared(SCATTERS)}{pageMark("variances and correlation coefficients")}</>}>
      <CloudsFigure />
      <Grid id="shares" head={["input that moves", "s of the lots, % CO", "share of the variance, %", "lots above 6.5 %", "correlation with CO, all inputs moving"]} rows={rows} />
      <Text size="sm">The steam flow makes {f(100 * share("steam"), 0)} % of the variance and the temperature {f(100 * share("T"), 0)} %.  The four shares add to {f(100 * INPUTS.reduce((s, k) => s + share(k), 0), 0)} %.  The rest comes from inputs that act together and from the error of {SETS.onlyT.length} lots.</Text>
      <Text size="sm">Now the bad lots.  Of the {FAILED.length} lots above the limit, {far} ran more than {f(1.5 * SCATTER.T, 0)} K away from the set point, and {coldOnes} of the {FAILED.length} ran cold.  Only {pct(all, N, 0)} % of all lots were that far away.  Steam, pressure and catalyst decide which of the cold lots fail.  The temperature decides that some do.</Text>
      <Text size="sm">The correlation coefficient of the temperature is {f(correlation(T, AS_RUN), 2)}.  Take the square of its deviation instead of the deviation itself, and the coefficient is {f(correlation(squares, AS_RUN), 2)}.  The effect was there all the time, in a shape that a straight line cannot see.</Text>
    </Card>
  );
}

// ---- section 7 -------------------------------------------------------------------------------------------

function ProposalsCard(): JSX.Element {
  const [set, setSet] = useState<SetId>("asRun"), [raw, setLimit] = useState<number>(LIMIT_KNOB.def), limit = Math.min(LIMIT_KNOB.max, Math.max(LIMIT_KNOB.min, Math.round(raw * 20) / 20)), y = SETS[set], c = cpkOf(y, limit);
  const p = paired("moreSteam", "tightT"), differ = p.onlyA + p.onlyB, chance = coin(p.onlyA, differ), k = SETS.wild.length, first = AS_RUN.slice(0, k);
  const row = (name: string, asks: string, q: readonly number[], lim: number): string[] => [name, f(cpkOf(q, lim), 2), count(above(q, lim)), f(q.length * gaussFails(cpkOf(q, lim)), 1), f(mean(q), 3), f(sd(q), 3), asks];
  return (
    <Card id="proposals" title="Example 7. Four proposals, the same luck"
      marks={<>{runMark(`four sets of ${N} lots with the same random numbers, and two of ${k} lots with twice the scatter in the steam`)}{declared(`${SCATTERS}; so are the four proposals`)}{pageMark("counts, indices, and the test of the lots on which two sets differ")}</>}>
      <Choice label="proposal" value={set} onChange={(v) => setSet(v as SetId)} data={PROPOSALS.map((q) => ({ value: q.id, label: q.name }))} />
      <Box w={320} maw="100%"><KnobSlider knob={LIMIT_KNOB} value={raw} used={limit} onChange={setLimit} showWhy /></Box>
      <ProposalsFigure set={set} limit={limit} />
      <Text size="sm">{PROPOSALS.find((q) => q.id === set)!.name[0]!.toUpperCase() + PROPOSALS.find((q) => q.id === set)!.name.slice(1)}, limit {f(limit, 2)} %: {lots(above(y, limit))} of {N} fail, and the index is {f(c, 2)}.</Text>
      <Grid id="proposals" head={["proposal", "index", `bad lots in ${N}`, "bad lots if Gaussian", "mean, % CO", "s, % CO", "what it asks of the plant"]}
        rows={[row("as run", "nothing", AS_RUN, LIMIT), row("1 % more steam", "steam, for as long as the plant runs", SETS.moreSteam, LIMIT), row("steadier temperature, 3 K", "a better temperature loop or sensor", SETS.tightT, LIMIT), row("steadier steam, 0.25 %", "a better flow loop or meter", SETS.tightSteam, LIMIT), row(`limit at ${f(WIDER_LIMIT, 1)} %`, "the consent of the customer", AS_RUN, WIDER_LIMIT)]} />
      <Text size="sm">More steam has the highest index, {f(cpkOf(SETS.moreSteam, LIMIT), 2)}, and leaves {above(SETS.moreSteam, LIMIT)} bad lots.  The steadier temperature has {f(cpkOf(SETS.tightT, LIMIT), 2)} and leaves {above(SETS.tightT, LIMIT)}, at {f(Math.max(...SETS.tightT), 3)} %.  The steadier steam takes away {f(100 * (1 - sd(SETS.tightSteam) / S), 0)} % of the standard deviation and only {FAILED.length - above(SETS.tightSteam, LIMIT)} of the {FAILED.length} bad lots.</Text>
      <Text size="sm">Are {above(SETS.moreSteam, LIMIT)} and {above(SETS.tightT, LIMIT)} really different, or is it luck?  The two sets share their random numbers, so they can be compared lot by lot.  {p.both === 0 ? "No lot fails" : `${p.both === 1 ? "One lot fails" : `${p.both} lots fail`}`} in both.  {p.onlyA} fail only with more steam and {p.onlyB === 0 ? "none fails" : p.onlyB} only with the steadier temperature.  If the two were equally good, each of these {differ} lots would fall on either side like a tossed coin.
        A split of {p.onlyA} to {p.onlyB} or a more uneven one has a chance of {g(100 * chance, 2)} %.  Luck is a poor explanation.</Text>
      <Text size="sm">Is the temperature always the input to work on?  With twice the scatter in the steam, 1 % in place of 0.5 %, {above(SETS.wild, LIMIT)} of {k} lots fail.  A steadier temperature brings them to {above(SETS.wildTightT, LIMIT)}.  A steadier steam flow, back at 0.5 %, brings them to {above(first, LIMIT)}.  Now the steam loop comes first.  The answer belongs to the scatters of a plant, so they have to be measured there.</Text>
    </Card>
  );
}

// ---- section 8 -------------------------------------------------------------------------------------------

function ChartsCard(): JSX.Element {
  const c = averagesAndRanges(AS_RUN, 5), k = constantsFor(5), g1 = AS_RUN.slice(0, 5), hi = Math.max(...g1), lo = Math.min(...g1), groups = c.averages.length;
  const hiAvg = c.averages.filter((v) => v > c.average.high).length, loAvg = c.averages.filter((v) => v < c.average.low).length, hiR = c.ranges.filter((v) => v > c.range.high).length, each = groups * upperTail(3), alarms = above(AS_RUN, CONTROL.high) + below(AS_RUN, CONTROL.low);
  return (
    <Card id="charts" title="Example 8. Averages of five, and where the factors come from"
      marks={<>{runMark(`the ${N} lots in ${groups} groups of five`)}{pageMark("factors by integration over the distribution of the range; run length as the inverse of the probability of one point")}</>}>
      <ChartsFigure />
      <Text size="sm">The first group is {g1.map((v) => f(v, 3)).join(", ")}.  Its average is {f(mean(g1), 3)} and its range {f(hi, 3)} − {f(lo, 3)} = {f(hi - lo, 3)}.  Over all groups the mean of the averages is {f(c.average.center, 3)} and the mean range {f(c.rBar, 3)}.</Text>
      <Text size="sm">With the factors for five, the limits of the average are {f(c.average.center, 3)} ± {f(k.A2, 3)} × {f(c.rBar, 3)}, that is {f(c.average.low, 3)} and {f(c.average.high, 3)}.  The upper limit of the range is {f(k.D4, 3)} × {f(c.rBar, 3)} = {f(c.range.high, 3)}.  The estimate of the standard deviation is {f(c.rBar, 3)}/{f(k.d2, 3)} = {f(c.sigma, 3)}, close to the {f(S, 3)} of all the lots.</Text>
      <Grid id="factors" mark="5" head={["lots in a group", "d₂", "d₃", "A₂", "D₃", "D₄"]} rows={CONSTANTS.map((q) => [String(q.n), f(q.d2, 3), f(q.d3, 3), f(q.A2, 3), q.D3 ? f(q.D3, 3) : "0", f(q.D4, 3)])} />
      <Text size="sm">Nothing in this table is measured.  Draw five Gaussian values, take the largest minus the smallest, and repeat without end: the mean is {f(k.d2, 3)} standard deviations.  The page computes it as an integral.</Text>
      <Grid id="run-length" head={["shift of the mean, standard deviations", "single lots", "averages of 4", "averages of 5"]}
        rows={[0, 0.5, 1, 2, 3].map((q) => [String(q), ...[1, 4, 5].map((m) => g(runLength(q, m), 3))])} />
      <Text size="sm">The table gives the mean number of points up to a signal for Gaussian lots.  An average of four waits less, but each of its points costs four lots: {f(runLength(1, 4), 1)} points are {f(4 * runLength(1, 4), 0)} lots, against {f(runLength(1), 0)}.</Text>
      <Text size="sm">The reactor is not Gaussian.  Of its {groups} averages {hiAvg} lie above the upper limit and {loAvg === 0 ? "none" : loAvg} below the lower one, where about {f(each, 0)} each is expected.  Of its ranges {hiR} are too large.  On a chart of single lots there is a false alarm every {f(N / alarms, 0)} lots and not every {f(runLength(0), 0)}.</Text>
    </Card>
  );
}

function DriftCard(): JSX.Element {
  const q = singles(DRIFT.slice(0, DRIFT_SPEC.steady)), over = DRIFT.flatMap((v, i) => (v > q.high ? [i + 1] : [])), run = runAbove(DRIFT, q.center, 8, DRIFT_SPEC.steady + 1)!, [a, b] = [over[0]!, over[1]!], val = (y: readonly number[], n: number): string => f(y[n - 1]!, 3);
  const old = CURVE_T.old, best = CURVE_T.T[old.indexOf(Math.min(...old))]!, half = CURVE_ACTIVITY.co[CURVE_ACTIVITY.activity.indexOf(0.7)]!;
  return (
    <Card id="drift" title="Example 9. A catalyst that dies slowly"
      marks={<>{runMark(`${DRIFT.length} lots with the activity falling from lot ${DRIFT_SPEC.steady + 1} on; the same random numbers without the fall; the curve of CO against temperature at 70 % activity`)}{declared("the loss of activity per lot")}{pageMark("limits from the mean difference between neighboring lots, divided by d₂ for two")}</>}>
      <DriftFigure />
      <Text size="sm">For single lots the difference between neighbors takes the place of the range.  In the first {DRIFT_SPEC.steady} lots it is {f(q.mr, 3)} on average, which gives a standard deviation of {f(q.mr, 3)}/{f(constantsFor(2).d2, 3)} = {f(q.sigma, 3)} and limits of {f(q.low, 2)} and {f(q.high, 2)} around {f(q.center, 2)}.</Text>
      <Text size="sm">Lot {a} is the first above the limit, at {val(DRIFT, a)} %, with {f(100 * (1 - driftActivity(a - 1)), 1)} % of the activity gone.  Was the chart that quick?  The gray points answer.  The same lot with a fresh catalyst has {val(AS_RUN, a)} %, {AS_RUN[a - 1]! > q.high ? "also above" : "a hair below"} the line.  Lot {a} was nearly an alarm of its own, and the catalyst gave it the last push.  Lot {b} is the first clear one: {val(DRIFT, b)} % against {val(AS_RUN, b)} %.</Text>
      <Text size="sm">There is a second sign.  Lot {run} is the eighth in a row above the center line.  In a steady symmetric process a given set of eight lots does that once in 2⁸ = 256.  By then the activity is down to {f(driftActivity(run - 1), 2)}.</Text>
      <Text size="sm">What should be changed?  With 70 % of the activity and all else at its set point, the CO is {f(half, 2)} % at 537 K.  The floor of the valley has moved to {best} K, where the CO is {f(Math.min(...old), 2)} %.  A hotter set point buys back part of the loss.  It cannot buy back all of it, because the floor itself has risen from {f(Math.min(...CURVE_T.co), 2)} %.</Text>
    </Card>
  );
}

// ---- section 9 -------------------------------------------------------------------------------------------

function TamperCard(): JSX.Element {
  const left = AS_RUN.slice(0, TAMPER.co.length), y = left[1]!, move = (left[0]! - TAMPER_SPEC.target) / TAMPER_SPEC.gain, ratio = (sd(TAMPER.co) / sd(left)) ** 2, p = { before: above(left, LIMIT), after: above(TAMPER.co, LIMIT) };
  return (
    <Card id="tamper" title="Example 10. The diligent operator"
      marks={<>{runMark(`${TAMPER.co.length} lots in sequence; the steam set point of each depends on the CO of the lot before`)}{declared("the rule of the operator")}{pageMark("standard deviations and the ratio of the variances")}</>}>
      <TamperFigure />
      <Text size="sm">One percent more steam lowers the CO by {f(TAMPER_SPEC.gain / 100, 3)} %.  The operator wants {f(TAMPER_SPEC.target, 1)} % and corrects the steam after every lot by exactly the deviation seen.  Lot 1 came out at {f(left[0]!, 3)} %, so the steam goes {move < 0 ? "down" : "up"} by {f(Math.abs(100 * move), 2)} %.  Lot 2 would have been {f(y, 3)} % and is now {f(TAMPER.co[1]!, 3)} %.</Text>
      <Text size="sm">Over {left.length} lots the mean stays: {f(mean(left), 3)} left alone and {f(mean(TAMPER.co), 3)} corrected.  The standard deviation grows from {f(sd(left), 3)} to {f(sd(TAMPER.co), 3)}, and the variance by a factor of {f(ratio, 2)}, near the 2 of the derivation.  The lots above {LIMIT} % go from {count(p.before)} to {count(p.after)}.</Text>
    </Card>
  );
}

// ---- the problems --------------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const p1 = { n: 25, m: 6.02, s: 0.17 }, c1 = Number(f(cpkUpper(p1.m, p1.s, LIMIT), 2)), e1 = bissell(c1, p1.n), st = (t: 537 | 550, k: (typeof INPUTS)[number]): number => Number(slopeStep(t, k).toFixed(3));
  const half = Math.sqrt((st(550, "T") / 2) ** 2 + st(550, "steam") ** 2 + st(550, "P") ** 2 + st(550, "activity") ** 2), p3 = signalChance(1, 4), wide = above(AS_RUN, WIDER_LIMIT);
  const list: { id: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: `Twenty-five lots give a mean of ${f(p1.m, 2)} % CO and a standard deviation of ${f(p1.s, 2)} %.  Find the capability index for the limit of ${LIMIT} % and its uncertainty.  Is the process capable?`,
      a: <>The index is ({LIMIT} − {f(p1.m, 2)})/(3 × {f(p1.s, 2)}) = {f(c1, 2)}.  Its standard error is √(1/(9 × 25) + {f(c1, 2)}²/(2 × 24)) = {f(e1, 2)}.  Two standard errors on each side give a range from {f(c1 - 2 * e1, 2)} to {f(c1 + 2 * e1, 2)}.  The first value means a poor process and the second a good one.  Twenty-five lots cannot tell them apart.</> },
    { id: "p2", q: `At 550 K one standard deviation of temperature, steam, pressure and activity moves the CO by ${INPUTS.map((k) => f(st(550, k), 3)).join(", ")} %.  Find the standard deviation of the lots if the temperature is held twice as well.  Would the same sum be safe at 537 K?`,
      a: <>Half of the temperature term is {f(st(550, "T") / 2, 3)}.  The sum of the squares is {f((st(550, "T") / 2) ** 2, 4)} + {f(st(550, "steam") ** 2, 4)} + {f(st(550, "P") ** 2, 5)} + {f(st(550, "activity") ** 2, 5)} = {f(half ** 2, 4)}, so s = {f(half, 3)} %, down from {f(sBySlopes(550), 3)} %.  At 550 K the curve is nearly straight and the sum can be trusted.  At 537 K it gives {f(sBySlopes(537), 3)} % where the lots have {f(S, 3)} %, because the temperature acts there through the bend of the curve.</> },
    { id: "p3", q: "A chart shows averages of four lots, with limits at three standard deviations of the average.  The mean of the process moves up by one standard deviation of single lots.  What is the chance that the next average signals, and how many averages pass on the way to a signal?",
      a: <>The standard deviation of an average of four is half that of one lot, so the shift is two of its standard deviations.  The limit lies one further up.  The chance to pass it is the area of the Gaussian curve above 1, {f(p3, 3)}.  The run length is 1/{f(p3, 3)} = {f(1 / p3, 1)} averages.  Single lots need {f(runLength(1), 0)}.</> },
    { id: "p4", q: `The customer would accept ${f(WIDER_LIMIT, 1)} % in place of ${LIMIT} % for a lower price.  Read the bad lots in ${N} from the lower plot of Example 7 with the limit at ${f(WIDER_LIMIT, 1)} %, and compare with the steadier temperature.  What else has to be known to choose?`,
      a: <>With the limit at {f(WIDER_LIMIT, 1)} % there are {wide} bad lots in {N}, against {FAILED.length} before and {above(SETS.tightT, LIMIT)} with the steadier temperature at {LIMIT} %.  The wider limit saves {FAILED.length - wide} lots in {N} and lowers the price of all {N}.  The better loop saves {FAILED.length - above(SETS.tightT, LIMIT)} and is paid once.  To choose, one needs the price cut per lot, the loss on a bad lot and the cost of the loop.</> },
  ];
  return (
    <Card id="problems" title="Four problems, each with its solution" marks={<>{runMark("counts, slopes and standard deviations of the recorded lots")}{declared("the 25 lots of Problem 1")}{pageMark("each solution shows its working")}</>}>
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
  ({ id, title: QUALITY_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function QualityControlTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: QUALITY_TITLE,
    question: QUALITY_OPENING,
    openingNumber: (
      <Text component="div" size="sm" data-opening-number="">
        The chapter answers with {N} lots, each computed by the simulator with its own temperature, steam flow, pressure and catalyst.  Their mean is {f(M, 2)} % CO and {count(FAILED.length)} of them fail.  The temperature makes nearly all of these failures, although its correlation with the CO is {f(correlation(AS_RUN.map((_, i) => inputOf("T", i)), AS_RUN), 2)}. {runMark("the lots as run")}{pageMark("mean, count and correlation coefficient")}
      </Text>
    ),
    steps: QUALITY_STEPS, quiz: QUALITY_QUIZ, limits: QUALITY_LIMITS, predictions: [],
    blocks: [
      section("lots", 1, bench(<LotsCard />)),
      section("samples", 2, bench(<SamplesCard />)),
      section("two-limits", 3, bench(<TwoLimitsCard />)),
      section("capability", 4, bench(<CapabilityCard />)),
      section("valley", 5, bench(<ValleyCard />)),
      section("shares", 6, bench(<SharesCard />)),
      section("proposals", 7, bench(<ProposalsCard />)),
      section("charts", 8, bench(<ChartsCard />), bench(<DriftCard />)),
      section("noise", 9, bench(<TamperCard />)),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="quality-control" doc={doc} />;
}

export default QualityControlTool;
