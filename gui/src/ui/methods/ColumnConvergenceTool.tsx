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
  ColumnConvergenceTool -- the EduTool "Column convergence: watching the solver
  work" (tool id `column-convergence`; BACKLOG C546), handbook form.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Every iterate, norm, count and
  verdict is a native run stored in columnConvergenceTable.json (copies of
  shipped columns with one or two words changed).  Ratios, step sizes, the pace
  of the front and the overall balances are page arithmetic in
  columnConvergenceFacts.ts.  The two controls choose a stored run or a stored
  iterate, never a value between two of them.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Group, Slider, Stack, Table, Text, Title } from "@mantine/core";

import {
  ANSWER, ATTEMPTS25, BUDGET, CRAWL, FAR, FULL, ITERATES, ITERATE_KNOB, JACOBIAN, LAST, LIQUIDS, LONG_RATIO, NEAR, RATE_START, SHORTER, SEEDED51, SMALL, SMALL_RATIO, STALL, START_WORDS, SWEEP, SWEEP_FLOOR, TOLERANCE,
  atD, byBalance, e, f, g, largestStep, needed, norm, other, ratio, reboilerRow, shorterAt, startAt, type Outcome, type Start,
} from "./columnConvergenceFacts.js";
import { EnergyFigure, FloorFigure, FrontFigure, LadderFigure, LiquidsFigure, SixRowsFigure, StallFigure, TravelFigure, TwoWaysFigure } from "./ColumnConvergenceFigures.js";
import { CONVERGENCE_LIMITS, CONVERGENCE_OPENING, CONVERGENCE_QUIZ, CONVERGENCE_STEPS, CONVERGENCE_TITLE } from "./columnConvergenceLesson.js";
import { KnobSlider } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const C02 = "steady/distillation/column02_simultaneous", C22 = "steady/distillation/column22_wide_boiling_retry", C25 = "steady/distillation/column25_near_singular_spec_refusal";
const runMark = (note: string, where = C22): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: where, commit: "stored results" }} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;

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
        <Table.Tbody>{rows.map((r) => <Table.Tr key={r.slice(0, 2).join()} data-row={r[0]} style={r[0] === mark ? { fontWeight: 700, background: "var(--mantine-color-default-hover)" } : undefined}>{r.map((c, i) => <Table.Td key={head[i]}>{c}</Table.Td>)}</Table.Tr>)}</Table.Tbody>
      </Table>
    </Box>
  );
}

// ---- section 1 -----------------------------------------------------------------------------------------

function RowsCard(): JSX.Element {
  const a = ITERATES[0]!, q = reboilerRow(), s = SMALL.flows;
  return (
    <Card id="rows" title="Example 1. The first guess, by hand"
      marks={<>{runMark("benzene and toluene, 3 stages, feed on stage 2, reflux ratio 2, 100 kmol/h of feed and 50 of distillate; the unknowns and rows of the first iterate", C02)}{pageMark("the norm of the six rows; the benzene balance of the reboiler from the flows and the vapor pressure of benzene")}</>}>
      <SixRowsFigure />
      <Text size="sm">The norm first.  {a.rows.map((r) => `${g(Math.abs(r))}²`).join(" + ")} = {g(norm(a.rows) ** 2, 4)}, and the square root is {g(norm(a.rows), 4)}.  The run prints {g(a.norm, 4)}.</Text>
      <Text size="sm">Now one row from its balance.  At 380 K the vapor pressure of benzene is {g(SMALL.kBenzene)} times the pressure of the column, and that is its K-value in this ideal mixture.  The vapor of the reboiler would hold {g(SMALL.kBenzene)} × 0.5 = {g(q.y3, 4)} of benzene, more than one.  Out go {f(s.Vbelow)} × {g(q.y3, 4)} + {g(s.B)} × 0.5 = {f(q.out)} kmol/h, in come {f(s.Lbelow)} × 0.5 = {f(q.in)} kmol/h.
        The difference over the feed is {g(q.row)}, the longest bar of the figure.</Text>
    </Card>
  );
}

// ---- section 2 -----------------------------------------------------------------------------------------

function WaysCard(): JSX.Element {
  const n = SMALL.newton;
  return (
    <Card id="ways" title={`Example 2. ${SMALL.sweeps.length} sweeps against ${n.length - 1} iterations`}
      marks={<>{runMark("the same column on 3 and on 15 stages, with the model word changed between the two methods", C02)}{pageMark("ratio of successive norms; iterations for a wanted fall")}</>}>
      <TwoWaysFigure />
      <Grid id="iterates" head={["Newton iteration", "x on the 3 stages", "T on the 3 stages, K", "norm"]}
        rows={ITERATES.map((q, k) => [String(k), q.x.map((v) => f(v, 4)).join(", "), q.T.map((v) => f(v, 1)).join(", "), e(q.norm)])} />
      <Text size="sm">Read the last column of the table.  From iteration 2 to 3 the norm falls from {e(n[2]!, 3)} to {e(n[3]!, 3)}.  The square of {e(n[2]!, 3)} is {e(n[2]! ** 2, 3)}, and the new norm is smaller still.  This is the doubling of digits at work.</Text>
      <Text size="sm">The sweeps keep {g(SMALL_RATIO)} of the residual at each pass on 3 stages and {g(LONG_RATIO)} on 15.  To go down by a factor of ten, the first column needs ln(0.1)/ln({g(SMALL_RATIO)}) = {f(needed(1, 0.1, SMALL_RATIO))} passes and the second {f(needed(1, 0.1, LONG_RATIO))}.</Text>
    </Card>
  );
}

function JacobianBox(): JSX.Element {
  const a = JACOBIAN.analytic, n = JACOBIAN.numerical;
  return (
    <Card id="jacobian" title="A side question: where do the slopes come from?"
      marks={runMark("ethanol and water, 16 stages, with exact and with estimated slopes", "steady/distillation/column03_azeotrope_mesh")}>
      <Text size="sm">The slopes in the Jacobian can come from formulas, or be estimated by moving each unknown a little and evaluating the rows again.  A column of ethanol and water was solved both ways.  It took {a.iterations} iterations with formulas and {n.iterations} with estimates.  The difference is in the work: {a.residuals} evaluations of the rows against {n.residuals}.  Good slopes save work here; they do not change the way.</Text>
    </Card>
  );
}

// ---- section 3 -----------------------------------------------------------------------------------------

function EnergyCard(): JSX.Element {
  const a = SMALL.flows.V2, b = SMALL.fullV2;
  return (
    <Card id="energy" title="Example 3. What the energy balance moves"
      marks={<>{runMark("the column of 15 stages and that of 3 under the full model", C02)}{pageMark("change of the vapor flow in percent")}</>}>
      <EnergyFigure />
      <Text size="sm">On the column of 3 stages the change can be read stage by stage.  With constant flows the vapor from stage 2 is {f(a, 1)} kmol/h.  With the energy balance it is {f(b, 1)} kmol/h, {f(100 * (1 - b / a), 1)} % less, and the distillate holds {f(SMALL.xDfull, 4)} of benzene in place of {f(SMALL.xD, 4)}.  Benzene and toluene need nearly the same heat per mole, so the correction is small.  The simple answer is a good start for the full model.</Text>
    </Card>
  );
}

// ---- section 4 -----------------------------------------------------------------------------------------

function FrontCard(): JSX.Element {
  const [i, setI] = useState<number>(RATE_START), r = SWEEP[i]!, b = byBalance(r.D);
  const where = r.front === null ? (r.T[0]! > 470 ? "above the top stage" : "below the last stage") : `at stage ${f(r.front)}`;
  const last = r.attempts[r.attempts.length - 1]!;
  return (
    <Card id="front" title="Example 4. Where does one kilomole go?"
      marks={<>{runMark("toluene and n-hexadecane, 20 stages, feed on stage 10, reflux ratio 3; twelve distillate rates")}{pageMark("overall balance of toluene with one product taken as pure; the front is where the profile crosses 470 K")}</>}>
      <Box w={360} maw="100%">
        <Group justify="space-between" gap={6}><Text size="xs">distillate rate, twelve recorded runs</Text><Text size="xs" fw={700}>{g(r.D)} kmol/h</Text></Group>
        <Slider aria-label="distillate rate of the recorded run" size="sm" mt={4} value={i} min={0} max={SWEEP.length - 1} step={1} label={null} onChange={setI} marks={SWEEP.map((_, k) => ({ value: k }))} />
      </Box>
      <FrontFigure index={i} />
      <Text size="sm" data-chosen-rate={r.D}>At {g(r.D)} kmol/h of distillate the front stands {where}.  The run needed {r.attempts.length === 1 ? "one attempt" : `${r.attempts.length} attempts`} and {r.iterations} Newton iterations; the answer came from the {START_WORDS[last.start]}.  {r.D === 50 ? "By the balance both products can be pure." : r.D < 50 ? `By the balance the bottoms hold ${g(b.xB, 3)} of toluene.` : `By the balance the distillate holds ${g(b.xD, 4)} of toluene.`}</Text>
      <Text size="sm">Two balances by hand.  At 49 kmol/h the bottoms are 51 kmol/h and hold 1 kmol/h of toluene: 1/51 = {g(byBalance(49).xB, 3)}.  The run gives {g(atD(49).xB, 3)}.  At 51 kmol/h the distillate holds 1 kmol/h of hexadecane, so toluene is 50/51 = {g(byBalance(51).xD, 4)}.  The run gives {g(atD(51).xD, 4)}.</Text>
    </Card>
  );
}

// ---- section 5 -----------------------------------------------------------------------------------------

function StallCard(): JSX.Element {
  const [raw, setK] = useState<number>(ITERATE_KNOB.def), k = Math.min(LAST, Math.max(0, Math.round(raw))), step = largestStep(k), at = STALL.front[k];
  return (
    <Card id="stall" title={`Example 5. ${LAST} iterations of a stall`}
      marks={<>{runMark("the first attempt of the column as shipped, all its iterates, and the second attempt")}{pageMark("largest change of a stage temperature between two iterates; pace of the front")}</>}>
      <Box w={320} maw="100%"><KnobSlider knob={ITERATE_KNOB} value={raw} used={k} onChange={setK} showWhy /></Box>
      <StallFigure k={k} />
      <Text size="sm" data-chosen-iterate={k}>Iteration {k}: norm {e(STALL.norm[k]!)}.  The front {at === null || at === undefined ? "has not formed yet; no stage has reached 470 K" : `stands at stage ${f(at)}, ${f(at - ANSWER.front!)} stages from its place in the answer`}.  {k < LAST ? `The next iteration moves the temperature of stage ${step.stage} by ${f(step.dT)} K, more than that of any other stage.` : "Here the attempt is given up."}</Text>
      <Text size="sm">How long would it have taken?  From iteration 20 to {LAST} the front climbs from stage {f(CRAWL.a, 2)} to {f(CRAWL.b, 2)}, that is {f(CRAWL.moved, 2)} stages in {LAST - 20} iterations.  Another {f(CRAWL.left)} stages are left.  At this pace they would take about {g(CRAWL.more, 2)} iterations more, and an attempt is allowed {BUDGET}.</Text>
    </Card>
  );
}

// ---- section 6 -----------------------------------------------------------------------------------------

function LadderCard(): JSX.Element {
  const r = atD(51), names = ["1", "2", "3", "4"];
  return (
    <Card id="ladder" title="Example 6. Four starts for 51 kmol/h"
      marks={<>{runMark("every attempt of the twelve runs; steps of the march from the log")}{pageMark("sum of the iterations")}</>}>
      <LadderFigure />
      <Grid id="attempts" head={["attempt", "start", "steps of the march", "norm at the start", "iterations", "norm at the end"]}
        rows={r.attempts.map((a, i) => [names[i]!, START_WORDS[a.start]!, a.steps === undefined ? "none" : String(a.steps), e(a.first), String(a.iterations), a.converged ? "converged" : e(a.last)])} />
      <Text size="sm">The third attempt shows the trap once more.  The march hands over at {e(r.attempts[2]!.first)}, which looks close, and Newton crawls for {r.attempts[2]!.iterations} iterations.  The front had not arrived.  The fourth attempt lets the march run on, {r.attempts[3]!.steps} steps in place of {r.attempts[2]!.steps}, and Newton then needs {r.attempts[3]!.iterations}.</Text>
      <Text size="sm">The march takes longer the nearer the rate is to 50: {[55, 52, 51, 50.5, 50.1].map((d) => atD(d).attempts[3]!.steps).join(", ")} steps at 55, 52, 51, 50.5 and 50.1 kmol/h.</Text>
    </Card>
  );
}

// ---- section 7 -----------------------------------------------------------------------------------------

const said = (o: Outcome): string => (o.converged ? `converged, ${o.iterations}` : `failed after ${o.iterations}`);

function DeclareCard(): JSX.Element {
  const total = (s: Start): string => (s.solved ? `converged, ${s.total}` : `failed after ${s.total}`), move = (s: Start): string => f(Math.abs(s.front0! - s.front1!), 2), nine = "49.9", one = "51";
  return (
    <Card id="declare" title="Example 7. What each declaration costs"
      marks={runMark("the column of 20 stages with a start declared; the count is that of the whole run")}>
      <TravelFigure />
      <Grid id="declare" head={["distillate, kmol/h", "declared start", "front has to move, stages", "result and Newton iterations of the run"]}
        rows={[
          [nine, "nothing", "no front yet", said(atD(49.9))], [nine, "seed thermodynamic", move(startAt(49.9, "thermodynamic")), total(startAt(49.9, "thermodynamic"))], [nine, "answer of 49", move(startAt(49.9, 49)), total(startAt(49.9, 49))],
          [one, "nothing", "no front yet", said(atD(51))], [one, "seed thermodynamic", move(startAt(51, "thermodynamic")), said(SEEDED51)], [one, "answer of 52", move(startAt(51, 52)), total(startAt(51, 52))], [one, "answer of 50", move(startAt(51, 50)), total(startAt(51, 50))],
          ["50", "nothing", "no front yet", said(atD(50))], ["50", "answer of 49", move(startAt(50, 49)), total(startAt(50, 49))],
        ]} />
      <Text size="sm">At 49.9 kmol/h the word brings the count from {atD(49.9).iterations} to {startAt(49.9, "thermodynamic").total}, and the neighbor raises it to {startAt(49.9, 49).total}.  At 51 kmol/h it is the other way round: the neighbor brings {atD(51).iterations} down to {startAt(51, 52).total}, and the word leaves {SEEDED51.iterations}.</Text>
      <Text size="sm">The last two rows are a warning.  With nothing declared the run at 50 kmol/h converges on its second attempt.  With the answer of 49 declared it fails, because a declared profile takes the place of the thermodynamic one.  A bad start can be worse than none.</Text>
      <Text size="sm">The march can also be asked for at once, with an empty block <code>{"pseudoTransient { }"}</code> in the solver settings.  At 50 kmol/h it takes {other(50, "march").attempts[0]!.steps} steps and {other(50, "march").iterations} iterations.  At 51 kmol/h the same block turns a run that converges into one that fails.</Text>
    </Card>
  );
}

// ---- section 8 -----------------------------------------------------------------------------------------

function FailedCard(): JSX.Element {
  const last = ATTEMPTS25[3]!, floor = SWEEP_FLOOR[SWEEP_FLOOR.length - 1]!, twenty = SWEEP_FLOOR.find((q) => q.pass === 20)!, full = FULL.find((q) => q.D === 50)!;
  return (
    <Card id="failed" title="Example 8. Moving the specification"
      marks={<>{runMark("toluene and n-hexadecane, 12 stages, feed on stage 6, reflux ratio 3, at five distillate rates", C25)}{runMark("the column of 20 stages by sweeps, and under the full model")}{pageMark("factor between norms")}</>}>
      <FloorFigure />
      <Grid id="rejected" mark="50" head={["distillate, kmol/h", "attempts", "Newton iterations", "result"]}
        rows={SHORTER.map((r) => [g(r.D), String(r.attempts.length), String(r.iterations), r.converged ? "converged" : `failed, best norm ${e(Math.min(...r.attempts.map((a) => a.last)))}`])} />
      <Text size="sm">The last attempt falls from {e(last[0]!, 3)} to {e(last[15]!, 3)} in 15 iterations, and to {e(last[LAST]!, 3)} in the {LAST - 15} that follow.  The tolerance is {e(TOLERANCE, 1)}, still {g(last[LAST]! / TOLERANCE, 2)} times lower.  With 45 kmol/h, the rate that the diagnosis proposes, the same column converges in {shorterAt(45).iterations} iterations.  The price is known from section 4: 5 kmol/h of toluene leave with the bottoms.</Text>
      <Text size="sm">Other methods meet a floor on this specification too.  On the column of 20 stages the sweeps reach {e(twenty.balance)} at pass {twenty.pass} and stand at {e(floor.balance)} at pass {floor.pass}.  The full model stops at {e(full.last)}.  Both are above the tolerance, and both runs fail.</Text>
    </Card>
  );
}

// ---- section 9 -----------------------------------------------------------------------------------------

function LiquidsCard(): JSX.Element {
  const s = LIQUIDS.two.stages, extra = LIQUIDS.two.norms.slice(1).reduce((q, v) => q + v.length - 1, 0);
  return (
    <Card id="liquids" title="Example 9. One declaration later"
      marks={<>{runMark("water and 1-butanol, 12 stages, one liquid allowed: rejected", "steady/distillation/column29_refused_two_liquids")}{runMark("the same with two liquids allowed", "steady/distillation/column29b_two_liquid_stages")}{pageMark("sum of the iterations")}</>}>
      <LiquidsFigure />
      <Text size="sm">On stage {LIQUIDS.stage} the rejected liquid has {f(LIQUIDS.x, 3)} of water at {f(LIQUIDS.T)} K.  Its tangent-plane distance is {f(LIQUIDS.tm, 4)}, and the liquid that would leave it holds {f(LIQUIDS.second, 3)} of water.</Text>
      <Text size="sm">With two liquids allowed the solver starts from this answer and needs {extra} iterations more.  Each stage then carries one liquid with {f(s[0]!.x1, 3)} of water and one with {f(s[0]!.x2, 3)}.  All twelve stages stand at the same temperature, {f(s[0]!.T)} K.  It must be so: two components in three phases at one pressure leave no temperature to choose.
        What changes from stage to stage is the amount of each liquid: the butanol-rich one makes {f(100 * s[0]!.share, 0)}{"\u00a0"}% of the liquid at the top and {f(100 * s[11]!.share, 0)} % at the bottom.</Text>
    </Card>
  );
}

// ---- the problems ----------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const h = [0.31, 0.22, 0.16, 0.11], q = Number(ratio(h, 0, 3).toFixed(2));
  const list: { id: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: `The norm of a run reads ${h.join(", ")} at four successive iterations.  Is this Newton near its answer?  How many more iterations are needed to reach ${e(TOLERANCE, 1)} at the same pace?`,
      a: <>The ratios are 0.71, 0.73 and 0.69: a fixed share survives, so this is either a method of sweeps or a Newton that takes short steps.  Newton near its answer would square the norm.  With {q} the count is ln({e(TOLERANCE, 1)}/0.11)/ln({q}) = {f(needed(0.11, TOLERANCE, q), 0)} more iterations.</> },
    { id: "p2", q: "A column receives 100 kmol/h with 30 kmol/h of the light component, far more volatile than the heavy one.  At which distillate rate does the front cross the column?  Converged answers exist for 29, 30 and 33 kmol/h.  Which one should start a run at 31 kmol/h?",
      a: <>The front crosses at 30 kmol/h, where the distillate equals the light component fed.  At 31 kmol/h, 1 kmol/h of the heavy component goes to the top, so the front stands high.  At 33 kmol/h it stands high as well, and at 29 low.  The answer of 33 is the start to try, although 30 is nearer in rate.  In the column of this chapter the front moves only {f(Math.abs(atD(51).front! - atD(52).front!), 2)} stages between 51 and 52 kmol/h, and {f(atD(50).front! - atD(51).front!)} between 50 and 51.</> },
    { id: "p3", q: `The last attempt of a run stands flat at ${e(3e-7, 1)} for 60 iterations.  Both products are pure to five digits.  Name two things to do, in order.`,
      a: <>First compare the specification with the feed: a flat norm and two pure products suggest a rate equal to the feed of one component.  Then move the rate a few percent away from it, or specify a purity or a recovery in its place.  In Example 8 the step from 50 to 45 kmol/h turned {shorterAt(50).iterations} lost iterations into {shorterAt(45).iterations} good ones.  More iterations would not help.</> },
    { id: "p4", q: "A column of water and an alcohol converges in 6 iterations to 1.5·10⁻¹⁴, and the run is rejected.  What was tested after convergence?  What should be declared, and what will be seen at the start of the next solve?",
      a: <>The liquid of each stage was tested against splitting, by its tangent-plane distance.  A negative value rejects the column.  Two liquids per stage have to be allowed.  The next solve starts from the converged one-liquid answer, but its norm jumps up, here to {e(LIQUIDS.two.norms[1]![0]!)}, because the new rows are read for the first time.  It is the same jump as in section 3.</> },
  ];
  return (
    <Card id="problems" title="Four problems, each with its solution" marks={<>{runMark("counts and fronts of the recorded runs")}{pageMark("each solution shows its working")}</>}>
      {list.map((p, i) => (
        <Box key={p.id} data-problem={p.id}>
          <Text size="sm"><b>{i + 1}.</b> {p.q}</Text>
          <details><summary style={{ cursor: "pointer" }}><Text span size="sm">Worked solution</Text></summary><Text size="sm" mt={4}>{p.a}</Text></details>
        </Box>
      ))}
    </Card>
  );
}

// ---- the chapter --------------------------------------------------------------------------------------------

const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
  ({ id, title: CONVERGENCE_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function ColumnConvergenceTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: CONVERGENCE_TITLE,
    question: CONVERGENCE_OPENING,
    openingNumber: (
      <Text component="div" size="sm" data-opening-number="">
        Counted in Newton iterations the three runs take {atD(49).iterations}, {atD(50).iterations} and {atD(51).iterations}.  Between the first and the third a zone of steep temperature crosses the column, from stage {f(atD(49).front!, 0)} to stage {f(atD(51).front!, 0)}.  Of {NEAR.length + FAR.length} starts that put this zone either almost right or more than half a stage wrong, all {NEAR.length} of the first kind work and all {FAR.length} of the second fail. {runMark("the column as shipped and copies of it")}
      </Text>
    ),
    steps: CONVERGENCE_STEPS, quiz: CONVERGENCE_QUIZ, limits: CONVERGENCE_LIMITS, predictions: [],
    blocks: [
      section("rows", 1, bench(<RowsCard />)),
      section("ways", 2, bench(<WaysCard />), bench(<JacobianBox />)),
      section("energy", 3, bench(<EnergyCard />)),
      section("front", 4, bench(<FrontCard />)),
      section("stall", 5, bench(<StallCard />)),
      section("ladder", 6, bench(<LadderCard />)),
      section("declare", 7, bench(<DeclareCard />)),
      section("failed", 8, bench(<FailedCard />)),
      section("liquids", 9, bench(<LiquidsCard />)),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="column-convergence" doc={doc} />;
}

export default ColumnConvergenceTool;
