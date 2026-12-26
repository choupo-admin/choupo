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
  UfOptimalControlTool -- the chapter "When to turn the wash water on" (tool id
  `uf-optimal-control`; BACKLOG C1009), handbook form.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Every time, volume, flux, salt,
  fitted number and interval is a native run stored in ufOptimalControlTable.json.
  The hand examples (two points, a count of diavolumes, a wash time, the
  flatness of the summit, an area for another time) are page arithmetic in
  ufOptimalControlFacts.ts, each shown beside the run it meets.  The three
  controls choose stored rows, never a value between two rows.  The readings of
  the two designs are SYNTHETIC and are called so wherever they appear.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Group, NativeSelect, SegmentedControl, Stack, Table, Text, Title } from "@mantine/core";

import {
  AFTERNOON, AREA_RUN, BENCH, CASES, CG, ENDS, FIRST, FITS, GEL_OVER_E, GRID, K, LAST_BY_HAND, LP, MASS, MODELS, N_WASH, RIG, TASK, areaFor, cornerByHand, diavolumesByHand, f, flatByHand, k, law, least, lmh,
  meanAt, minutes, plateauByHand, promisedAreas, recipe, regret, twoPoints, washByHand, within, type DesignId, type EndId, type Recipe,
} from "./ufOptimalControlFacts.js";
import { AfternoonFigure, FitsFigure, FrontFigure, PressureFigure, ProductFigure, PromiseFigure, RoutesFigure, TimesFigure, nameOf } from "./UfOptimalControlFigures.js";
import { UFOC_LIMITS, UFOC_OPENING, UFOC_QUIZ, UFOC_STEPS, UFOC_TITLE } from "./ufOptimalControlLesson.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const runMark = (of: string, note: string): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: of, commit: "stored results" }} note={note} />;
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

const pct = (v: number, d = 0): string => `${f(100 * v, d)} %`;
const signed = (v: number, d: number): string => `${v > 0 ? "+" : ""}${f(v, d)}`;
const FLAT = { lineHeight: 0 } as const, GEL = <>c<sub style={FLAT}>g</sub></>;
const FLUX = "L/(m² h)";
const best = recipe("thenConc", GEL_OVER_E), late = recipe("thenConc", TASK.final), low = least("thenConc"), lowLast = least("last");

// ---- section 1 ------------------------------------------------------------------------------------------

function BatchCard(): JSX.Element {
  const N = diavolumesByHand(TASK.salt0, TASK.saltEnd), small = MASS / TASK.final, rows: readonly (readonly [string, { V: number; water: number; t: number }])[] = [["at the start", FIRST], ["in between", best], ["at the end", late]];
  return (
    <Card id="batch" title="Example 1. Grams, liters and washes"
      marks={<>{runMark(CASES.plant, "three recipes for the same product, written into copies of the case")}{pageMark("mass balance of the polymer and of the salt; diavolumes from the logarithm of the salt ratio")}{declared("the salt passes the membrane freely in the hand sums")}</>}>
      <RoutesFigure />
      <Text size="sm"><b>The polymer.</b>  The vessel holds {k(TASK.V0)} L × {f(TASK.C0, 0)} g/L = {f(MASS / 1000, 1)} kg of polymer, and all of it stays.  At {f(TASK.final, 0)} g/L that mass fills {k(MASS)}/{f(TASK.final, 0)} = {f(small, 0)} L.</Text>
      <Text size="sm"><b>The salt.</b>  At the start there are {k(TASK.V0)} L × 1 g/L = {k(1000)} g.  Concentrating to {f(small, 0)} L leaves {f(small * TASK.salt0 / 1000, 0)} g in the vessel, still at 1 g/L.  The product may hold only {f(TASK.saltEnd, 0)} mg/L, that is {f(small * TASK.saltEnd / 1000, 1)} g.  Concentration alone removes {pct(1 - small / TASK.V0, 1)} of the salt and is far from enough, because the customer counts milligrams in a liter.</Text>
      <Text size="sm"><b>The washes.</b>  From {k(TASK.salt0)} to {f(TASK.saltEnd, 0)} mg/L the salt must fall 50 times.  N = ln 50 = {f(N, 2)} diavolumes.  In the full vessel that is {f(N, 2)} × {k(TASK.V0)} = {k(N * TASK.V0, 4)} L of water.  In {f(small, 0)} L it is {f(N * small, 0)} L.</Text>
      <Grid id="batch" head={["the wash comes", "volume washed, L", "wash water, L", "total time, h"]} rows={rows.map(([n, r]) => [n, f(r.V, 1), k(r.water, 4), f(r.t, 2)])} />
      <Text size="sm">The runs use slightly more water than the hand sums.  The membrane of the case holds back a small part of the salt, and it needs {f(best.N, 2)} diavolumes in place of {f(N, 2)}.</Text>
    </Card>
  );
}

// ---- section 2 ------------------------------------------------------------------------------------------

function BenchCard(): JSX.Element {
  const top = BENCH[BENCH.length - 1]!, one = BENCH.find((r) => r.tmp === 1)!, knee = (J: number): number => J / LP;
  return (
    <Card id="bench" title="Example 2. Read the corner of a curve"
      marks={<>{runMark(CASES.bench, `the bench at ${BENCH.length} pressures with four liquids`)}{pageMark("slope of the water line; plateau flux divided by that slope")}</>}>
      <PressureFigure />
      <Text size="sm">Water gives {f(one.water, 0)} {FLUX} at 1 bar and {f(top.water, 0)} at 6 bar: a slope of {f(LP, 0)} {FLUX} for each bar.  That slope is the permeance of the clean membrane.</Text>
      <Text size="sm">The solution with 80 g/L stays at {f(top.c80, 1)} {FLUX}.  The water line reaches this flux at {f(top.c80, 1)}/{f(LP, 0)} = {f(knee(top.c80), 2)} bar.  Above that pressure the film sets the flux.  For 20 g/L the corner is at {f(top.c20, 1)}/{f(LP, 0)} = {f(knee(top.c20), 2)} bar, and for 5 g/L at {f(top.c5, 1)}/{f(LP, 0)} = {f(knee(top.c5), 2)} bar.</Text>
      <Grid id="bench" head={["pressure, bar", "water", "5 g/L", "20 g/L", "80 g/L"]} rows={BENCH.filter((r) => [0.5, 1, 1.5, 2, 3, 6].includes(r.tmp)).map((r) => [String(r.tmp), f(r.water, 1), f(r.c5, 1), f(r.c20, 1), f(r.c80, 1)])} />
      <Text size="sm">Fluxes in {FLUX}.  A reading below the corner speaks of the clean membrane.  A reading above it speaks of the film.  The gel law is fitted to the second kind.  Check it on the spot: raise the pressure, and the flux must stay.</Text>
    </Card>
  );
}

// ---- section 3 ------------------------------------------------------------------------------------------

/** The two extreme concentrations of a design, by hand, as read and with the higher flux 5 % up. */
export function handFit(d: DesignId): { a: { C: number; J: number }; b: { C: number; J: number }; fit: { k: number; cg: number }; off: { k: number; cg: number } } {
  const a = meanAt(d, FITS[d].cMin), b = meanAt(d, FITS[d].cMax);
  return { a, b, fit: twoPoints(a, b), off: twoPoints(a, { C: b.C, J: 1.05 * b.J }) };
}
function FitCard(): JSX.Element {
  const h = handFit("A"), w = handFit("B");
  const row = (d: DesignId, name: string): string[] => { const q = FITS[d]; return [name, String(q.n), `${f(q.cMin, 0)} to ${f(q.cMax, 0)}`, `${f(lmh(q.k), 1)} ± ${f(lmh(q.k_ci), 1)}`, `${f(q.cg, 0)} ± ${f(q.cg_ci, 0)}`, `${f(q.best, 0)} ± ${f(q.best_ci, 0)}`, pct(q.rms, 1)]; };
  return (
    <Card id="fit" title="Example 3. A line through two points, then through all of them"
      marks={<>{runMark(CASES.fit, "k and the gel concentration fitted to two sets of synthetic readings, with their 95 % intervals")}{declared("synthetic readings: fluxes of the engine on a rig with known values, times random noise of 3 %")}{pageMark("means of three readings; the line through two of them")}</>}>
      <FitsFigure />
      <Text size="sm"><b>By hand.</b>  Take the first set.  Its three readings at {f(h.a.C, 0)} g/L have a mean of {f(h.a.J, 1)} {FLUX}, and the three at {f(h.b.C, 0)} g/L a mean of {f(h.b.J, 1)}.  So k = ({f(h.a.J, 1)} − {f(h.b.J, 1)})/ln({f(h.b.C, 1)}/{f(h.a.C, 1)}) = {f(h.fit.k, 1)} {FLUX}.
        Then {GEL} = {f(h.b.C, 1)} × e<sup style={FLAT}>{f(h.b.J, 1)}/{f(h.fit.k, 1)}</sup> = {f(h.fit.cg, 0)} g/L.  The fit through all {FITS.A.n} readings gives {f(FITS.A.cg, 0)}.</Text>
      <Text size="sm"><b>Now spoil one point.</b>  Let the flux at {f(h.b.C, 0)} g/L be 5 % higher.  The same two lines of arithmetic give {GEL} = {f(h.off.cg, 0)} g/L: {pct(h.off.cg / h.fit.cg - 1)} more.  Do the same with the second set, at {f(w.b.C, 0)} g/L.  Its gel concentration goes from {f(w.fit.cg, 0)} to {f(w.off.cg, 0)} g/L, only {pct(w.off.cg / w.fit.cg - 1)} more.  The nearer the last reading is to the gel concentration, the less an error grows.</Text>
      <Grid id="fit" head={["synthetic readings", "number", "concentrations, g/L", `k, ${FLUX}`, "gel concentration, g/L", "best switch, g/L", "scatter around the line"]} rows={[row("A", "up to 40 g/L"), row("B", "up to 150 g/L"), ["the rig itself", "—", "—", f(K, 1), f(CG, 0), f(GEL_OVER_E, 0), "—"]]} />
      <Text size="sm">Both lines match their points within {f(100 * Math.max(FITS.A.rms, FITS.B.rms), 0)} %.  The intervals of the gel concentration differ by a factor of {f(FITS.A.cg_ci / FITS.B.cg_ci, 1)}.  In both sets k and {GEL} are tied together: a line that is a little flatter reaches zero a little later, and it passes the points almost as well.  Never round one of the two alone, and never take k from one fit and {GEL} from another.</Text>
    </Card>
  );
}

// ---- section 4 ------------------------------------------------------------------------------------------

const PRESSURES = [5, 1, 0.4] as const;
function ProductCard(): JSX.Element {
  const [tmp, setTmp] = useState<number>(5), at = law(tmp), strong = law(5), hand = [5, 20, 80, GEL_OVER_E, 200], pressureLimit = LP * 0.4;
  return (
    <Card id="product" title="Example 4. Five concentrations, one product"
      marks={<>{runMark(CASES.plant, "one concentration run at each of three pressures; the unit prints the gel concentration over e and the largest product it met")}{pageMark("the gel law at five concentrations; the corner between pressure and film")}</>}>
      <SegmentedControl size="xs" value={String(tmp)} onChange={(v) => setTmp(Number(v))} data={PRESSURES.map((p) => ({ value: String(p), label: `${p} bar` }))} aria-label="pressure across the membrane" style={{ alignSelf: "flex-start" }} />
      <ProductFigure tmp={tmp} />
      <Text size="sm" data-reading="">At {tmp} bar the unit finds the largest product, {k(at.max, 4)} g/(m² h), at {f(at.best, 1)} g/L.  {Math.abs(at.best / GEL_OVER_E - 1) < 1e-4 ? "That is the gel concentration over e." : `The gel concentration over e, ${f(GEL_OVER_E, 1)} g/L, is not the best place at this pressure.`}</Text>
      <Grid id="product" head={["C, g/L", `flux by hand, ${FLUX}`, "C times flux, g/(m² h)", "hours to wash the batch"]} rows={hand.map((C) => { const film = plateauByHand(C, K, CG), J = Math.min(film, LP * tmp), c = f(C, C === GEL_OVER_E ? 1 : 0); return [c, J < film ? `${f(LP, 0)} × ${tmp} = ${f(J, 1)} (pressure)` : `${f(K, 1)} × ln(${f(CG, 0)}/${c}) = ${f(J, 1)} (film)`, k(C * J, 4), f(washByHand(best.N, C, J), 2)]; })} />
      <Text size="sm">Take 5 bar.  At {f(GEL_OVER_E, 1)} g/L the ratio {f(CG, 0)}/{f(GEL_OVER_E, 1)} is e, its logarithm is one, and the flux is k itself: {f(K, 1)} {FLUX}.  The product is {f(GEL_OVER_E, 1)} × {f(K, 1)} = {k(GEL_OVER_E * K, 4)}, and the unit finds {k(strong.max, 4)}.</Text>
      <Text size="sm"><b>At low pressure.</b>  At 0.4 bar the clean membrane passes at most {f(LP, 0)} × 0.4 = {f(pressureLimit, 0)} {FLUX}, less than k.  The film takes over only where k ln({GEL}/C) falls to that value: C = {f(CG, 0)} × e<sup style={FLAT}>−{f(pressureLimit, 0)}/{f(K, 1)}</sup> = {f(cornerByHand(0.4), 1)} g/L.  The unit finds {f(law(0.4).best, 1)}.  A quick test: at the concentration of the wash, does the flux still answer to the pressure?  If it does, the rule does not hold.</Text>
    </Card>
  );
}

// ---- section 5 ------------------------------------------------------------------------------------------

const ENDINGS = [{ value: "thenConc", label: "wash, then concentrate to 200 g/L" }, { value: "last", label: "the wash is last" }];
function SwitchCard({ end, setEnd, at, setAt }: { end: EndId; setEnd: (e: EndId) => void; at: number; setAt: (v: number) => void }): JSX.Element {
  const r = recipe(end, at), m = least(end), n90 = recipe("thenConc", 90), rows = [40, 60, 80, 100, GEL_OVER_E, 120, 140, 160, 200], hand = washByHand(best.N, best.at, K);
  return (
    <Card id="switch" title="Example 5. The same batch, opened at another moment"
      marks={<>{runMark(CASES.plant, `${GRID.last.length} switch concentrations for each of two recipes; the recipe opens the water when the polymer reaches the switch and closes when the salt of the product is right`)}{pageMark("wash time from the diavolumes of the run; the formula for a wash that comes last; the flatness of the summit")}</>}>
      <Group gap="sm" align="flex-end">
        <SegmentedControl size="xs" value={end} onChange={(v) => setEnd(v as EndId)} data={ENDINGS} aria-label="what follows the wash" />
        <NativeSelect size="xs" label="the wash begins at, g/L" value={String(at)} onChange={(e) => setAt(Number(e.currentTarget.value))} data={GRID.last.map((q) => ({ value: String(q.at), label: q.at === GEL_OVER_E ? `${nameOf(q.at)} (gel / e)` : nameOf(q.at) }))} />
      </Group>
      <TimesFigure end={end} at={at} />
      <Text size="sm" data-reading="">Open the water at {nameOf(at)} g/L: {f(r.t1, 2)} h to concentrate, {f(r.t2, 2)} h to wash{end === "thenConc" ? <>, {f(r.t3, 2)} h to concentrate again</> : null}.  Total {f(r.t, 2)} h, {minutes(r.t - m.t)} more than the least row, with {f(r.water, 0)} L of water and a product of {f(r.product, 0)} L at {f(r.C, 0)} g/L.</Text>
      <Text size="sm"><b>The wash by hand.</b>  At {f(GEL_OVER_E, 1)} g/L the {f(MASS / 1000, 1)} kg fill {f(best.V, 1)} L.  {f(best.N, 2)} diavolumes are {f(best.N * best.V, 0)} L.  The membrane passes {f(RIG.area, 2)} m² × {f(K, 1)} {FLUX} = {f(RIG.area * K, 1)} L/h.  The wash takes {f(best.N * best.V, 0)}/{f(RIG.area * K, 1)} = {f(hand, 2)} h, and the run {f(best.t2, 2)} h.</Text>
      <Text size="sm"><b>The climb.</b>  In the table the first and the third time change with the switch.  Their sum does not: {f(recipe("thenConc", 60).t1, 2)} + {f(recipe("thenConc", 60).t3, 2)} at 60 g/L and {f(recipe("thenConc", 140).t1, 2)} + {f(recipe("thenConc", 140).t3, 2)} at 140 g/L are both {f(late.t1, 2)} h.</Text>
      <Grid id="switch" mark={nameOf(at)} head={["wash begins at, g/L", "concentrate, h", "wash, h", "concentrate again, h", "total, h", "wash water, L", "total if the wash is last, h"]}
        rows={rows.map((c) => { const q = recipe("thenConc", c); return [nameOf(c), f(q.t1, 2), f(q.t2, 2), f(q.t3, 2), f(q.t, 2), f(q.water, 0), f(recipe("last", c).t, 2)]; })} />
      <Text size="sm"><b>The wash last.</b>  The run needs N = {f(N_WASH, 2)} diavolumes.  N/(N − 1) = {f(N_WASH / (N_WASH - 1), 3)}, and the formula gives {f(CG, 0)} × e<sup style={FLAT}>−{f(N_WASH / (N_WASH - 1), 3)}</sup> = {f(LAST_BY_HAND, 1)} g/L.  The least of the runs is {nameOf(lowLast.at)} g/L.  The plant of the ultrafiltration bench page also prints this formula, with its own number of diavolumes, and shows it beside {GEL}/e.
        Opening the water at {f(GEL_OVER_E, 1)} g/L in this recipe loses {minutes(recipe("last", GEL_OVER_E).t - lowLast.t)}.  But the product is then {f(recipe("last", GEL_OVER_E).product, 0)} L and not {f(lowLast.product, 0)} L.</Text>
      <Text size="sm"><b>Why the valley is flat.</b>  Near a summit a curve is almost level.  Here the wash lengthens by half of the square of the relative distance.  At 90 g/L the distance is 1 − 90/{f(GEL_OVER_E, 1)} = {pct(1 - 90 / GEL_OVER_E)}, and half of its square is {pct(flatByHand(90), 1)}.  The runs give {f(n90.t2, 3)} h in place of {f(best.t2, 3)} h: {pct(n90.t2 / best.t2 - 1, 1)} more.</Text>
    </Card>
  );
}

// ---- section 6 ------------------------------------------------------------------------------------------

function PriceCard(): JSX.Element {
  const row = (d: DesignId, i: number, n: string): string[] => { const p = MODELS[d].promised[i]!, kk = i === 1 ? FITS[d].k : ENDS[d][i === 0 ? 0 : 1]!.k, cg = i === 1 ? FITS[d].cg : ENDS[d][i === 0 ? 0 : 1]!.cg; return [n, f(cg, 0), f(lmh(kk), 1), f(p.t, 2), f(areaFor(p.t, TASK.budget), 2)]; };
  const a = promisedAreas("A", TASK.budget), b = promisedAreas("B", TASK.budget), true8 = areaFor(low.t, TASK.budget);
  return (
    <Card id="price" title="Example 6. The recipe forgives, the promise does not"
      marks={<>{runMark(CASES.fitted, "each fitted model run with its own switch, and the same recipe run on the rig")}{declared("the film coefficient of the bench holds on the plant; synthetic readings")}{pageMark("area = area of the run × time of the run / time allowed")}</>}>
      <PromiseFigure />
      <Text size="sm"><b>What the plant does.</b>  The recipe of the first fit opens the water at {f(MODELS.A.at, 0)} g/L, and the rig needs {f(MODELS.A.comes.t, 3)} h.  The recipe of the second opens it at {f(MODELS.B.at, 0)} g/L, and the rig needs {f(MODELS.B.comes.t, 3)} h.  The least of all runs is {f(low.t, 3)} h.  The losses are {f(3600 * regret(MODELS.A.comes), 0)} and {f(3600 * regret(MODELS.B.comes), 0)} seconds.</Text>
      <Text size="sm"><b>What the models announce.</b>  Hold {GEL} at the low end of its interval, fit k again to the same readings, and run the batch.  Do the same at the high end.</Text>
      <Grid id="price" head={["model from synthetic readings", "gel concentration, g/L", `k, ${FLUX}`, "time announced, h", `area for ${f(TASK.budget, 0)} h, m²`]}
        rows={[row("A", 0, "up to 40 g/L, low end"), row("A", 1, "up to 40 g/L, the fit"), row("A", 2, "up to 40 g/L, high end"), row("B", 0, "up to 150 g/L, low end"), row("B", 1, "up to 150 g/L, the fit"), row("B", 2, "up to 150 g/L, high end"), ["the rig itself", f(CG, 0), f(K, 1), f(low.t, 2), f(true8, 2)]]} />
      <Text size="sm">An engineer who must finish in {f(TASK.budget, 0)} hours buys area.  With the first set the answer lies between {f(Math.min(...a), 1)} and {f(Math.max(...a), 1)} m², and the plant needs {f(true8, 2)}.  The low number is too little membrane, and the batch is late every day.  With the second set the answer lies between {f(Math.min(...b), 2)} and {f(Math.max(...b), 2)} m².  Readings close to the gel concentration bought that.</Text>
      <Text size="sm"><b>What is not in the table.</b>  If the plant's channel gives a film coefficient 20 % lower than the bench, every flux on the plateau is 20 % lower.  The batch then takes 1/0.8 = 1.25 times as long, and no interval of this page would have given a warning.</Text>
    </Card>
  );
}

// ---- section 7 ------------------------------------------------------------------------------------------

function FrontCard({ at }: { at: number }): JSX.Element {
  const list = [GEL_OVER_E, 130, 150, 160, 170, 180, 200], nine = within(9);
  const cell = (r: Recipe, i: number): string[] => { const p = i ? recipe("thenConc", list[i - 1]!) : null; return [nameOf(r.at), f(r.t, 2), f(r.water, 0), signed(60 * (r.t - best.t), 0), signed(r.water - best.water, 0), p ? f(60 * (r.t - p.t) / (p.water - r.water), 2) : "—", f(areaFor(r.t, TASK.budget), 2)]; };
  return (
    <Card id="front" title="Example 7. What a liter less costs in minutes"
      marks={<>{runMark(CASES.plant, "the runs with a last concentration, and one run with the larger area")}{pageMark("differences of rows; minutes for each liter saved from one row to the next; area for the time allowed")}{declared(`a day of ${f(TASK.budget, 0)} hours, and a limit of nine`)}</>}>
      <FrontFigure at={at} />
      <Grid id="front" head={["wash begins at, g/L", "time, h", "wash water, L", "minutes more", "liters", "minutes for each liter saved, from the row above", `area for ${f(TASK.budget, 0)} h, m²`]} rows={list.map((c, i) => cell(recipe("thenConc", c), i))} />
      <Text size="sm">The first liters are nearly free.  From {nameOf(list[0]!)} to 130 g/L each liter saved costs {f(60 * (recipe("thenConc", 130).t - best.t) / (best.water - recipe("thenConc", 130).water), 1)} minutes.  From 180 to 200 g/L it costs {f(60 * (late.t - recipe("thenConc", 180).t) / (recipe("thenConc", 180).water - late.water), 1)}.</Text>
      <Text size="sm"><b>With a limit of nine hours.</b>  The row with the least water that still ends in time is {nameOf(nine.at)} g/L: {f(nine.t, 2)} h and {f(nine.water, 0)} L.</Text>
      <Text size="sm"><b>With a limit of {f(TASK.budget, 0)} hours.</b>  No row of the table fits, so the membrane must grow.  For the switch at {f(GEL_OVER_E, 1)} g/L: {f(RIG.area, 3)} × {f(best.t, 3)}/{f(TASK.budget, 0)} = {f(areaFor(best.t, TASK.budget), 3)} m².  The engine, run once with {f(AREA_RUN.m2, 3)} m², ends at {f(AREA_RUN.t, 3)} h.  The last column shows what saving water costs in membrane: at 160 g/L {f(areaFor(recipe("thenConc", 160).t, TASK.budget), 2)} m².</Text>
      <Text size="sm">A cost for each kilogram would join the three columns in one number.  It needs the prices of membrane, water and hours, and this page has none.  The plant of the ultrafiltration bench page has a cost sheet with empty boxes for them.</Text>
    </Card>
  );
}

// ---- section 8 ------------------------------------------------------------------------------------------

function CompareCard(): JSX.Element {
  const a = AFTERNOON, hand = Math.exp(-1), J0 = plateauByHand(a.C0, lmh(FITS.B.k), FITS.B.cg);
  return (
    <Card id="compare" title="Example 8. A sheet to fill before the pump starts"
      marks={<>{runMark(CASES.fitted, `the fitted model on the bench: ${f(a.V0, 0)} L at ${f(a.C0, 0)} g/L, ${a.area} m², one diavolume`)}{declared("a model fitted to the synthetic readings up to 150 g/L, not to a real session")}{pageMark("the gel law with the fitted numbers; the salt after one diavolume")}</>}>
      <AfternoonFigure />
      <Text size="sm"><b>By hand first.</b>  At the start J = {f(lmh(FITS.B.k), 2)} × ln({f(FITS.B.cg, 0)}/{f(a.C0, 0)}) = {f(J0, 1)} {FLUX}, and the run gives {f(a.J0, 1)}.  The {f(a.V0 * a.C0, 0)} g of polymer fill {f(a.V0 * a.C0, 0)}/{f(a.at, 1)} = {f(a.V0 * a.C0 / a.at, 2)} L at the switch.  One diavolume leaves e<sup style={FLAT}>−1</sup> = {f(hand, 3)} of the salt, and the run leaves {f(a.kept, 3)}.</Text>
      <Grid id="compare" head={["quantity", "model of this page", "measured with", "if it differs, suspect"]} rows={[
        ["time to reach the switch, h", f(a.t1, 2), "a clock and the volume in the tank", "k, or the charge that was weighed"],
        [`flux during the wash, ${FLUX}`, f(a.J, 1), "a balance under the permeate", "the gel concentration or k, if it is off from the start"],
        ["change of that flux during the wash", "none", "the same balance, every ten minutes", "fouling, or water that does not match the permeate"],
        ["volume at the switch, L", f(a.V, 2), "the level of the tank", "liquid left in pipes and module"],
        ["salt after one diavolume, part of the start", f(a.kept, 2), "a conductivity meter, with its own calibration", "salt held back, or a tank that is not mixed"],
        ["wash water, L", f(a.water, 2), "the bottle, weighed before and after", "a volume that drifted"],
      ]} />
      <Text size="sm">The third column is filled in at the bench.  Then divide each difference by the value of the model.  The synthetic readings scatter by {pct(FITS.B.rms, 0)} around their fitted line.  A difference of that size says nothing about the model.  A flux that is ten percent low during the whole wash does.</Text>
      <Text size="sm"><b>Before the recipe is copied.</b>  At the switch only {f(a.V, 2)} L are left.  Pump, pipes and module must stay full with less than that.  Ask for the smallest volume of the bench.  If it is larger, start with more liquid, or switch earlier.</Text>
      <Text size="sm">The conditions of a laboratory change from year to year, and with them every number of the second column.  The page therefore gives no range in which a result is right.  The reference is the engine, run with the fit and the conditions of the session.</Text>
    </Card>
  );
}

// ---- the problems ----------------------------------------------------------------------------------------

/** The two readings of problem 1, stated by the problem: a polymer that is not the one of the page. */
export const P1 = { a: { C: 10, J: 48 }, b: { C: 60, J: 21 } } as const;
function Problems(): JSX.Element {
  const p1 = twoPoints(P1.a, P1.b), N50 = diavolumesByHand(TASK.salt0, 50), V110 = MASS / GEL_OVER_E, w50 = washByHand(N50, GEL_OVER_E, K), r60 = recipe("thenConc", 60), corner = K / LP, a = AFTERNOON, kB = lmh(FITS.B.k), cg10 = a.at * Math.exp(0.9 * a.J / kB);
  const lo = MODELS.A.promised[2]!, six = areaFor(best.t, 6);
  const list: { id: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: `Another polymer gives a plateau of ${P1.a.J} ${FLUX} at ${P1.a.C} g/L and of ${P1.b.J} at ${P1.b.C} g/L.  Find k and the gel concentration by hand.  At what concentration is the wash fastest, and what is the flux there?`,
      a: <>k = ({P1.a.J} − {P1.b.J})/ln({P1.b.C}/{P1.a.C}) = {f(p1.k, 1)} {FLUX}.  {GEL} = {P1.b.C} × e<sup style={FLAT}>{P1.b.J}/{f(p1.k, 1)}</sup> = {f(p1.cg, 0)} g/L.  The best place is {f(p1.cg, 0)}/2.718 = {f(p1.cg / Math.E, 0)} g/L, above the last reading: measure once more nearer to it.  The flux there is k, {f(p1.k, 1)} {FLUX}.</> },
    { id: "p2", q: `The customer of the page accepts 50 mg/L of salt in place of ${f(TASK.saltEnd, 0)}.  How many diavolumes are needed?  How long is the wash at ${f(GEL_OVER_E, 1)} g/L, and does the best switch move?`,
      a: <>N = ln({k(TASK.salt0)}/50) = {f(N50, 2)}.  The volume is {f(V110, 1)} L, so the water is {f(N50 * V110, 0)} L.  At {f(RIG.area * K, 1)} L/h the wash takes {f(w50, 2)} h, against {f(best.t2, 2)} h.  With a last climb to {f(TASK.final, 0)} g/L the best switch stays at {GEL}/e: N multiplies the wash time at every switch by the same number.</> },
    { id: "p3", q: `The pump of the plant is changed, and the pressure falls to 0.3 bar.  Where is the wash fastest now?  Below what pressure does the rule "gel concentration over e" fail on this rig?`,
      a: <>At 0.3 bar the clean membrane passes {f(LP, 0)} × 0.3 = {f(LP * 0.3, 1)} {FLUX}.  The film takes over at C = {f(CG, 0)} × e<sup style={FLAT}>−{f(LP * 0.3, 1)}/{f(K, 1)}</sup> = {f(cornerByHand(0.3), 0)} g/L, and that corner is the best place.  The rule fails when the membrane cannot pass k: below {f(K, 1)}/{f(LP, 0)} = {f(corner, 2)} bar.</> },
    { id: "p4", q: `A colleague opens the water at 60 g/L because "the flux is still good there".  Use the table of Example 5.  How many minutes and how many liters does it cost, with a last climb to ${f(TASK.final, 0)} g/L?`,
      a: <>{f(r60.t, 2)} − {f(best.t, 2)} = {f(r60.t - best.t, 2)} h, that is {minutes(r60.t - best.t)}.  The wash itself uses {f(r60.water, 0)} L in place of {f(best.water, 0)}: {f(r60.water - best.water, 0)} L more.  The flux is indeed higher, {f(r60.J, 1)} against {f(best.J, 1)} {FLUX}, but the volume to wash is {f(r60.V / best.V, 1)} times as large.  The plan is beaten in time and in water.</> },
    { id: "p5", q: `The batch must finish in 6 hours.  What area does the rig need with the best switch?  A designer trusts the optimistic end of the first set of synthetic readings (${f(lo.t, 2)} h with ${f(RIG.area, 2)} m²).  How long does the batch take with the area that this designer buys?`,
      a: <>{f(RIG.area, 3)} × {f(best.t, 2)}/6 = {f(six, 2)} m².  The designer buys {f(RIG.area, 3)} × {f(lo.t, 2)}/6 = {f(areaFor(lo.t, 6), 2)} m².  On the rig the same recipe needs {f(MODELS.A.comes.t, 2)} h with {f(RIG.area, 2)} m², so it takes 6 × {f(MODELS.A.comes.t, 2)}/{f(lo.t, 2)} = {f(6 * MODELS.A.comes.t / lo.t, 2)} h: {minutes(6 * MODELS.A.comes.t / lo.t - 6)} late.</> },
    { id: "p6", q: `In the test of Example 8 the switch comes a few percent late, and the flux of the wash is 10 % below the model from the first minute, and it stays there.  If k is right, what gel concentration explains it?  And if the flux had started right and then fallen by 10 %?`,
      a: <>The flux is 0.9 × {f(a.J, 2)} = {f(0.9 * a.J, 2)} {FLUX}.  From J = k ln({GEL}/C), {GEL} = {f(a.at, 1)} × e<sup style={FLAT}>{f(0.9 * a.J, 2)}/{f(kB, 2)}</sup> = {f(cg10, 0)} g/L in place of {f(FITS.B.cg, 0)}.  With that value the climb takes about 6 % longer.  A k that is 10 % lower gives the same flux in the wash and a climb that is 11 % longer.  The clock tells the two apart, if it is good to a few percent.  A flux that starts right and then falls at a constant concentration is another story: neither number changes with time.  Something is building up on the membrane, or the concentration was not constant.</> },
  ];
  return (
    <Card id="problems" title="Six problems, each with its solution" marks={<>{runMark(CASES.plant, "times, volumes and fluxes of the recipes")}{runMark(CASES.fitted, "the fitted models and the test on the bench")}{declared("the two readings of problem 1 are invented for the exercise")}{pageMark("each solution shows its working")}</>}>
      {list.map((p, i) => (
        <Box key={p.id} data-problem={p.id}>
          <Text size="sm"><b>{i + 1}.</b> {p.q}</Text>
          <details><summary style={{ cursor: "pointer" }}><Text span size="sm">Worked solution</Text></summary><Text size="sm" mt={4}>{p.a}</Text></details>
        </Box>
      ))}
    </Card>
  );
}

// ---- the chapter ------------------------------------------------------------------------------------------

const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
  ({ id, title: UFOC_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function UfOptimalControlTool(): JSX.Element {
  const [end, setEnd] = useState<EndId>("thenConc"), [at, setAt] = useState<number>(80);
  const doc: LessonDoc = {
    form: "handbook",
    title: UFOC_TITLE,
    question: UFOC_OPENING,
    openingNumber: (
      <Text component="div" size="sm" data-opening-number="">
        Open it at once, and the batch takes {f(FIRST.t, 1)} hours and {k(FIRST.water, 4)} L of water.  Open it when the polymer has reached {f(GEL_OVER_E, 0)} g/L, and the same product is ready in {f(best.t, 1)} hours with {f(best.water, 0)} L.  Open it at the very end, and it takes {f(late.t, 1)} hours and {f(late.water, 0)} L.
        The {f(GEL_OVER_E, 0)} comes from two numbers that an afternoon at the bench can measure. {runMark(CASES.plant, `three recipes on the same ${f(RIG.area, 2)} m² of membrane at ${f(RIG.tmp, 0)} bar`)}
      </Text>
    ),
    steps: UFOC_STEPS, quiz: UFOC_QUIZ, limits: UFOC_LIMITS, predictions: [],
    blocks: [
      section("batch", 1, bench(<BatchCard />)),
      section("bench", 2, bench(<BenchCard />)),
      section("fit", 3, bench(<FitCard />)),
      section("product", 4, bench(<ProductCard />)),
      section("switch", 5, bench(<SwitchCard end={end} setEnd={setEnd} at={at} setAt={setAt} />)),
      section("price", 6, bench(<PriceCard />)),
      section("front", 7, bench(<FrontCard at={at} />)),
      section("compare", 8, bench(<CompareCard />)),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="uf-optimal-control" doc={doc} />;
}

export default UfOptimalControlTool;
