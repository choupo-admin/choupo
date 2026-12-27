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
  ReactiveAbsorptionTool -- the EduTool "Reactive absorption: a tower where the
  gas reacts" (tool id `reactive-absorption`; BACKLOG C1065), handbook form.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Every tower, cell and stopped run
  is a native run stored in reactiveAbsorptionTable.json (copies of shipped cases
  of packedAbsorber).  The film coefficient, the concentrations at the surface
  and of hydroxide and the limit E_i are worked back from printed columns by the
  recorder; ratios, ceilings and heights are page arithmetic in
  reactiveAbsorptionFacts.ts.  Section 9 (BACKLOG C677) reads recorded copies of
  packedAbsorber08_liquid_reaction, whose rate constant is illustrative.  The
  controls choose a stored run.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Button, Group, Stack, Table, Text, Title } from "@mantine/core";

import {
  AMINE, AREA_T, BASE, BENCH, BY_HAND, C0, CLOUD, CN, FACTORED, GAS_NTU, HALFWAY, KX, KX_SHIPPED, K_INF, FILM_STRENGTHS, LAW, LEDGER, MEAN_DEVIATION, MIDDLE, NO_REACTION, RICH, SCATTER, STRENGTHS, STRONGER, T1_BAND, T7, T7_END, T7_TOP, TAGS, TOP, TOWER, WASHES, WITHOUT, WITH_NUMBER, crossingTime, depth, deviation,
  e, emptyBulk, f, factorFor, filmPart, g, gasFilmCeiling, gasLeft, heightFor, kPrime, liquidRun, paper, recovery, regime, run, short, solved, stagnantFlux, stopWords, thickness, threeFilms, unitsFor, waterCeiling, type Cell, type Tag,
} from "./reactiveAbsorptionFacts.js";
import { ColumnFigure, DepletionFigure, FilmFigure, HattaFigure, HeightFigure, LadderFigure, ParityFigure, ShareFigure, ThreeFilmsFigure, WhereFigure } from "./ReactiveAbsorptionFigures.js";
import { REACTIVE_LIMITS, REACTIVE_OPENING, REACTIVE_QUIZ, REACTIVE_STEPS, REACTIVE_TITLE } from "./reactiveAbsorptionLesson.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const CASE = "steady/absorption/packedAbsorber05_CO2_NaOH_reactive", LAB = "steady/absorption/packedAbsorber06_tontiwachwuthikul_T01", SLOW = "steady/absorption/packedAbsorber08_liquid_reaction";
const runMark = (note: string, where = CASE): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: where, commit: "stored results" }} note={note} />;
/** A card whose control picks a recorded run: the shared "does not change with the controls" would be false there. */
const chosenMark = (note: string): JSX.Element => <OriginMark of="engine" note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const refMark = (note: string): JSX.Element => <OriginMark of="reference" note={note} />;
const declared = (note: string): JSX.Element => <OriginMark of="assumption" note={note} />;
const MEASURED = "measured recoveries of Tontiwachwuthikul, Meisen and Lim (1992), as the shipped cases state them";

function Card({ id, title, marks, children }: { id: string; title: string; marks: React.ReactNode; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Title order={5}>{title}</Title>
      <Box>{marks}</Box>
      <Stack gap={8} mt={6}>{children}</Stack>
    </Box>
  );
}

/** The first column stays in view when a wide table slides under the finger. */
const STAY = { position: "sticky", left: 0, background: "light-dark(var(--mantine-color-gray-0), var(--mantine-color-dark-7))" } as const;
function Grid({ id, head, rows, mark }: { id: string; head: readonly string[]; rows: readonly (readonly string[])[]; mark?: string }): JSX.Element {
  return (
    <Box style={{ overflowX: "auto", maxWidth: "100%" }}>
      <Table withTableBorder withColumnBorders fz="xs" data-table={id}>
        <Table.Thead><Table.Tr>{head.map((h, i) => <Table.Th key={h} style={i === 0 ? STAY : undefined}>{h}</Table.Th>)}</Table.Tr></Table.Thead>
        <Table.Tbody>{rows.map((r) => <Table.Tr key={r[0]} data-row={r[0]} style={r[0] === mark ? { fontWeight: 700, background: "var(--mantine-color-default-hover)" } : undefined}>{r.map((c, i) => <Table.Td key={head[i]} style={{ ...(i === 0 ? STAY : {}), ...(c.includes("× 10") ? { whiteSpace: "nowrap" } : {}) }}>{c}</Table.Td>)}</Table.Tr>)}</Table.Tbody>
      </Table>
    </Box>
  );
}

/** A row of buttons that wraps on a narrow screen; each one is a recorded run. */
function Choice({ label, value, data, onChange }: { label: string; value: string; data: readonly { value: string; label: string }[]; onChange: (v: string) => void }): JSX.Element {
  return (
    <Box role="group" aria-label={label}>
      <Text size="xs" c="dimmed" mb={4}>{label}</Text>
      <Group gap={5}>{data.map((d) => <Button key={d.value} size="compact-xs" mih={40} miw={40} variant={d.value === value ? "filled" : "default"} aria-pressed={d.value === value} onClick={() => onChange(d.value)}>{d.label}</Button>)}</Group>
    </Box>
  );
}

// ---- section 1 --------------------------------------------------------------------------------------------

function LadderCard(): JSX.Element {
  const w = run("water-3"), t = run("water-12");
  return (
    <Card id="ladder" title="Example 1. How full can the water get?"
      marks={<>{runMark("one tower of 0.3 m with 3 m of metal rings, 10 kmol/h of gas with 1 % CO₂, 25 °C, 1 atm; the water wash runs on the property set of packedAbsorber01")}{pageMark("ceiling L/(m V); the bar of the gas film from its transfer units")}</>}>
      <LadderFigure />
      <Text size="sm">At the bottom the gas brings {f(TOWER.y, 2)} mol of CO₂ per mole.  Water in equilibrium with it holds {f(TOWER.y, 2)}/{f(w.slope!, 0)} = {e(TOWER.y / w.slope!)} mole fraction.  The run ends at {e(w.xOut!)}.  The water leaves full.</Text>
      <Text size="sm">The liquid flow is {f(1000 * w.L!, 2)} mol/s and the gas flow {f(1000 * w.V!, 3)} mol/s, so the ceiling is {f(1000 * w.L!, 2)}/({f(w.slope!, 0)} × {f(1000 * w.V!, 3)}) = {f(waterCeiling() / 100, 5)}, or {f(waterCeiling(), 2)} %.  The bed of 3 m gives {f(w.recovery!, 2)} % and one of 12 m gives {f(t.recovery!, 2)} %.</Text>
      <Text size="sm">In the caustic the thought experiment without reaction in the film gives {f(recovery("bulk-3"))} %: the bulk swallows whatever arrives, and the whole film still has to be crossed.  Section 3 draws the three films.  With the reaction in the film it gives {f(recovery("base"))} %.</Text>
    </Card>
  );
}

// ---- section 2 --------------------------------------------------------------------------------------------

function ShareCard(): JSX.Element {
  return (
    <Card id="shares" title="Example 2. The drop in the gas, by hand"
      marks={<>{runMark("top cell of four beds: mole fractions in the gas and at the surface")}{runMark("laboratory column T7, 2 mol of hydroxide per liter", "steady/absorption/packedAbsorber06_tontiwachwuthikul_T07")}{pageMark("share of the gas film (y − y_I)/y, with y the mean over the cell; the flux from the gas side")}</>}>
      <ShareFigure />
      <Text size="sm">In the top cell of the shipped tower the gas holds {f(1000 * TOP.y, 4)} × 10⁻³ of CO₂, and at the surface {f(1000 * TOP.yI, 4)} × 10⁻³ is left.  The bulk liquid holds no free CO₂, so the whole drop is {f(1000 * TOP.y, 4)} × 10⁻³.  The gas film takes ({f(1000 * TOP.y, 4)} − {f(1000 * TOP.yI, 4)})/{f(1000 * TOP.y, 4)} = {f(100 * C0.share)} % of it.</Text>
      <Text size="sm">The same drop gives the flux.  The gas film lets {f(TOP.ky, 3)} mol/(m² s) through per unit of mole fraction; that is k<sub>G</sub> times the moles in a cubic meter of gas.  So {f(TOP.ky, 3)} × ({f(1000 * TOP.y, 4)} − {f(1000 * TOP.yI, 4)}) × 10⁻³ = {e(TOP.ky * (TOP.y - TOP.yI))} mol/(m² s).  The nitrogen stands still while the CO₂ moves through it, and then a logarithm takes the place of the difference: {f(TOP.ky, 3)} × ln[(1 − {f(TOP.yI, 7)})/(1 − {f(TOP.y, 7)})] = {e(stagnantFlux(TOP.ky, TOP.y, TOP.yI))}.  The simulator prints {e(TOP.J)}.</Text>
    </Card>
  );
}

// ---- section 3 --------------------------------------------------------------------------------------------

function FilmCard(): JSX.Element {
  const d = thickness(C0), k = kPrime(C0), physical = C0.kL * C0.cI;
  return (
    <Card id="film" title="Example 3. Two clocks in the film"
      marks={<>{runMark("top cell of the shipped tower: flux, Hatta number, enhancement factor, area, holdup, rate constant")}{pageMark("film coefficient, hydroxide and surface concentration worked back from them; thickness, depth and times")}</>}>
      <FilmFigure />
      <Text size="sm">The film coefficient is {e(C0.kL, 4)} m/s and the diffusivity of CO₂ {e(BASE.D, 4)} m²/s.  The film is {e(BASE.D, 4)}/({e(C0.kL, 4)}) = {e(d)} m thick.  The rate constant times the hydroxide is {f(C0.kf, 3)} × {f(C0.cOH, 1)} = {g(k)} 1/s, so the reaction depth is √({e(BASE.D, 4)}/{g(k)}) = {e(depth(C0))} m.</Text>
      <Text size="sm">The times: ({e(d)})² / {e(BASE.D, 4)} = {f(1000 * crossingTime(C0))} ms to cross the film, and 1/{g(k)} = {f(1000 / k, 2)} ms to react.  Their ratio is {f(crossingTime(C0) * k, 0)}, the square of {f(C0.Ha, 2)}.</Text>
      <Text size="sm">The slopes: without reaction the film would let {e(C0.kL, 4)} × {f(C0.cI, 4)} = {e(physical)} mol/(m² s) through.  The flux of the run is {e(C0.J)}, which is {f(C0.E)} times as much.</Text>
    </Card>
  );
}

/** Water, the reaction in the bulk only and the reaction in the film: one liquid film on one pair of axes (BACKLOG C1096). */
function ThreeFilmsCard(): JSX.Element {
  const [id, setId] = useState("base"), q = threeFilms(id), m = FILM_STRENGTHS.find((s) => s.id === id)!.m;
  return (
    <Card id="three-films" title="Three liquids, one film"
      marks={<>{chosenMark(`bottom cell of three towers: the water wash, ${CASE} with the reaction in the bulk only, and the same with the reacting film; the control chooses the strength of the last one, and the simulator prints its concentrations inside the film`)}{pageMark("water: mole fractions times the moles in a cubic meter of liquid; bulk only: surface concentration = flux over film coefficient; both joined by the straight line of a film without reaction")}</>}>
      <Choice label="hydroxide in the liquid of the solid curve, mol/kg" value={id} onChange={setId} data={FILM_STRENGTHS.map((s) => ({ value: s.id, label: String(s.m) }))} />
      <ThreeFilmsFigure id={id} />
      <Text size="sm"><b>Water.</b>  The bulk holds as much CO₂ as the surface.  The line is level, and hardly anything moves.  This liquid has run out of capacity.</Text>
      <Text size="sm"><b>Reaction in the bulk only</b>, with 0.5 mol/kg.  The bulk is empty, so a slope appears.  The CO₂ still has the whole film of {f(1e6 * q.thickness)} µm to cross: {f(1000 * q.bulk.J, 3)} mmol/(m² s).</Text>
      <Text size="sm" data-three-films=""><b>Reaction in the film too</b>, with {m} mol/kg.  The CO₂ starts from {f(q.film.cI, 3)} mol/m³, against {f(q.bulk.cI, 3)} before.  Its slope at the surface is {f(q.E)} times that of a straight line to the bulk, and {f(1000 * q.film.J, 3)} mmol/(m² s) enter, {f(q.film.J / q.bulk.J)} times as much as with the reaction in the bulk only.  That is rate.</Text>
    </Card>
  );
}

// ---- section 4 --------------------------------------------------------------------------------------------

function HattaCard(): JSX.Element {
  const k = kPrime(C0), product = (c: Cell): number => c.E * c.kL, slow = solved(WASHES[0]!.id).cells[0]!, last = solved(WASHES[WASHES.length - 1]!.id).cells[0]!;
  return (
    <Card id="hatta" title="Example 4. Ha from four numbers"
      marks={<>{runMark(`${CLOUD.length} cells of caustic towers and of the laboratory columns`)}{runMark("the linear film of props/reactor on the numbers of the top cell", "props/reactor/reactiveFilm01_testB")}{refMark("rate constant: Pohorecki and Moniuk (1988), Equations 33 and 34")}{pageMark("Ha by hand; E times the film coefficient")}</>}>
      <HattaFigure />
      <Text size="sm">The measured law for the rate constant is log₁₀ k = {LAW.A} − {LAW.B}/T, with T in kelvin and k in m³/(kmol s).  At 298.15 K it gives {g(K_INF, 4)}.  The ions raise it by {f(100 * ((1000 * C0.kf) / K_INF - 1), 0)} %, to {g(1000 * C0.kf, 4)}, which is {f(C0.kf, 3)} m³/(mol s).  With {f(C0.cOH, 1)} mol/m³ of hydroxide the product is {g(k)} 1/s.</Text>
      <Text size="sm">So Ha = √({g(k)} × {e(BASE.D, 4)})/({e(C0.kL, 4)}) = {f(Math.sqrt(k * BASE.D) / C0.kL, 2)}.  The solved film with all its ions gives E = {f(C0.E, 2)}.  A much simpler film, with one reacting substance and the same rate constant everywhere, gives {f(BENCH.E, 2)} and a flux only {f(100 * (BENCH.J / TOP.J - 1), 1)} % larger.</Text>
      <Grid id="wash" mark="1" head={["flow of liquid, times the shipped one", "film coefficient, m/s", "E", "E times the coefficient, m/s", "effective area, m²/m³", "CO₂ caught, %"]}
        rows={WASHES.map((w) => { const r = solved(w.id), c = r.cells[0]!; return [String(w.x), e(c.kL, 4), f(c.E, 2), e(product(c)), f(r.ae, 0), f(r.recovery)]; })} />
      <Text size="sm">Read the table down.  With eight times the liquid the film coefficient is {f(last.kL / slow.kL, 2)} times as large, and E is divided by {f(slow.E / last.E, 2)}.  Their product hardly moves.  The effective area more than doubles, and that is what the tower gains from more liquid.</Text>
    </Card>
  );
}

// ---- section 5 --------------------------------------------------------------------------------------------

function DepletionCard(): JSX.Element {
  const b = T7_END, t = T7_TOP, pick = T7.cells.filter((_, i) => i % 4 === 0 || i === T7.cells.length - 1) as Required<Cell>[];
  return (
    <Card id="depletion" title="Example 5. The last cell of a laboratory column"
      marks={<>{runMark("run T7: caustic of 2 mol/L, gas with 15 % CO₂, 4.35 m of ceramic saddles", "steady/absorption/packedAbsorber06_tontiwachwuthikul_T07")}{pageMark("hydroxide, surface concentration and the limit of the supply, from printed values")}</>}>
      <DepletionFigure />
      <Grid id="depletion" head={["depth, m", "hydroxide, mol/m³", "CO₂ at the surface, mol/m³", "Ha", "Eᵢ, limit of the supply", "E"]} rows={pick.map((c) => [f(c.z, 2), g(c.cOH), g(c.cI), g(c.Ha), g(c.Ei), g(c.E)])} />
      <Text size="sm">At the top the limit is {g(t.Ei, 2)}, and nobody notices it: E = {f(t.E, 0)} and Ha = {f(t.Ha, 0)}.  In the last cell {f(b.cOH)} mol/m³ of hydroxide face {f(b.cI, 2)} mol/m³ of CO₂ at the surface.  Hydroxide diffuses {f((2 * (b.Ei - 1) * b.cI) / b.cOH, 2)} times as fast as CO₂, so the limit is 1 + {f((2 * (b.Ei - 1) * b.cI) / b.cOH, 2)} × {f(b.cOH)}/(2 × {f(b.cI, 2)}) = {f(b.Ei)}.</Text>
      <Text size="sm">Ha alone would give {f(b.Ha)}, the supply alone {f(b.Ei)}, and the solved film gives {f(b.E)}.  When Ha is large, the smaller of the two numbers tells what holds the enhancement down.  Both are estimates and no strict bounds.</Text>
    </Card>
  );
}

// ---- section 6 --------------------------------------------------------------------------------------------

function ColumnCard(): JSX.Element {
  const [id, setId] = useState("base"), r = run(id), m = STRENGTHS.find((s) => s.id === id), name = id === "rich-10-0.5" ? "0.5 mol/kg, gas with 10 % CO₂" : `${m!.m} mol/kg, gas with 1 % CO₂`;
  const carbonate = LEDGER.CO3[1]! - LEDGER.CO3[0]!, bicarbonate = LEDGER.HCO3[1]! - LEDGER.HCO3[0]!, hydroxide = LEDGER.OH[0]! - LEDGER.OH[1]!, last = RICH.cells[RICH.cells.length - 1] as Required<Cell>, first = RICH.cells[0] as Required<Cell>;
  const c = r.cells as Required<Cell>[] | undefined;
  return (
    <Card id="column" title="Example 6. The account of the shipped tower, and other liquids"
      marks={<>{chosenMark(`recorded runs of ${CASE}, and the control chooses one: eleven strengths of the caustic at 1 % CO₂, and one run with 10 % CO₂; the cells along the bed and the ions of the two liquid streams`)}{pageMark("moles of CO₂ left over moles entered, [y/(1 − y)]/[y_in/(1 − y_in)], because the nitrogen passes unchanged; the balance of CO₂ and hydroxide")}</>}>
      <Choice label="hydroxide in the entering liquid, mol/kg" value={id} onChange={setId} data={[...STRENGTHS.map((s) => ({ value: s.id, label: String(s.m) })), { value: "rich-10-0.5", label: "0.5, rich gas" }]} />
      {c ? <><ColumnFigure id={id} name={name} height={TOWER.Z} />
        <Text size="sm" data-column="">{name}: the tower catches {f(r.recovery!)} % of the CO₂, so {f(gasLeft(c[0]!.y, r.yIn!), r.recovery! > 99 ? 4 : 3)} of it leaves with the gas, as the first plot shows at the top.  E goes from {g(c[0]!.E)} at the top to {g(c[c.length - 1]!.E)} at the bottom, and Ha from {g(c[0]!.Ha)} to {g(c[c.length - 1]!.Ha)}.  {f(100 * (1 - c[c.length - 1]!.cOH / c[0]!.cOH), 0)} % of the hydroxide is used up between the first and the last cell.</Text></>
        : <Text size="sm" data-column="" data-stopped="">{name}: this run gives no result.  It {stopWords(r)}.</Text>}
      <Text size="sm">The account for 0.5 mol/kg and 1 % CO₂, in kmol/h.  The gas loses {f(LEDGER.gas, 6)}.  The liquid gains {f(carbonate, 6)} of carbonate and {f(bicarbonate, 6)} of bicarbonate, together {f(carbonate + bicarbonate, 6)}.  Two hydroxide ions go into each carbonate and one into each bicarbonate: 2 × {f(carbonate, 6)} + {f(bicarbonate, 6)} = {f(2 * carbonate + bicarbonate, 6)}.  The liquid has lost {f(hydroxide, 6)}.</Text>
      <Text size="sm">With ten times the CO₂ in the gas the tower catches {f(RICH.recovery)} %, a smaller share of a much larger amount.  The mole fraction falls less than the moles do: at the outlet it is {f(first.y / RICH.yIn, 3)} of its first value and the moles are {f(gasLeft(first.y, RICH.yIn), 3)}, because the gas itself has shrunk.  {f(100 * (1 - last.cOH / first.cOH), 0)} % of the hydroxide is gone at the bottom, and E has fallen from {f(first.E)} to {f(last.E)}.  With no reaction in the film the same gas would lose {f(recovery("rich-10-bulk"))} %.</Text>
    </Card>
  );
}

// ---- section 7 --------------------------------------------------------------------------------------------

function CostCard(): JSX.Element {
  const two = solved("m-2"), s = STRONGER, N = unitsFor(90);
  return (
    <Card id="cost" title="Example 7. Two ways to 90 %"
      marks={<>{runMark("recorded beds of 1 to 24 m and strengths of 0.5, 1 and 2 mol/kg")}{pageMark("number of transfer units from the mole fractions; heights; the three factors of a stronger liquid at the top cell")}</>}>
      <HeightFigure />
      <Text size="sm">At 90 % the gas leaves with a mole fraction of {e((0.1 * TOWER.y) / (1 - 0.9 * TOWER.y), 4)}.  That is ln[0.01/({e((0.1 * TOWER.y) / (1 - 0.9 * TOWER.y), 4)})] = {f(N, 3)} transfer units.  With 0.5 mol/kg the bed needs {f(BASE.Hog, 3)} × {f(N, 3)} = {f(heightFor(90, BASE.Hog))} m.  The recorded bed of 12 m gives {f(recovery("half-12"))} %.  Without reaction in the film it would take {f(heightFor(90, run("bulk-3").Hog!), 0)} m.</Text>
      <Grid id="cost" mark="0.5" head={["hydroxide, mol/kg", "height of a transfer unit, m", "bed for 90 %, m", "caught in 3 m, %", "caught in 6 m, %", "caught in 12 m, %"]}
        rows={([[0.5, "base", "half-6", "half-12"], [1, "m-1", "one-6", ""], [2, "m-2", "two-6", "two-12"]] as const).map(([m, a, b, c]) => [String(m), f(solved(a).Hog, 3), f(heightFor(90, solved(a).Hog)), f(recovery(a)), f(recovery(b)), c ? f(recovery(c)) : "not run"])} />
      <Text size="sm">Now the three things that four times the hydroxide does.  The square root of the concentration gives a factor of {f(s.hydroxide, 3)}.  The salt speeds up the reaction, and the square root of that gives {f(s.salt, 3)}.  CO₂ dissolves less, which costs a factor of {f(s.solubility, 3)}.  Together: {f(s.hydroxide, 3)} × {f(s.salt, 3)} × {f(s.solubility, 3)} = {f(s.liquid, 2)}.</Text>
      <Text size="sm">Only the liquid film profits.  Its {f(100 * (1 - C0.share))} % of the resistance is divided by {f(s.liquid, 2)}, and the {f(100 * C0.share)} % of the gas film stay.  What is left is {f(C0.share, 3)} + {f(1 - C0.share, 3)}/{f(s.liquid, 2)} = {f(s.height, 2)} of the old height.  The runs give {f(two.Hog, 3)}/{f(BASE.Hog, 3)} = {f(s.recorded, 2)}.  The small gap comes from the hand calculation, which looks at the top cell only.</Text>
    </Card>
  );
}

// ---- section 8 --------------------------------------------------------------------------------------------

const signed = (v: number, d = 1): string => `${v > 0 ? "+" : ""}${f(v, d)}`;
function MeasuredCard(): JSX.Element {
  const [tag, setTag] = useState<Tag>("T01"), r = run(tag), p = paper(tag), many = FACTORED.map((t) => factorFor(t));
  return (
    <Card id="measured" title="Example 8. Twelve runs, eight numbers"
      marks={<>{chosenMark(`the twelve shipped cases as they are (${LAB} is the first), and the control chooses one; nine copies with another height or rate constant`)}{refMark(MEASURED)}{pageMark("deviation; the factor on the flux, read between recorded runs")}</>}>
      <ParityFigure />
      <Grid id="measured" mark={short(tag)} head={["run", "caustic, mol/L", "measured, %", "calculated, %", "difference, points", "Ha, top to bottom", "gas film, mean share, %"]}
        rows={WITH_NUMBER.map((t) => { const q = solved(t), c = q.cells; return [short(t), String(paper(t).naoh), f(paper(t).measured), f(q.recovery, q.recovery > 99.9 ? 2 : 1), signed(deviation(t), Math.abs(deviation(t)) < 0.1 ? 2 : 1), `${f(c[0]!.Ha, 0)} to ${f(c[c.length - 1]!.Ha, 0)}`, f(100 * q.gasShareMean, 0)]; })} />
      <Text size="sm">Over the eight runs the mean size of the difference is {f(MEAN_DEVIATION)} points.  The other four:</Text>
      <Box component="ul" my={0} pl="lg" data-list="stopped">{WITHOUT.map((t) => <li key={t}><Text size="sm" span>{short(t)}, measured {f(paper(t).measured)} %: {stopWords(run(t))}.</Text></li>)}</Box>
      <Text size="sm">In all four the hydroxide is nearly used up near the bottom, which is the situation of section 5 taken one step further.</Text>
      <Choice label="run to look at" value={tag} onChange={(v) => setTag(v as Tag)} data={TAGS.map((t) => ({ value: t, label: short(t) }))} />
      {r.cells ? <><ColumnFigure id={tag} name={`Run ${short(tag)}`} height={labHeight(r.cells)} />
        <Text size="sm" data-lab="">Run {short(tag)}: caustic of {p.naoh} mol/L at {f(p.t)} °C.  Measured {f(p.measured)} %, calculated {f(r.recovery!, r.recovery! > 99.9 ? 2 : 1)} %.  The mass balance of the measurement itself closes within {f(Math.abs(p.closure))} %.</Text></>
        : <Text size="sm" data-lab="" data-stopped="">Run {short(tag)}: caustic of {p.naoh} mol/L at {f(p.t)} °C, measured {f(p.measured)} %.  The run {stopWords(r)}.</Text>}
      <Text size="sm">The two bounds.  The rate constant was fitted to 26 measured points, and the worst of them lies a factor of {f(SCATTER, 2)} away.  With the constant moved by that factor down or up, T1 gives {f(T1_BAND[0])} or {f(T1_BAND[1])} %, against {f(paper("T01").measured)} measured.  And the flux of the whole bed would have to be multiplied by {FACTORED.map((t, i) => `${f(many[i]!, 2)} in ${short(t)}${i < 2 ? ", " : i === 2 ? " and " : ""}`).join("")} to give the measured values.</Text>
      <Text size="sm">Those are sizes and not explanations.  What would tell more is a comparison along the bed, with measured hydroxide and temperature at several heights.</Text>
    </Card>
  );
}
/** The height of a laboratory bed from its cells: the first and the last center lie half a cell from the ends. */
const labHeight = (c: readonly Cell[]): number => c[0]!.z + c[c.length - 1]!.z;

// ---- section 9 --------------------------------------------------------------------------------------------

function WhereCard(): JSX.Element {
  const [kx, setKx] = useState(KX_SHIPPED), r = liquidRun(kx), c = HALFWAY, h = BY_HAND, only = [6, 600, 6000].map((k) => [k, regime(`bulk-${k}`).recovery] as const);
  const bulkOnly = (k: number): string => { const v = only.find(([q]) => q === k); return f(v ? v[1] : regime(`bulk-${k}`).recovery); };
  return (
    <Card id="where" title="Example 9. Film and bulk, one cell by hand"
      marks={<>{chosenMark(`recorded copies of ${SLOW}, and the control chooses one: ${KX.length} rate constants, the same with the reaction in the bulk only, and one tower without reaction`)}{declared("the rate constant is illustrative: chosen for the example and never measured")}{pageMark("the two fluxes of the film from its coefficient and its ends; shares")}</>}>
      <Choice label="Hatta number, set by the rate constant" value={String(kx)} onChange={(v) => setKx(Number(v))} data={KX.map((k) => ({ value: String(k), label: g(liquidRun(k).Ha, 2) }))} />
      <WhereFigure kx={kx} />
      <Text size="sm" data-where="">Ha of {g(r.Ha, 2)}: the tower catches {f(r.recovery)} % of the gas.  The film does {f(filmPart(r))} % of the reaction and the bulk {f(100 - filmPart(r))} %.  Without any reaction the tower would catch {f(NO_REACTION)} %.</Text>
      <Text size="sm">Now the cell halfway down the bed at Ha of 1, by hand.  The film coefficient is {e(c.kL)} m/s, the diffusivity {e(c.D)} m²/s and the rate constant {f(c.kPrime, 2)} 1/s.  The film is {e(c.D)}/{e(c.kL)} = {e(h.thickness)} m thick, and the reaction depth is √({e(c.D)}/{f(c.kPrime, 2)}) = {e(h.depth)} m.  So Ha = {f(h.Ha, 3)}.</Text>
      <Text size="sm">Two factors carry the reaction in the film: Ha/tanh Ha = {f(h.a, 4)} and Ha/sinh Ha = {f(h.b, 4)}.  The dissolved gas is {e(c.xI, 5)} in mole fraction at the surface and {e(c.x, 4)} in the bulk.  The coefficient times the {f(c.cL)} kmol of liquid in a cubic meter is {f(h.k, 0)} mmol/(m² s).</Text>
      <Text size="sm">Into the film go {f(h.k, 0)} × ({f(h.a, 4)} × {e(c.xI, 5)} − {f(h.b, 4)} × {e(c.x, 4)}) = {f(h.N0, 3)} mmol/(m² s).  Out of it, into the bulk, go {f(h.k, 0)} × ({f(h.b, 4)} × {e(c.xI, 5)} − {f(h.a, 4)} × {e(c.x, 4)}) = {f(h.Nd, 3)}.  The difference has reacted in the film: ({f(h.N0, 3)} − {f(h.Nd, 3)})/{f(h.N0, 3)} = {f(h.share)} %.  The simulator prints {f(h.printed)} % for this cell.  With an empty bulk it would be 1 − 1/cosh {f(h.Ha, 3)} = {f(emptyBulk(h.Ha))} %.</Text>
      <Text size="sm">Compare that with the volume.  The film covers {f(c.ae)} m² in each cubic meter of bed, so it fills {f(c.ae)} × {e(h.thickness)} = {e(c.ae * h.thickness)} of it.  The bed holds {f(c.holdup, 4)} of liquid.  The film is {f(h.volume)} % of the liquid.</Text>
      <Grid id="where" mark={g(liquidRun(kx).Ha, 2)} head={["Ha", "gas caught, %", "reacts in the film, %", "the film with an empty bulk, by hand, %", "gas caught if only the bulk reacts, %"]}
        rows={[6, 60, 600, 6000, 60000].map((k) => { const q = liquidRun(k); return [g(q.Ha, 2), f(q.recovery), f(filmPart(q)), f(emptyBulk(q.Ha)), bulkOnly(k)]; })} />
      <Text size="sm">At the top of the table the hand value is too small, because the bulk is far from empty there and it feeds the film.  From Ha of 1 on the two agree within a few points.</Text>
    </Card>
  );
}

// ---- section 10 -------------------------------------------------------------------------------------------

function EndsCard(): JSX.Element {
  const slow = run("m-0.001"), rich = run("rich-20-0.5"), need = 2 * TOWER.gas * 0.2, fed = 3.6 * TOWER.naoh * TOWER.wash, a = AMINE.cells, last = a[a.length - 1]!;
  return (
    <Card id="ends" title="Example 10. Three signs, and another reagent"
      marks={<>{runMark("the shipped tower with 0.001 mol/kg, and with 20 % CO₂ in the gas; both runs stop")}{pageMark("transfer units of the gas film; moles of hydroxide against moles of CO₂")}{declared("the amine tower was put together for this page: its amine diffusivity of 10⁻⁹ m²/s is declared")}</>}>
      <Grid id="ends" head={["what ends it", "example", "the sign"]} rows={[
        ["the gas film", `top of laboratory column T7: ${f(100 * T7_TOP.share, 0)} % of the resistance is in the gas`, "the share of the gas film is large, and E is large too"],
        ["a slow reaction", `0.001 mol/kg: ${stopWords(slow)}`, "Ha is small from the top on"],
        ["no hydroxide left", `0.5 mol/kg against 20 % CO₂: ${stopWords(rich)}`, "Ha is large at the top and collapses on the way down"],
      ]} />
      <Text size="sm">The gas film.  In the shipped tower it offers {f(TOP.ky, 3)} × {f(BASE.ae, 1)} × {f(AREA_T, 5)} × 3/{f(1000 * TOP.V, 3)} = {f(GAS_NTU, 2)} transfer units.  A liquid without any resistance would catch 1 − e<sup>−{f(GAS_NTU, 2)}</sup> of the CO₂, which is {f(gasFilmCeiling(), 4)} %.</Text>
      <Text size="sm">The balance.  A gas with 20 % CO₂ brings 2 kmol/h.  To bind all of it as carbonate takes {f(need, 0)} kmol/h of hydroxide.  The feed is {TOWER.wash} kg of water per second, with {TOWER.naoh} mol of hydroxide in each kilogram: {TOWER.wash} × {TOWER.naoh} × 3.6 = {f(fed)} kmol/h.  The hydroxide would be gone after {f((100 * fed) / need)} % of the CO₂.</Text>
      <Text size="sm">Another reagent.  Amines bind CO₂ and give it back when they are heated, which caustic soda does not.  The same tower was run once with water that holds 30 % of monoethanolamine by mass, at 40 °C and with 3 % CO₂ in the gas.</Text>
      <Grid id="amine" head={["liquid", "CO₂ caught, %", "E", "Ha", "height of a transfer unit, m"]} rows={[["30 % monoethanolamine", f(AMINE.recovery), `${f(a[0]!.E)} to ${f(last.E)}`, `${f(a[0]!.Ha)} to ${f(last.Ha)}`, f(AMINE.Hog, 2)]]} />
      <Text size="sm">Read this row with care.  It is not a shipped case.  The simulator announces two hypotheses for it: a slow side reaction stands still inside the film, and three forms of the amine share one diffusivity.  Nothing measured stands beside it.</Text>
    </Card>
  );
}

// ---- the problems ------------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const two = solved("m-2"), half = solved("wash-0.5"), h = half.cells[0]!, b = T7_END, ratio = (2 * (b.Ei - 1) * b.cI) / b.cOH, k = Number(kPrime(C0).toPrecision(3)), kL = Number(C0.kL.toPrecision(4)), haTen = Number(MIDDLE.Ha.toFixed(2)) * Math.sqrt(10), rich = 0.3 * TOWER.gas, fed = 3.6 * TOWER.naoh * TOWER.wash;
  const list: { id: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: `The film coefficient of a cell is ${e(kL, 4)} m/s, the diffusivity of CO₂ ${e(BASE.D, 4)} m²/s and the rate constant times the hydroxide ${g(k)} 1/s.  The gas holds ${f(1000 * TOP.y, 4)} × 10⁻³ of CO₂ and the surface ${f(1000 * TOP.yI, 4)} × 10⁻³.  Find Ha, the film thickness and the share of the gas film.  What would be gained by doubling the coefficient of the gas film?`,
      a: <>Ha = √({g(k)} × {e(BASE.D, 4)})/({e(kL, 4)}) = {f(Math.sqrt(k * BASE.D) / kL, 1)}.  The film is {f((1e6 * BASE.D) / kL)} µm thick.  The share of the gas is {f(100 * C0.share)} %.  Doubling its coefficient halves its own resistance, so the whole resistance falls by {f(50 * C0.share)} %.  It is the wrong turnstile.</> },
    { id: "p2", q: `The tower has to catch 90 % with caustic of 2 mol/kg, for which the height of a transfer unit is ${f(two.Hog, 3)} m.  How high must the bed be?  How does it compare with the bed for 0.5 mol/kg?`,
      a: <>90 % needs {f(unitsFor(90), 3)} transfer units, so the bed must be {f(two.Hog, 3)} × {f(unitsFor(90), 3)} = {f(heightFor(90, two.Hog))} m.  The recorded bed of 6 m catches {f(recovery("two-6"))} %, just short.  With 0.5 mol/kg the bed has to be {f(heightFor(90, BASE.Hog))} m.  Four times the hydroxide saves a little under half of the height.</> },
    { id: "p3", q: `The liquid flow of the shipped tower is cut to one half, at the same strength.  The film coefficient falls from ${e(C0.kL, 4)} to ${e(h.kL, 4)} m/s and E rises from ${f(C0.E, 2)} to ${f(h.E, 2)}.  Does a square meter of surface take up less?  The recovery falls from ${f(BASE.recovery)} to ${f(half.recovery)} %.  Why?`,
      a: <>E times the coefficient is {e(C0.E * C0.kL)} m/s before and {e(h.E * h.kL)} m/s after, a change of {f(100 * Math.abs((h.E * h.kL) / (C0.E * C0.kL) - 1), 1)} %.  With the same CO₂ at the surface, a square meter takes up practically the same.  There are fewer of them: the effective area falls from {f(BASE.ae, 0)} to {f(half.ae, 0)} m²/m³, by {f(100 * (1 - half.ae / BASE.ae), 0)} %.  The number of transfer units falls from {f(BASE.Nog, 3)} to {f(half.Nog, 3)}, by {f(100 * (1 - half.Nog / BASE.Nog), 0)} %, which is about the same.</> },
    { id: "p4", q: `At the bottom of a column Ha is ${f(b.Ha, 2)}.  The liquid holds ${f(b.cOH)} mol/m³ of hydroxide, and at the surface there are ${f(b.cI, 2)} mol/m³ of CO₂.  Hydroxide diffuses ${f(ratio, 2)} times as fast as CO₂.  Which of the two holds the enhancement down, and what would twice the hydroxide do?`,
      a: <>The supply allows 1 + {f(ratio, 2)} × {f(b.cOH)}/(2 × {f(b.cI, 2)}) = {f(1 + (ratio * b.cOH) / (2 * b.cI))}, less than Ha.  The supply holds the enhancement down, and the run gives E = {f(b.E)}.  With twice the hydroxide, and the same CO₂ at the surface, the supply would allow {f(1 + (ratio * b.cOH) / b.cI)}, while Ha would grow only by √2 to {f(b.Ha * Math.SQRT2)}.  The two numbers would then be close to each other.</> },
    { id: "p5", q: `In the tower of section 9 Ha is ${f(MIDDLE.Ha, 2)}.  Suppose the reaction were ten times as fast.  What would Ha be, and what share would react in the film if the bulk stayed empty?  Would the recovery grow ten times as well?`,
      a: <>Ha grows with the square root of the rate constant: {f(MIDDLE.Ha, 2)} × √10 = {f(haTen, 2)}.  The film would do 1 − 1/cosh {f(haTen, 2)} = {f(emptyBulk(haTen), 0)} % of the reaction.  The recorded run gives {f(filmPart(liquidRun(6000)), 0)} %.  The recovery goes from {f(MIDDLE.recovery)} to {f(liquidRun(6000).recovery)} %.  It cannot grow ten times, because only {f(100 - MIDDLE.recovery)} % of the gas was left to catch.</> },
    { id: "p6", q: `A last problem, with no formula given.  The shipped tower catches ${f(BASE.recovery, 0)} % of the CO₂ when the gas holds 1 %.  A second gas comes at the same flow, ${TOWER.gas} kmol/h, with 30 % of CO₂.  The liquid stays the same: ${TOWER.wash} kg of water per second with ${TOWER.naoh} mol/kg of hydroxide.  Somebody promises ${f(BASE.recovery, 0)} % again.  Can that be?`,
      a: <><b>What can be computed.</b>  The gas brings {f(rich)} kmol/h of CO₂, and the liquid brings {f(fed)} kmol/h of hydroxide.  As carbonate this binds {f(fed / 2, 2)} kmol/h, which is {f((50 * fed) / rich, 0)} % of the CO₂.  <b>What was assumed.</b>  All of it ends as carbonate.  If all of it ended as bicarbonate, one hydroxide would serve one CO₂ and the ceiling would be {f((100 * fed) / rich, 0)} %.  The promise fails in both cases.  <b>What is not known.</b>  How near the tower comes to the ceiling.  That needs a calculation along the bed, and with so much CO₂ also the temperature of the liquid, because the reaction gives off heat.</> },
  ];
  return (
    <Card id="problems" title="Six problems, each with its solution" marks={<>{runMark("cells, heights and recoveries of recorded towers")}{pageMark("each solution shows its working")}</>}>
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
  ({ id, title: REACTIVE_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function ReactiveAbsorptionTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: REACTIVE_TITLE,
    question: REACTIVE_OPENING,
    openingNumber: (
      <Text component="div" size="sm" data-opening-number="">
        The tower is 0.3 m wide and filled with 3 m of metal rings.  It receives 10 kmol/h of nitrogen with 1 % of CO₂, and half a kilogram of water per second, with or without hydroxide dissolved in it.  From 100 molecules of CO₂ the caustic of 0.5 mol/kg takes {f(recovery("base"), 0)}.  A bed for 90 % would be about {f(heightFor(90, BASE.Hog), 0)} m high, or {f(heightFor(90, solved("m-2").Hog))} m with four times the hydroxide. {runMark("the shipped tower, and the same with other liquids")}{pageMark("height from the transfer units")}
      </Text>
    ),
    steps: REACTIVE_STEPS, quiz: REACTIVE_QUIZ, limits: REACTIVE_LIMITS, predictions: [],
    blocks: [
      section("two-liquids", 1, bench(<LadderCard />)),
      section("resistance", 2, bench(<ShareCard />)),
      section("film", 3, bench(<FilmCard />), bench(<ThreeFilmsCard />)),
      section("hatta", 4, bench(<HattaCard />)),
      section("supply", 5, bench(<DepletionCard />)),
      section("column", 6, bench(<ColumnCard />)),
      section("cost", 7, bench(<CostCard />)),
      section("measured", 8, bench(<MeasuredCard />)),
      section("between", 9, bench(<WhereCard />)),
      section("ends", 10, bench(<EndsCard />)),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="reactive-absorption" doc={doc} />;
}

export default ReactiveAbsorptionTool;
/** For the test: the last cell of the shipped tower. */
export const SHIPPED_BOTTOM = CN;
