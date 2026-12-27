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
  OptimalTemperatureTool -- EduTools Lab: "Temperature program: hot first, then
  cool" (tool id `optimal-temperature`; BACKLOG C523), handbook form.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Every yield, temperature, run
  count and verdict is a native run stored in optimalTemperatureTable.json (a
  train of exchangers and plug-flow pieces under the engine's optimizers).  The
  part kept as B, the shares, the nesting rule and the extrapolated limit are
  page arithmetic in optimalTemperatureFacts.ts.  The three controls choose a
  stored row, never a value between two rows.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, SegmentedControl, Stack, Table, Text, Title } from "@mantine/core";

import {
  BATCH, CHECKED, COUNTS, DETAIL, EQUAL, EXIT_RATIO, FAMILIES, FEED_ROWS, GAIN_LIMIT, KIN, LIMIT, LOOSE, ORDERS, PIECES, PLANT, RESTART, REVERSE, SHIFT, SHIFT_PIECES, SHORT_BEST, START_CHOICES, STARTS, STUCK, STUCK_PIECES,
  answer, beatenBy, best, bestInTime, breakEven, divisors, f, family, g, gain, gap, k1, k2, kept, list, pct, share, singleAt, timeOfBest,
} from "./optimalTemperatureFacts.js";
import { KeptFigure, LengthFigure, MarchFigure, METHODS, NestingFigure, RatioFigure, RunsFigure, ShiftFigure, SingleFigure, StaircaseFigure, TrainFigure, VerdictFigure } from "./OptimalTemperatureFigures.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { PROGRAM_LIMITS, PROGRAM_OPENING, PROGRAM_QUIZ, PROGRAM_STEPS, PROGRAM_TITLE } from "./optimalTemperatureLesson.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const TUBE = "steady/reactors/pfr03_series_selectivity", GAS = "steady/reactors/pfr02_reversible_wgs";
const runMark = (note: string, where = TUBE): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: where, commit: "stored results" }} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const madeUp = (note: string): JSX.Element => <OriginMark of="assumption" note={note} />;
const SPECIES = "rate constants 0.010 and 0.005 1/s at 350 K, activation energies 50 and 100 kJ/mol; A, B and C invented isomers";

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

function Choice({ label, value, data, onChange }: { label: string; value: string; data: readonly { value: string; label: string }[]; onChange: (v: string) => void }): JSX.Element {
  return (
    <Box data-control={label} style={{ overflowX: "auto", maxWidth: "100%" }}>
      <Text size="sm" fw={600} mb={4}>{label}</Text>
      <SegmentedControl size="xs" value={value} onChange={onChange} data={[...data]} aria-label={label} />
    </Box>
  );
}

// ---- section 1 ------------------------------------------------------------------------------------------

function SingleCard(): JSX.Element {
  const b = best(1), hot = singleAt(350), cold = singleAt(336), far = singleAt(370);
  return (
    <Card id="single" title="Example 1. The best single temperature" marks={<>{runMark("fifty-one runs of the tube, one temperature each, and the optimum of one piece")}{madeUp(SPECIES)}</>}>
      <SingleFigure />
      <Text size="sm">At {f(b.T[0]!)} K the tube gives {pct(b.J)} mol of B per 100 mol of A.  It also lets {f(100 * b.A)} mol of A pass unused, and {f(100 * b.C)} mol have already gone on to C.  Heating to 350 K cuts the unused A to {f(100 * hot.A)}, but C rises to {f(100 * hot.C)} and B falls to {f(100 * hot.B)}.  Cooling to 336 K does the opposite: {f(100 * cold.A)} of A and {f(100 * cold.C)} of C, with {f(100 * cold.B)} of B.  At 370 K {f(100 * far.C, 0)} of every 100 mol are waste.</Text>
      <Text size="sm">One temperature can only trade one loss for the other.</Text>
    </Card>
  );
}

// ---- section 2 ------------------------------------------------------------------------------------------

function KeptCard(): JSX.Element {
  const Ts = [330, 350, 370], ten = best(10), out = ten.T[9]!, cold = 1 / 330 - 1 / 350, k = 1000 / 8.314462618;
  return (
    <Card id="kept" title="Example 2. One mole of A at three places" marks={<>{madeUp(SPECIES)}{pageMark("Arrhenius law and the part kept as B, by hand")}{runMark("composition at the exit and last temperature of the best program with ten pieces")}</>}>
      <Text size="sm">Start with the rate constants at 330 K.  The difference 1/330 − 1/350 is {g(1000 * cold, 4)} × 10⁻³ 1/K.  The first activation energy divided by R is {f(KIN.e1 * k, 0)} K and the second {f(KIN.e2 * k, 0)} K.  So k₁ = 0.010 × exp(−{f(KIN.e1 * k * cold, 3)}) = {g(k1(330))} 1/s and k₂ = 0.005 × exp(−{f(KIN.e2 * k * cold, 3)}) = {g(k2(330))} 1/s.  Heat multiplies the first constant by {f(k1(370) / k1(330))} between 330 and 370 K, and the second by {f(k2(370) / k2(330), 0)}.</Text>
      <Grid id="kept" head={["temperature, K", "k₁, 1/s", "k₂, 1/s", "k₂/k₁", "φ at the entrance", "φ with B/A = 0.5", `φ at the exit, B/A = ${f(EXIT_RATIO, 1)}`]}
        rows={Ts.map((t) => [String(t), g(k1(t)), g(k2(t)), f(k2(t) / k1(t), 2), f(kept(t, 0), 2), f(kept(t, 0.5), 2), f(kept(t, EXIT_RATIO), 2)])} />
      <KeptFigure />
      <Text size="sm">The best program with ten pieces ends at {f(out)} K, with {f(100 * ten.A)} mol of A and {f(100 * ten.J)} mol of B.  There k₂/k₁ = {f(k2(out) / k1(out), 3)} and φ = 1 − {f(k2(out) / k1(out), 3)} × {f(EXIT_RATIO, 2)} = {f(kept(out, EXIT_RATIO), 2)}: half of the reacting A is kept.  At 350 K the same liquid would keep only {f(kept(350, EXIT_RATIO), 2)}, and above {f(breakEven(EXIT_RATIO), 0)} K it would lose B.  At the entrance 350 K costs nothing at all.</Text>
    </Card>
  );
}

// ---- section 3 -------------------------------------------------------------------------------------------

function ProgramCard(): JSX.Element {
  const [n, setN] = useState("3"), r = best(Number(n)), three = best(3), d = DETAIL["3"], p10 = DETAIL["10"].march, p1 = DETAIL["1"].march, at = (m: typeof p10, v: number): number => 100 * m.filter((q) => q.v <= v + 1e-6).slice(-1)[0]!.b;
  return (
    <Card id="program" title="Example 3. Three pieces, and up to twenty" marks={<>{runMark("optimum of the train for each number of pieces, Nelder-Mead from 350 K, and one run with the temperatures reversed")}{madeUp(SPECIES)}</>}>
      <TrainFigure />
      <Text size="sm">Three pieces give {pct(three.J)}, against {pct(best(1).J)} for one temperature.  The first exchanger heats the feed from {KIN.tFeed} K with {f(d.Q[0]!)} kW, and the two others take out {f(-d.Q[1]!, 2)} and {f(-d.Q[2]!, 2)} kW.  Now turn the program round, {list([...three.T].reverse())} K from entrance to exit.  The same three temperatures give {pct(ORDERS.reversed.J)}, less than one temperature does.  The order matters as much as the values.</Text>
      <Choice label="Number of pieces" value={n} data={COUNTS.map((c) => ({ value: String(c), label: String(c) }))} onChange={setN} />
      <StaircaseFigure n={Number(n)} />
      <Text size="sm">With {n === "1" ? "one piece the best temperature is" : `${n} pieces the best temperatures are`} {list(r.T)} K.  The tube then gives {pct(r.J)} mol of B per 100 mol of A{n === "1" ? "" : `, ${f(100 * (r.J - best(1).J), 2)} more than with one temperature`}.</Text>
      <MarchFigure />
      <Text size="sm">After the first half liter the program of ten pieces has made {f(at(p10, 0.5))} mol of B, and the single temperature {f(at(p1, 0.5))}.  Half-way it has {f(at(p10, 2.5))} against {f(at(p1, 2.5))}.  Then the lead shrinks: the cooler pieces make B more slowly, and burn less of it.  At the exit {f(100 * (best(10).J - best(1).J), 2)} mol are left of the lead.</Text>
    </Card>
  );
}

// ---- section 4 -------------------------------------------------------------------------------------------

function NestingCard(): JSX.Element {
  const J = (n: number): string => pct(best(n).J);
  return (
    <Card id="nesting" title="Example 4. How much of the prize each program takes" marks={<>{runMark("optimum of the train for each number of pieces")}{pageMark("limit = twice the yield with twenty pieces minus the yield with ten; share = gain divided by the gain of the limit")}</>}>
      <NestingFigure />
      <Text size="sm">Two pieces give {J(2)}.  Written as four pieces, each temperature twice, that program is one of those the search with four pieces may choose.  It found something better, {J(4)}.  Another check: the program of three pieces, run as six, returns {pct(ORDERS.nested.J)}, the same as before.</Text>
      <Text size="sm">Now the dashed line.  Suppose that the gap to the limit halves whenever the number of pieces doubles.  Then the limit lies as far above twenty pieces as twenty lies above ten.  That distance is {f(100 * (best(20).J - best(10).J), 3)}, so the limit is about {J(20)} + {f(100 * (best(20).J - best(10).J), 3)}, which is {pct(LIMIT)}.  Is the assumption good?  It predicts that five pieces fall short by twice as much as ten.  The two gaps are {f(100 * gap(5), 2)} and {f(100 * gap(10), 2)}, a ratio of {f(gap(5) / gap(10), 2)}.</Text>
      <Grid id="nesting" head={["pieces", "contains the programs of", "first and last temperature, K", "yield, mol per 100 mol of A", "share of the prize, %"]}
        rows={COUNTS.map((n) => [String(n), divisors(n).join(", ") || "none", n === 1 ? f(best(1).T[0]!) : `${f(best(n).T[0]!)} and ${f(best(n).T[n - 1]!)}`, J(n), f(100 * share(n), 0)])} />
      <Text size="sm">The whole prize is {f(100 * (LIMIT - best(1).J), 2)} mol per 100 mol of A, {f(GAIN_LIMIT)} % more B.  Three pieces take {f(100 * share(3), 0)} % of it.  Going from ten to twenty adds {f(100 * (share(20) - share(10)), 0)} %, for ten more exchangers.</Text>
    </Card>
  );
}

// ---- section 5 --------------------------------------------------------------------------------------------

function RunsCard(): JSX.Element {
  const cell = (m: "nelderMead" | "sqp" | "interiorPoint", n: number): string => { const r = PIECES[m].find((q) => q.n === n); return r ? `${r.runs}${r.certified ? "" : " *"}` : "not run"; };
  const open = PIECES.interiorPoint.filter((r) => !r.certified).length, nm = PIECES.nelderMead, spread = Math.max(...COUNTS.map((n) => { const v = METHODS.flatMap((m) => PIECES[m.id].filter((r) => r.n === n).map((r) => r.J)); return Math.max(...v) - Math.min(...v); }));
  return (
    <Card id="runs" title="Example 5. Three methods, eleven problems" marks={<>{runMark("Nelder-Mead and interior point for every number of pieces, SQP up to twelve; all from 350 K, with tight tolerances")}{pageMark("largest difference between the yields of the three methods")}</>}>
      <RunsFigure />
      <Grid id="runs" head={["pieces", ...METHODS.map((m) => `${m.name}, runs`)]} rows={COUNTS.map((n) => [String(n), ...METHODS.map((m) => cell(m.id, n))])} />
      <Text size="sm">The star marks an answer that the method did not certify.  From one piece to twenty Nelder-Mead goes from {nm[0]!.runs} to {nm[nm.length - 1]!.runs} runs.  With ten pieces SQP spends 2 × 10 = 20 runs on every set of slopes, and {cell("sqp", 10)} in all.  The interior-point method needs {cell("interiorPoint", 10)}.</Text>
      <Text size="sm">For the same number of pieces the yields of the methods differ by at most {g(100 * spread, 1)} mol per 100 mol of A.  In {open} of its {PIECES.interiorPoint.length} problems the interior-point method ended with the words &quot;not a certified optimum&quot;, and its programs were as good as the others.</Text>
    </Card>
  );
}

// ---- section 6 --------------------------------------------------------------------------------------------

function TrialCard(): JSX.Element {
  const loose = LOOSE["1e-3"], l = (n: number): string => pct(answer(loose, n).J), one = best(1), caught = loose.filter((r) => beatenBy(loose, r.n).length > 0).map((r) => r.n);
  const [s, setS] = useState("flat"), c = START_CHOICES.find((q) => q.id === s)!, sqp = answer(STARTS.hotSqp, 3), ip = answer(PIECES.interiorPoint, 1), bump = 100 * (best(10).J - ORDERS.bumped.J);
  return (
    <Stack gap="md">
      <Card id="loose" title="Example 6. First case: a list of yields" marks={<>{runMark("Nelder-Mead from 350 K, allowed to stop when its yields agree within 0.1 mol per 100 mol of A")}{pageMark("nesting rule: every yield compared with those of its divisors")}</>}>
        <Text size="sm">An optimizer solved six problems and ended each with the word converged.  Here is its report.  Can anything be said against it, without knowing the right answers?</Text>
        <Grid id="loose" mark="20" head={["pieces", "word", "runs", "yield, mol per 100 mol of A", "better among its divisors"]} rows={loose.map((r) => [String(r.n), r.word, String(r.runs), pct(r.J), beatenBy(loose, r.n).map((d) => `${d} pieces, ${l(d)}`).join("; ") || "none"])} />
        <Text size="sm">Yes, against the last line.  Twenty pieces report {l(20)} and ten report {l(10)}.  The ten-piece program can be written with twenty pieces, so {l(20)} cannot be the best.  The difference is small and the verdict is certain.  {caught.length === 1 ? "The other five lines pass the test" : "The other lines pass the test"}, which does not prove them right.</Text>
      </Card>
      <Card id="hot" title="Example 7. Second case: one program" marks={<>{runMark("Nelder-Mead with ten pieces and a tight tolerance, started from 395 K; two single runs with the cold pieces warmed")}{runMark("best single temperature")}</>}>
        <VerdictFigure row={STUCK} name="395 K" />
        <Text size="sm">This program came back with the word converged and a yield of {pct(STUCK.J)}.  The best single temperature gives {pct(one.J)}.  Ten pieces at {f(one.T[0]!)} K are a program of ten pieces, so the answer is wrong.</Text>
        <Text size="sm">The shape says where.  Pieces {STUCK_PIECES.join(" and ")} stand at {f(STUCK.T[STUCK_PIECES[0]! - 1]!, 0)} K between neighbors near {f(STUCK.T[STUCK_PIECES[0]!]!, 0)} K and {f(STUCK.T[STUCK_PIECES[1]!]!, 0)} K, and almost nothing reacts in them.  One run with the two pieces 10 K warmer gives {pct(ORDERS.nudged.J)}, already more.  The program was not even the best one in its own neighborhood.  With each of them set half-way between its neighbors the yield is {pct(ORDERS.repaired.J)}.  That is still a little below one temperature, because the other eight pieces were tuned to the two cold ones.  A new search has to move all ten.</Text>
        <Text size="sm">This run was recorded before 26 December 2026.  Since then Choupo checks the answer before it prints the word: it moves one temperature at a time, up and down, and where that pays it searches again from there.  From the same 395 K it now ends at {pct(CHECKED.J)} after {CHECKED.runs} runs of the search.  The check looks along one temperature at a time, so the word is still no proof.</Text>
      </Card>
      <Card id="cure" title="Example 8. The cure, and a warning about the opposite error" marks={<>{runMark("ten pieces from four starts; ten and twenty pieces started from the best program with half as many; single runs")}</>}>
        <Text size="sm">Now the right answers.  Started from the best program with five pieces, each temperature written twice, the search of the second case ends at {pct(RESTART.tight.J)} for ten pieces.  Started from its own ten-piece program, the search of the first case ends at {pct(RESTART.loose.J)} for twenty.  It no longer falls below its own ten pieces, and yet it is below the {pct(RESTART.tight.J)} just found, so the rule convicts it again.  A better start is not enough when the search may stop too early.  With the tight tolerance twenty pieces give {pct(best(20).J)}.</Text>
        <Text size="sm">Other starts are a second check.</Text>
        <Choice label="Start of the search, ten pieces" value={s} data={START_CHOICES.map((q) => ({ value: q.id, label: q.name }))} onChange={setS} />
        <VerdictFigure row={c.row} name={c.T0} truth />
        <Text size="sm">From {c.T0}: {pct(c.row.J)} after {c.row.runs} runs, with the word {c.row.word}.  {c.row === STUCK ? "This is the start that failed, in the run of the second case.  The other three end at one and the same program." : "Three of the four starts end at this program."}</Text>
        <Text size="sm">The opposite error exists too.  With three pieces SQP, started from 395 K, reached {pct(sqp.J)}, the right yield, and then reported that its {sqp.why}: the last step no longer improved anything it could measure.  The interior-point method did not certify {pct(ip.J)} for one piece.  Near the top the yield is very flat.  One kelvin more in piece 5 of the best ten costs only {f(bump, 3)} mol per 100 mol of A.  A search that asks for more precision than that can fail its own test at the right place.</Text>
      </Card>
    </Stack>
  );
}

// ---- section 7 --------------------------------------------------------------------------------------------

function RatioCard(): JSX.Element {
  const [id, setId] = useState("2"), q = family(id), r = (n: number) => answer(q.rows, n), eq = [answer(family("1").rows, 3), ...EQUAL];
  return (
    <Card id="ratio" title="Example 9. Five pairs of activation energies" marks={<>{runMark("optima with one, three and ten pieces; for equal activation energies, four starts with three pieces")}{madeUp("the rate constants at 350 K stay 0.010 and 0.005 1/s in every pair")}{pageMark("best yield over time at one temperature")}</>}>
      <Choice label="Second activation energy over the first" value={id} data={FAMILIES.map((k) => ({ value: k.id, label: k.id }))} onChange={setId} />
      <RatioFigure id={id} />
      <Text size="sm">With E₁ = {q.e1} and E₂ = {q.e2} kJ/mol one temperature gives {pct(r(1).J)}, three pieces {pct(r(3).J)} and ten pieces {pct(r(10).J)}.  {id === "1" ? "Pieces bring nothing here." : `Ten pieces give ${gain(q.rows) > 20 ? f(gain(q.rows), 0) : f(gain(q.rows))} % more B than one temperature.`}</Text>
      <Grid id="ratio" mark={id} head={["E₂/E₁", "E₁, E₂, kJ/mol", "one piece", "three", "ten", "gain of ten, %"]}
        rows={FAMILIES.map((k) => [k.id, `${k.e1}, ${k.e2}`, ...[1, 3, 10].map((n) => pct(answer(k.rows, n).J)), f(gain(k.rows), gain(k.rows) > 20 ? 0 : 1)])} />
      <Text size="sm">Equal activation energies, by hand: k₁/k₂ is 2 at every temperature, so the best yield is 2 to the power {f(0.5 / (0.5 - 1), 0)}, that is {f(100 * bestInTime(2, 1), 0)} mol per 100 mol of A.  Four searches with three pieces ended at {eq.map((e) => `(${list(e.T, 0)})`).join(", ")} K, and each gives {pct(eq[0]!.J)}.</Text>
    </Card>
  );
}

function LengthCard(): JSX.Element {
  const three = answer(family("0.5").rows, 3), ten = answer(family("0.5").rows, 10), s = SHORT_BEST[0]!, s3 = SHORT_BEST[1]!, a = REVERSE.k1, b = REVERSE.k2, T3 = three.T;
  return (
    <Card id="length" title="Example 10. A tube that is too long" marks={<>{runMark("first activation energy 100, second 50 kJ/mol: one temperature at two flows, the optima, and the three temperatures in other orders")}{pageMark("best yield and best time at 400 K from the two rate constants of the run")}</>}>
      <LengthFigure />
      <Text size="sm">In the tube of the chapter one temperature gives at most {pct(answer(family("0.5").rows, 1).J)}, and 400 K leaves almost no B.  Three pieces reach {pct(three.J)} with {list(T3, 0)} K.  With the hot piece in the middle the yield is {pct(ORDERS.hotMiddle.J)}, and with the hot piece first {pct(ORDERS.hotFirst.J)}.  Ten pieces reach {pct(ten.J)}: nine at the lowest temperature and the last at {f(ten.T[9]!, 0)} K.</Text>
      <Text size="sm">How long should the liquid stay at 400 K?  There k₁ = {g(a)} and k₂ = {g(b)} 1/s.  The best time is ln(k₁/k₂)/(k₁ − k₂) = {f(timeOfBest(a, b))} s, and the yield then is {pct(bestInTime(a, b), 1)}.  The tube holds the liquid for {f(singleAt(400).tau, 0)} s.  A flow forty times larger holds it for {f(REVERSE.tau)} s, and one temperature gives {pct(s.J)}.  Three pieces then give {pct(s3.J)}, all at {f(s3.T[0]!, 0)} K.  The strange program was a way to throw the time away.</Text>
    </Card>
  );
}

// ---- section 8 ---------------------------------------------------------------------------------------------

function ShiftCard(): JSX.Element {
  const p = SHIFT_PIECES, one = p[0]!, ten = p[p.length - 1]!, at = (r: readonly { T: number; X: number }[], T: number): string => f(100 * r.find((q) => q.T === T)!.X);
  return (
    <Card id="shift" title="Example 11. Hot to be quick, cool to get further" marks={<>{runMark("equimolar CO and steam, 10 bar, 0.1 L of tube: one temperature, a tube of 300 L for equilibrium, and the optima", GAS)}{madeUp("the rate constant of the case is illustrative")}</>}>
      <ShiftFigure />
      <Text size="sm">At 600 K the short tube converts {at(SHIFT.single, 600)} % of the carbon monoxide, and equilibrium would allow {at(SHIFT.long, 600)} %.  Time is short there.  At 800 K the tube converts {at(SHIFT.single, 800)} %, all that equilibrium allows.  The best single temperature is {f(one.T[0]!, 0)} K, with {f(100 * one.X)} %.</Text>
      <Grid id="shift" head={["pieces", "temperatures, K", "CO converted, %"]} rows={p.map((r) => [String(r.n), list(r.T, 0), f(100 * r.X, 2)])} />
      <Text size="sm">Ten pieces convert {f(100 * ten.X, 2)} %, which is {f(100 * (ten.X / one.X - 1))} % more product.  Again the prize is small, and again the order is hot first.  The nesting rule holds here too: ten beats five, and both beat one.</Text>
    </Card>
  );
}

// ---- section 9 ----------------------------------------------------------------------------------------------

function TimeCard(): JSX.Element {
  const [t1, t2] = BATCH.switch as [number, number], T = PLANT.T, klb = 0.45359237;
  return (
    <Card id="time" title="Example 12. The same program in a batch, and a plant over 100 hours" marks={<>{runMark("batch reactor with a recipe of three temperatures", "batch/reactor/batch03_consecutive")}{runMark("best program of three pieces")}{runMark("five feed rates and five temperatures of a stirred reactor, optimized over the whole campaign", "ctrl/ctrl16_williams_otto_optimal")}</>}>
      <Text size="sm">A vessel holds the same liquid at {f(BATCH.T[0]!)} K.  After {f(t1)} s the recipe sets {f(BATCH.T[1]!)} K, after {f(t2)} s {f(BATCH.T[2]!)} K, and at {f(BATCH.end)} s it ends.  The vessel holds {pct(BATCH.J)} mol of B per 100 mol of A.  The tube gave {pct(best(3).J)}.</Text>
      <Text size="sm">The plant is the reactor of Williams and Otto, with three reactions.  Its campaign lasts 100 hours, and each control may change four times.  The best run is worth {f(PLANT.J * klb, 0)} t, product minus waste, and took {PLANT.runs} simulations of the whole campaign.  The five temperatures are {list(T)} K: down, almost level, and up again at the end.  Is that the best answer possible?  Its word is converged, and the search was allowed to stop when its values agreed within 0.1 %.  A second search from this answer, with each interval cut in two, would be the first test to make.</Text>
    </Card>
  );
}

// ---- the problems ---------------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const a = singleAt(330), b = singleAt(350), o = best(1), ten = best(10), fam = family("0.5"), three = answer(fam.rows, 3), claim = 0.5560, slow = FEED_ROWS[0]!, quick = FEED_ROWS[3]!;
  const list4: { id: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: `One tube, one temperature.  At 330 K it gives ${f(100 * a.B)} mol of B per 100 mol of A, with ${f(100 * a.A)} of A left; at 350 K it gives ${f(100 * b.B)} of B, with ${f(100 * b.A)} of A left.  How much C is there in each case?  Of the A that has reacted, which part is B?  Why can a hotter tube not turn the rest of the A into B?`,
      a: <>C is the rest of the 100 mol: {f(100 - 100 * a.B - 100 * a.A)} and {f(100 - 100 * b.B - 100 * b.A)} mol.  Of the A that reacted, {f(100 * a.B)}/{f(100 - 100 * a.A)} = {f(a.B / (1 - a.A), 2)} is B at 330 K, and {f(100 * b.B)}/{f(100 - 100 * b.A)} = {f(b.B / (1 - b.A), 2)} at 350 K.  Heat uses more A and keeps a smaller part of it.  The best compromise is {f(o.T[0]!)} K, with {pct(o.J)}.  Beyond it each extra mole of A that reacts brings less than nothing, because more B is lost than made.</> },
    { id: "p2", q: `The best program with ten pieces leaves ${f(100 * ten.A)} mol of A and ${f(100 * ten.J)} mol of B at its exit.  With k₁ = 0.010 and k₂ = 0.005 1/s at 350 K and activation energies of 50 and 100 kJ/mol, find the part of the reacting A that is kept as B at ${f(ten.T[9]!)} K and at 350 K.`,
      a: <>B/A is {f(100 * ten.J)}/{f(100 * ten.A)} = {f(EXIT_RATIO, 2)}.  At 350 K the ratio of the constants is 0.5 and φ = 1 − 0.5 × {f(EXIT_RATIO, 2)} = {f(kept(350, EXIT_RATIO), 2)}.  At {f(ten.T[9]!)} K the ratio is 0.5 × exp[−{f(1000 * (KIN.e2 - KIN.e1) / 8.314462618, 0)} × (1/{f(ten.T[9]!)} − 1/350)] = {f(k2(ten.T[9]!) / k1(ten.T[9]!), 3)}, and φ = {f(kept(ten.T[9]!, EXIT_RATIO), 2)}.  About thirteen kelvin decide whether half of the last A is kept or almost none.</> },
    { id: "p3", q: `An optimizer reports ${pct(best(2).J)} for two pieces, ${pct(best(3).J)} for three and ${pct(claim)} for six.  Does the nesting rule find anything wrong?  Is the answer for six pieces the best one?`,
      a: <>Six is divisible by two and by three, and {pct(claim)} is above both.  The rule finds nothing.  The answer is still not the best: the table of section 4 has {pct(best(6).J)} for six pieces.  The rule convicts and never acquits.  A new search from the three-piece program written with six pieces is the next step.</> },
    { id: "p4", q: `The first activation energy is 100 and the second 50 kJ/mol.  The best program with three pieces is ${list(three.T, 0)} K and gives ${pct(three.J)}.  What do the first two pieces do?  Would the yield rise or fall with the hot piece at the entrance?  What should change in the plant?`,
      a: <>At 300 K the first rate constant is 0.010 × exp[−{f(1e5 / 8.314462618, 0)} × (1/300 − 1/350)] = {(0.01 * Math.exp(-1e5 / 8.314462618 * (1 / 300 - 1 / 350)) * 1e5).toFixed(1)} × 10⁻⁵ 1/s, so in two minutes less than half a percent of the A reacts.  The two pieces only let time pass.  With the hot piece first, B would wait in the cold pieces and part of it would be lost: {pct(ORDERS.hotFirst.J)}.  The tube is too long.  With forty times the flow, one temperature of {f(SHORT_BEST[0]!.T[0]!, 0)} K gives {pct(SHORT_BEST[0]!.J)}.</> },
    { id: "p5", q: `The flow through the tube of the chapter is cut from 1 to ${slow.feed} kmol/h, or raised to ${quick.feed}.  Will the best single temperature rise or fall?  Will the gain of ten pieces over one temperature grow or shrink?`,
      a: <>A slower flow gives more time, so the tube can afford to be cooler and cleaner.  The best single temperature goes from {f(answer(slow.rows, 1).T[0]!, 0)} K at {slow.feed} kmol/h to {f(answer(quick.rows, 1).T[0]!, 0)} K at {quick.feed} kmol/h, and the yield from {pct(answer(slow.rows, 1).J)} to {pct(answer(quick.rows, 1).J)}.  The gain of ten pieces grows from {f(gain(slow.rows))} to {f(gain(quick.rows))} %.  When time is short the hot start is worth more, and it stays a small gain.</> },
  ];
  return (
    <Card id="problems" title="Five problems, each with its solution" marks={<>{runMark("yields and temperatures of the recorded runs")}{madeUp("the report of Problem 3")}{pageMark("each solution shows its working")}</>}>
      {list4.map((p, i) => (
        <Box key={p.id} data-problem={p.id}>
          <Text size="sm"><b>{i + 1}.</b> {p.q}</Text>
          <details><summary style={{ cursor: "pointer" }}><Text span size="sm">Worked solution</Text></summary><Text size="sm" mt={4}>{p.a}</Text></details>
        </Box>
      ))}
    </Card>
  );
}

// ---- the chapter ------------------------------------------------------------------------------------------------

const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
  ({ id, title: PROGRAM_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function OptimalTemperatureTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: PROGRAM_TITLE,
    question: PROGRAM_OPENING,
    openingNumber: (
      <Text component="div" size="sm" data-opening-number="">
        For every 100 mol of A, one temperature gives {pct(best(1).J)} mol of B, three temperatures give {pct(best(3).J)} and ten give {pct(best(10).J)}.  A program with very many pieces would give about {pct(LIMIT)}.  {runMark("the tube with one, three and ten pieces, each at its best temperatures")}{pageMark("the last number is extrapolated from the runs with ten and twenty pieces")}
      </Text>
    ),
    steps: PROGRAM_STEPS, quiz: PROGRAM_QUIZ, limits: PROGRAM_LIMITS, predictions: [],
    blocks: [
      section("single", 1, bench(<SingleCard />)),
      section("kept", 2, bench(<KeptCard />)),
      section("program", 3, bench(<ProgramCard />)),
      section("nesting", 4, bench(<NestingCard />)),
      section("runs", 5, bench(<RunsCard />)),
      section("trial", 6, bench(<TrialCard />)),
      section("ratio", 7, bench(<RatioCard />), bench(<LengthCard />)),
      section("shift", 8, bench(<ShiftCard />)),
      section("time", 9, bench(<TimeCard />)),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="optimal-temperature" doc={doc} />;
}

export default OptimalTemperatureTool;
