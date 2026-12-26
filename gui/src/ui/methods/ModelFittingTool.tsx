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
  ModelFittingTool -- the chapter "One table, many measurements" (tool id
  `model-fitting`; BACKLOG C1081), handbook form.

  WHAT IS THE ENGINE'S, THE LITERATURE'S AND THE PAGE'S.  The brine and the
  crystal with one energy of a published set moved by hand, the fit of one
  salt and NaCl in ethanol and water are native runs stored in
  modelFittingTable.json.  The 25 salts, the second source and the
  measurements with ethanol are literature rows, each with its table.  The
  liquid of two numbers (synthetic measurements, fits, steps) and the salts
  held out one by one are the declared arithmetic of the recorder,
  bin/curate/c1081_fitting_rows.py.  The three controls select recorded rows;
  no model is evaluated in this file.  Places kept for a real fit (SLOTS) are
  drawn only once they are filled.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, List, SegmentedControl, Slider, Stack, Switch, Table, Text, Title } from "@mantine/core";

import {
  ANIONS, ANION_NAME, BASE, BOXES, CATIONS, COUNTS, FAMILIES, FOUR, FREEDOM_NAME, HAND, LIQUID, MIXED, PATHS, POINTS, P_IDEAL, SALTS, SCAN, SECOND_IN_SCATTER, SECOND_WORST, SLOPE_DOWN, SLOTS, SOLID, SOLID_STEP, TEN_UP, TURN,
  baseIndex, f, fallTo60, filled, fitAt, freedom, g, heldError, heldOut, measuredGamma, mixedAt, saltName, saltOf, scanRows, sg, square, squareSalts, stepOf, total,
  type Axis, type Count, type Square, type StepId,
} from "./modelFittingFacts.js";
import { BalanceFigure, ElectricFigure, HiddenFigure, HiddenTiles, MapFigure, OneBoxFigure, RoutesFigure, SaltsFigure, ScanFigure, SearchFigure, ThreeStepsFigure } from "./ModelFittingFigures.js";
import { FITTING_LIMITS, FITTING_OPENING, FITTING_QUIZ, FITTING_STEPS, FITTING_TITLE } from "./modelFittingLesson.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const BRINE = "props/electrolyte/euniquac01_nacl_thomsen1996", HALITE = "props/electrolyte/euniquac05_halite_gypsum_leal2025", ONE_SALT = "props/electrolyte/electrolyteFit01_nacl", ALCOHOL = "props/electrolyte/enrtl_mixed_nacl_ethanol_esteso", HEATER = "steady/thermo/euniquac03_nacl_kcl_heater";
const runMark = (note: string, where: string): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: where, commit: "stored results" }} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const refMark = (note: string): JSX.Element => <OriginMark of="reference" note={note} />;
const SYNTHETIC = "the liquid of two numbers, with synthetic measurements made for the page";
const HAMER = "Hamer and Wu (1972), one table for each salt, row of 1 mol/kg";
const C = (T: number): string => f(T - 273.15, 0);

function Card({ id, title, marks, children }: { id: string; title: string; marks?: React.ReactNode; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Title order={5}>{title}</Title>
      {marks && <Box>{marks}</Box>}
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

// ---- section 1 --------------------------------------------------------------------------------------------

function FourCard(): JSX.Element {
  const [a, b] = FOUR, r = a!;
  return (
    <Card id="four" title="Example 1. Four answers from one number"
      marks={pageMark(`${SYNTHETIC}; equal parts of the two liquids at ${LIQUID.T0} K, vapor pressures ${LIQUID.P1s} and ${LIQUID.P2s} kPa, ideal solubility ${LIQUID.xIdeal.toFixed(1)}; the solubility solves x γ₁ = ${LIQUID.xIdeal.toFixed(1)}`)}>
      <Text size="sm">The table says u₀ = {r.u0} K and u<sub>t</sub> = {r.ut}.  At {LIQUID.T0} K the slope has nothing to multiply, so A = {r.u0}/{LIQUID.T0} = {f(r.A, 0)}.  Mix equal parts: x₁ = x₂ = 0.5.</Text>
      <Text size="sm"><b>Activity coefficient.</b>  ln γ₁ = A x₂² = {f(r.A, 0)} × 0.25 = 0.25, so γ₁ = {f(r.gamma, 3)}.  By symmetry γ₂ is the same.</Text>
      <Text size="sm"><b>Heat of mixing.</b>  R (u₀ − u<sub>t</sub> T₀) x₁ x₂ = {f(LIQUID.R, 3)} × ({r.u0} − {r.ut} × {LIQUID.T0}) × 0.25 = {f(r.heat, 0)} J/mol.</Text>
      <Text size="sm"><b>Boiling pressure.</b>  Each liquid gives its share, x γ P<sup>sat</sup>: 0.5 × {f(r.gamma, 3)} × {LIQUID.P1s} + 0.5 × {f(r.gamma, 3)} × {LIQUID.P2s} = {f(r.P, 1)} kPa.  An ideal liquid would boil at {f(P_IDEAL, 0)} kPa.</Text>
      <Text size="sm"><b>Solubility.</b>  A solid that would dissolve to a mole fraction of {LIQUID.xIdeal.toFixed(1)} in an ideal liquid stops at {f(r.x, 3)} here, because its molecules want to leave.</Text>
      <OneBoxFigure />
      <Text size="sm">Change the first number to {b!.u0} K and all four move: {f(b!.gamma, 3)}, {f(b!.heat, 0)} J/mol, {f(b!.P, 1)} kPa and {f(b!.x, 3)}.</Text>
    </Card>
  );
}

function BoxesCard(): JSX.Element {
  const s = BOXES.sizes;
  return (
    <Card id="boxes" title="Example 2. Twelve blanks for table salt" marks={<>{runMark("the records of the set that this case reads", BRINE)}{refMark("the set: Thomsen, Rasmussen and Gani (1996)")}</>}>
      <Grid id="sizes" head={["species", "volume number", "surface number"]} rows={[["Na⁺", String(s.Na[0]), String(s.Na[1])], ["Cl⁻", String(s.Cl[0]), String(s.Cl[1])]]} />
      <Grid id="energies" mark="Cl⁻ with Na⁺" head={["pair", "energy at 25 °C, K", "slope, K/K"]}
        rows={BOXES.energies.map((e) => [`${e.pair[0] === "Na" ? "Na⁺" : "Cl⁻"} with ${e.pair[1] === "H2O" ? "water" : e.pair[1] === "Na" ? "Na⁺" : "Cl⁻"}`, String(e.u0), String(e.ut)])} />
      <Text size="sm">Two ions with two sizes each are 4 numbers.  Four energies with a slope each are 8.  Together {BOXES.count}, beside the sizes of water, which every salt shares.  The next section moves the two numbers of the row in bold.  Energies are divided by the gas constant, which is why they carry kelvin.</Text>
    </Card>
  );
}

// ---- section 2 --------------------------------------------------------------------------------------------

function ScanCard(): JSX.Element {
  const [axis, setAxis] = useState<Axis>("u0"), [index, setIndex] = useState<number>(baseIndex("u0")), rows = scanRows(axis), here = rows[Math.min(index, rows.length - 1)]!;
  const same = here.u0 === SCAN.base.u0 && here.ut === SCAN.base.ut;
  return (
    <Card id="scan" title="Example 3. Ten kelvin in one energy"
      marks={<>{runMark(`${SCAN.u0.length} runs with the energy moved and ${SCAN.ut.length} with its slope moved, against the measured values that the case ships`, BRINE)}{refMark("measured values: Thomsen (2009), Parker (1965) for the heat, Archer (1992) at 50 and 100 °C")}</>}>
      <Text size="sm">Move the energy between sodium and chloride, or its slope with temperature.  Each position is a run made beforehand.</Text>
      <Box><SegmentedControl size="xs" value={axis} onChange={(v) => { setAxis(v as Axis); setIndex(baseIndex(v as Axis)); }} aria-label="Number that is moved" data-control="scan-axis" data={[{ value: "u0", label: "the energy" }, { value: "ut", label: "its slope" }]} /></Box>
      <Box px="md" pb={4}><Slider min={0} max={rows.length - 1} step={1} value={Math.min(index, rows.length - 1)} onChange={setIndex} label={(i) => f(rows[i]?.[axis] ?? 0, axis === "u0" ? 0 : 2)} aria-label="Recorded run" thumbLabel="Recorded run" marks={rows.map((_, i) => ({ value: i }))} data-control="scan-run" /></Box>
      <ScanFigure axis={axis} index={Math.min(index, rows.length - 1)} />
      <Text size="sm" data-readout="scan">{same ? "The published value." : axis === "u0" ? `The energy is ${sg(here.u0 - SCAN.base.u0)} K from the published one.` : `The slope is ${sg(here.ut - SCAN.base.ut, 2)} K/K from the published one.`}  {FAMILIES.map((m) => `${m.name[0]!.toUpperCase()}${m.name.slice(1)}: ${f(here[m.key], m.digits)} ${m.unit}`).join(".  ")}.</Text>
      <Grid id="ten-kelvin" head={["", `published, ${f(SCAN.base.u0, 0)} K`, `10 K higher, ${f(TEN_UP.u0, 0)} K`]}
        rows={[...FAMILIES.map((m) => [`mean error, ${m.name}, ${m.unit}`, f(BASE[m.key], m.digits), f(TEN_UP[m.key], m.digits)]),
          [`at ${f(SCAN.points[0]!.m, 2)} mol/kg: activity coefficient`, f(SCAN.points[0]!.gamma, 3), f(SCAN.points[1]!.gamma, 3)],
          [`at ${f(SCAN.points[0]!.m, 2)} mol/kg: activity of water`, f(SCAN.points[0]!.aw, 4), f(SCAN.points[1]!.aw, 4)]]} />
    </Card>
  );
}

function SolidCard(): JSX.Element {
  const [, , b, c, d] = FOUR;
  return (
    <Card id="slope" title="Example 4. The crystal, and a slope that 25 °C cannot see"
      marks={<>{runMark("salt in excess left to equilibrium with its crystal at two temperatures, with the same energy moved in the engine's set for salts and crystals", HALITE)}{runMark("the slope of the energy lowered by one unit", BRINE)}{pageMark(SYNTHETIC)}</>}>
      <Grid id="solid" mark={f(SOLID.base, 1)} head={["energy between sodium and chloride, K", `salt dissolved at ${C(SOLID.Tcold)} °C, mol/kg`, `at ${C(SOLID.Twarm)} °C, mol/kg`]} rows={SOLID.rows.map((r) => [f(r.u0, 1), f(r.cold, 3), f(r.warm, 3)])} />
      <Text size="sm">Ten kelvin more in the energy, {f(Math.abs(SOLID_STEP.up), 1)} % less salt in solution at {C(SOLID.Tcold)} °C and {f(Math.abs(SOLID_STEP.warmUp), 1)} % less at {C(SOLID.Twarm)} °C.  A crystallizer would bring down more salt, on paper.</Text>
      <Grid id="slope" head={["", `published slope, ${SCAN.base.ut}`, `one unit lower, ${SLOPE_DOWN.ut}`]} rows={FAMILIES.map((m) => [`mean error, ${m.name}, ${m.unit}`, f(BASE[m.key], m.digits), f(SLOPE_DOWN[m.key], m.digits)])} />
      <Text size="sm">The liquid of Example 1 does the same with a pencil.  Raise its slope from {FOUR[0]!.ut} to {b!.ut}.  At {LIQUID.T0} K, A is still {f(b!.A, 0)} and the activity coefficient still {f(b!.gamma, 3)}.  The heat goes from {f(FOUR[0]!.heat, 0)} to {f(b!.heat, 0)} J/mol.  At {LIQUID.T1} K, A goes from {f(c!.A, 3)} to {f(d!.A, 3)}.  A slope is seen by a heat, or by a second temperature.</Text>
    </Card>
  );
}

// ---- section 3 --------------------------------------------------------------------------------------------

function StepCard(): JSX.Element {
  const rows = PATHS.balanced.rows, s0 = rows[0]!, s1 = stepOf(rows, 1), h = HAND, rate = PATHS.balanced.rate, exp = "2 × 10⁻⁵", w = LIQUID.R / LIQUID.scaleHeat;
  return (
    <Card id="step" title="Example 5. One step, eight measurements"
      marks={pageMark(`${SYNTHETIC}, whose energy bends as 300 + 0.5 d + 0.02 d² kelvin, d = T − 300; weights as in section 4; the heats are divided by the gas constant`)}>
      <Text size="sm">Start at p = 0 and q = 0.  The formula then gives zero for every measurement, so each error is minus the measured value.</Text>
      <Grid id="step" head={["measurement", "error", "felt from p", "felt from q", "weight", "message to p", "message to q"]}
        rows={h.map((r) => { const d = r.kind === "act" ? 4 : 1; return [r.kind === "act" ? `ln γ₁, ${r.T} K, x₁ = ${r.x}` : `heat/R, ${r.T} K, x₁ = ${r.x}`, f(r.error, d), f(r.dp, d), f(r.dq, d), r.kind === "act" ? f(r.w, 0) : f(r.w, 3), f(r.toP, 0), f(r.toQ, 0)]; })} />
      <Text size="sm">One row in words, the first.  The error is {f(h[0]!.error, 2)}.  The value would change by {f(h[0]!.dp, 2)} for one unit of p.  The message is 2 × weight × error × slope = 2 × {f(h[0]!.w, 0)} × ({f(h[0]!.error, 2)}) × {f(h[0]!.dp, 2)} = {f(h[0]!.toP, 0)}.</Text>
      <Text size="sm">Two weights appear.  For the six activities it is 1/(6 × {LIQUID.scaleLn}²) = {f(h[0]!.w, 0)}.  For the two heats, divided by the gas constant, it is ({f(LIQUID.R, 3)}/{LIQUID.scaleHeat})²/2 = {f(w * w / 2, 3)}.  Section 4 says why.</Text>
      <Text size="sm">Add the columns: {f(LIQUID.slope[0]!, 0)} for p and {sg(LIQUID.slope[1]!, 0)} for q.  Go against them with a learning rate of {exp}: p = {f(rate * Math.abs(LIQUID.slope[0]!), 3)} and q = {f(-rate * LIQUID.slope[1]!, 3)}.</Text>
      <RoutesFigure />
      <Text size="sm">After this one step the loss of the activities has gone from {f(s0.lossAct, 0)} to {f(s1.lossAct, 0)}, and that of the heats from {f(s0.lossHeat, 0)} to {f(s1.lossHeat, 0)}.  The next steps are the same arithmetic:</Text>
      <Grid id="path" head={["step", "p", "q", "loss, activities", "loss, heats"]} rows={[0, 1, TURN.step, 20, 100, 500].map((n) => { const r = stepOf(rows, n); return [String(n), f(r.p, 3), f(r.q, 3), f(r.lossAct, 1), f(r.lossHeat, 1)]; })} />
    </Card>
  );
}

// ---- section 4 --------------------------------------------------------------------------------------------

function BalanceCard(): JSX.Element {
  const [points, setPoints] = useState<Count>(6), [balanced, setBalanced] = useState<boolean>(false), r = fitAt(points, balanced), a = LIQUID.alone;
  return (
    <Card id="balance" title="Example 6. Six thousand against two"
      marks={pageMark(`${SYNTHETIC}; more points means the same six counted 10, 100 or 1000 times, as if more laboratories had repeated them; each fit is the exact minimum of the sum`)}>
      <Text size="sm">What each family asks for, from the formulas of section 3.  Cold activities: p = {f(LIQUID.asks.cold, 0)}.  Warm activities: p + 0.1 q = {f(LIQUID.asks.warm, 2)}.  Heats: p − q = {f(LIQUID.asks.heat, 1)}.  Two numbers cannot meet three demands.  The two activity demands alone give q = {f(a.act.q, 1)} and heats {f(a.act.heat, 0)} J/mol wrong.  The cold activities with the heats would give q = {f(LIQUID.asks.cold - LIQUID.asks.heat, 1)}.</Text>
      <Box><SegmentedControl size="xs" value={String(points)} onChange={(v) => setPoints(Number(v) as Count)} aria-label="Number of activity points" data-control="points" data={COUNTS.map((n) => ({ value: String(n), label: `${n} activities` }))} /></Box>
      <Switch size="sm" checked={balanced} onChange={(e) => setBalanced(e.currentTarget.checked)} label="balance: divide the sum of each family by its number of points" data-control="balanced" />
      <BalanceFigure points={points} balanced={balanced} />
      <Text size="sm" data-readout="fit">{points} activity points and 2 heats, {balanced ? "with" : "without"} the balance: p = {f(r.p, 3)}, q = {f(r.q, 3)}.  Mean error of the activities {f(r.act, 4)} in ln γ, {f(r.act / LIQUID.scaleLn, 1)} scales.  Mean error of the heats {f(r.heat, 1)} J/mol, {f(r.heat / LIQUID.scaleHeat, 1)} scales.</Text>
      <Grid id="fits" mark={String(points)} head={["activity points", "q without the balance", "activities off by, ln γ", "heats off by, J/mol", "q with the balance", "activities off by, ln γ, balanced", "heats off by, J/mol, balanced"]}
        rows={COUNTS.map((n) => { const u = fitAt(n, false), b = fitAt(n, true); return [String(n), f(u.q, 3), f(u.act, 4), f(u.heat, 1), f(b.q, 3), f(b.act, 4), f(b.heat, 1)]; })} />
      <SearchFigure />
      <Text size="sm">Without the balance the total falls at every step: {f(total(stepOf(PATHS.plain.rows, 2)), 0)} at step 2, {f(total(stepOf(PATHS.plain.rows, 10)), 0)} at step 10, {f(total(stepOf(PATHS.plain.rows, 2000)), 0)} at step 2000.  In the same steps the loss of the heats goes from {f(stepOf(PATHS.plain.rows, 2).lossHeat, 0)} to {f(stepOf(PATHS.plain.rows, 10).lossHeat, 0)} and ends at {f(stepOf(PATHS.plain.rows, 2000).lossHeat, 0)}.</Text>
    </Card>
  );
}

// ---- section 5 --------------------------------------------------------------------------------------------

const squareLine = (s: Square): string => `${f(s.right, 3)} × ${f(s.above, 3)} / ${f(s.corner, 3)} = ${f(s.predicted, 3)}`;
const squareRow = (name: string): string[] => { const s = square(name), q = squareSalts(s); return [name, `${q.right}, ${q.above}, ${q.corner}`, squareLine(s), f(s.measured, 3), sg(s.error, 1)]; };
const SQUARE_HEAD = ["salt", "from", "by hand", "measured", "error, %"] as const;

function SquaresCard(): JSX.Element {
  const s = square("KBr");
  return (
    <Card id="squares" title="Example 7. A hidden salt from its neighbors" marks={<>{refMark(HAMER)}{pageMark("product of the two neighbors over the far corner, from rounded values as printed")}</>}>
      <SaltsFigure />
      <Text size="sm">Potassium bromide has two neighbors, one in its row and one in its column: KCl, {f(s.right, 3)}, and NaBr, {f(s.above, 3)}.  The far corner is NaCl, {f(s.corner, 3)}.  Then {squareLine(s)}.  Measured: {f(s.measured, 3)}.</Text>
      <Grid id="squares" head={SQUARE_HEAD} rows={["KBr", "KI", "RbBr"].map(squareRow)} />
    </Card>
  );
}

function FailCard(): JSX.Element {
  const s = square("Cs acetate"), li = measuredGamma(0, 4), cs = measuredGamma(4, 4), liCl = measuredGamma(0, 0), csCl = measuredGamma(4, 0);
  return (
    <Card id="fail" title="Example 8. A square that fails, and why" marks={<>{refMark(HAMER)}{pageMark("the same arithmetic as in Example 7")}</>}>
      <Grid id="fail" head={SQUARE_HEAD} rows={["K acetate", "CsI", "Cs acetate"].map(squareRow)} />
      <Text size="sm">Read the last row.  From lithium to cesium the chloride falls from {f(liCl, 3)} to {f(csCl, 3)}, a factor of {f(csCl / liCl, 2)}.  One number per ion gives the acetate the same factor: {f(li, 3)} × {f(csCl / liCl, 2)} = {f(s.predicted, 3)}.  The measured acetate rises, by a factor of {f(cs / li, 2)}, to {f(cs, 3)}.</Text>
      <Text size="sm">No choice of single numbers can repair this.  With one more number per ion, multiplied in pairs, the fit to all 25 salts brings the mean error from {f(freedom("K0").seenMean, 1)} to {f(freedom("K1").seenMean, 1)} %.  Whether that is worth something for a salt that was not in the fit is the question of section 7.</Text>
    </Card>
  );
}

// ---- section 6 --------------------------------------------------------------------------------------------

function StepsCard(): JSX.Element {
  return (
    <Card id="steps" title="Three steps of freedom" marks={<>{refMark(HAMER)}{pageMark("the five acetates removed; acetate given the mean number of the four other anions")}</>}>
      <ThreeStepsFigure />
      <Grid id="ion" head={["acetate of", ...CATIONS]} rows={[["measured", ...CATIONS.map((_, i) => f(measuredGamma(i, 4), 3))], ["error with an average anion, %", ...SALTS.ion.errors.map((e) => sg(e))]]} />
    </Card>
  );
}

// ---- section 7 --------------------------------------------------------------------------------------------

function PointsCard(): JSX.Element {
  const p = POINTS, w = SECOND_WORST;
  return (
    <Card id="points" title="Example 9. Points left out, then a second source"
      marks={<>{runMark(`a fit of ${p.numbers} numbers of the Pitzer equations to ${p.nSeen} points, with ${p.nHeld} points left out`, ONE_SALT)}{refMark("first source: Hamer and Wu (1972), Table 16; second source: Archer (1992), Tables 9 and 10, row of 298 K")}{pageMark("the fitted curve against the second source, at the concentrations both print")}</>}>
      <Text size="sm">The fit sees {p.nSeen} points of the first source.  Mean error on them {f(p.seenGamma, 3)} %.  On the {p.nHeld} points left out {f(p.heldGamma, 3)} % on average and {f(p.heldMax, 2)} % at worst.  The run prints beside it: “{p.says}”.</Text>
      <Grid id="second" mark={f(w.m, 1)} head={["concentration, mol/kg", "first source", "fitted curve", "second source", "curve against the second, %"]} rows={p.second.map((r) => [f(r.m, 1), f(r.first, 3), f(r.model, 4), f(r.second, 4), sg(r.error, 2)])} />
      <Text size="sm">At {f(w.m, 0)} mol/kg the two sources are {f(Math.abs(w.second - w.first), 4)} apart.  The first states a scatter of {f(p.sigmaFirst, 4)} for its own fit of the measurements, so the gap is about {f(SECOND_IN_SCATTER, 0)} times that.  It is {f(Math.abs(w.error) / p.heldMax, 0)} times the worst error among the points left out.</Text>
      <Text size="sm">Half a per cent is small.  What matters is where it was found.  A fit that is tested on its own source learns the habits of that source, and the test cannot see them.  Both sources are evaluations, that is, curves drawn by experts through the measurements of many authors.  The author of the second set aside a kind of measurement on which the first leans heavily.</Text>
    </Card>
  );
}

const STEP_IDS: readonly StepId[] = ["one", "K0", "K1", "K2", "K3"];
function HiddenCard(): JSX.Element {
  const [step, setStep] = useState<StepId>("K1"), [pick, setPick] = useState<readonly [number, number]>([4, 4]), s = freedom(step), [i, j] = pick;
  const h = heldOut(step, i, j), name = saltName([CATIONS[i]!, ANIONS[j]!]);
  return (
    <Card id="hidden" title="Example 10. Twenty-five salts, hidden one by one"
      marks={<>{refMark(HAMER)}{pageMark(`least squares on the logarithm of 24 salts, solved for the hidden one, 25 times for each count of numbers; no stable value: the hidden value can be doubled or halved with the 24 others still matched within ${f(100 * SALTS.stable, 0)} %, root mean square`)}</>}>
      <Grid id="freedom" mark={String(s.numbers)} head={["numbers", "what they are", "seen: mean error, %", "hidden: middle salt, %", "hidden: mean, %", "hidden: worst, %", "worst salt", "salts without a stable value"]}
        rows={STEP_IDS.map((id) => { const r = freedom(id); return [String(r.numbers), FREEDOM_NAME[id], f(r.seenMean, r.seenMean < 1 ? 2 : 1), f(r.heldMedian, 1), f(r.heldMean, 1), f(r.heldMax, 0), saltOf(r.worst), String(r.loose)]; })} />
      <Text size="sm">“Seen” is one fit to all 25 salts.  “Hidden” is 25 fits, each without one salt.  Choose how many numbers the table has, then a salt to hide.</Text>
      <Box style={{ overflowX: "auto", maxWidth: "100%" }}><SegmentedControl size="xs" value={step} onChange={(v) => setStep(v as StepId)} aria-label="Numbers in the table" data-control="freedom" data={STEP_IDS.map((id) => ({ value: id, label: `${freedom(id).numbers}` }))} /></Box>
      <HiddenTiles step={step} pick={pick} onPick={(a, b) => setPick([a, b])} />
      <Text size="sm" data-readout="hidden"><b>{name} hidden, {s.numbers} {s.numbers === 1 ? "number" : "numbers"} ({FREEDOM_NAME[step]}).</b>  Measured {f(measuredGamma(i, j), 3)}.  {h.loose
        ? `The 24 other salts do not fix a value.  The best fit happens to give ${g(h.gamma)}, but it can be doubled or halved and the others are still matched within ${f(100 * SALTS.stable, 0)} %.`
        : `From the 24 others: ${f(h.gamma, 3)}, ${sg(heldError(step, i, j), 1)} %.`}</Text>
      <HiddenFigure step={step} />
      <Text size="sm">Look for the {ANION_NAME.NO3} column with {freedom("K2").numbers} numbers.  All five of its salts are left without a stable value, and the fit still matches the other salts within {f(freedom("K2").seenMean, 1)} % on average.</Text>
    </Card>
  );
}

function SealedCard(): JSX.Element {
  return (
    <Card id="sealed" title="The test in five lines, written before the fit">
      <List type="ordered" size="sm" spacing={4}>
        <List.Item>What is kept aside is chosen and written down before the first fit: which sources, which salts, which ions.</List.Item>
        <List.Item>It is opened once.</List.Item>
        <List.Item>Nothing is changed after it was opened.</List.Item>
        <List.Item>If something is changed all the same, a new part is kept aside for a new test.</List.Item>
        <List.Item>The result is given for each family of measurements, with its worst case.  One mean over everything hides the family that failed.</List.Item>
      </List>
    </Card>
  );
}

// ---- section 8 --------------------------------------------------------------------------------------------

function ElectricCard(): JSX.Element {
  const r = mixedAt(60), b = MIXED.b, s = Math.sqrt(r.m), one = s / (1 + b * s), two = 2 / b * Math.log(1 + b * s);
  return (
    <Card id="electric" title="Example 11. What the alcohol does to the electric term"
      marks={<>{refMark("activity coefficients and Debye-Hückel coefficients: Esteso et al. (1989), Tables I and II, as typed in the case")}{pageMark("the electric term of section 8 with b = 1.2")}{runMark("the eNRTL model in the mixed solvent, nothing fitted again", ALCOHOL)}{runMark("the same salt on the set of extended UNIQUAC, with ethanol declared", HEATER)}</>}>
      <Text size="sm">The liquid with 60 % of ethanol, {f(r.m, 1)} mol/kg.  √m = {f(s, 3)}.  The first piece in the brackets is {f(s, 3)}/(1 + {b} × {f(s, 3)}) = {f(one, 3)}, the second (2/{b}) ln(1 + {b} × {f(s, 3)}) = {f(two, 3)}.  With the coefficient of this mixture, {f(r.aPhi, 3)}: ln γ = −{f(r.aPhi, 3)} × {f(one + two, 3)} = {f(-r.aPhi * (one + two), 3)}, so γ = {f(r.own, 3)}.  With the coefficient of water, {f(mixedAt(0).aPhi, 3)}: γ = {f(r.water, 3)}.</Text>
      <Grid id="electric" mark="60" head={["ethanol, mass %", "coefficient of the liquid", "measured", "electric term, own coefficient", "electric term, coefficient of water"]} rows={MIXED.rows.map((q) => [String(q.w), f(q.aPhi, 3), f(q.gamma, 3), f(q.own, 3), f(q.water, 3)])} />
      <ElectricFigure />
      <Text size="sm">Between water and 60 % the measured value falls by {f(fallTo60("gamma"), 0)} %.  The term with the right coefficient falls by {f(fallTo60("own"), 0)} %, the other by {f(fallTo60("water"), 0)} %.</Text>
      <Grid id="mixed" head={["ethanol, mass %", ...MIXED.byWeight.map((q) => String(q.w))]} rows={[["mean error of the engine's model for mixed solvents, %", ...MIXED.byWeight.map((q) => f(q.error, 1))]]} />
      <Text size="sm">From 80 % up, many ions travel in pairs, and a model of separate ions cannot show that.  On a set of extended UNIQUAC the run stops with exit code {MIXED.stopped.exit}: “{MIXED.stopped.says}”.</Text>
    </Card>
  );
}

const MapCard = (): JSX.Element => <Card id="map" title="Which measurement moves which part" marks={pageMark("dots set from the equations: a dot stands where the property contains that part of the table")}><MapFigure /></Card>;

// ---- the problems ---------------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const [a, , b, c, d] = FOUR, big = LIQUID.bigStep, small = stepOf(PATHS.balanced.rows, 1), act = LIQUID.alone.act, q = SALTS.problems, k2 = freedom("K2");
  const line = (s: { right: number; above: number; corner: number; predicted: number }): string => `${f(s.right, 3)} × ${f(s.above, 3)} / ${f(s.corner, 3)} = ${f(s.predicted, 3)}`;
  const list: { id: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: `The table of Example 1 has u₀ = ${a!.u0} K and a slope of ${a!.ut}.  A colleague proposes ${b!.ut}, because the activity coefficients at ${LIQUID.T0} K fit just as well.  What changes, and what would settle the matter?`,
      a: <>At {LIQUID.T0} K, A stays {f(b!.A, 0)} and γ₁ stays {f(b!.gamma, 3)}: the colleague is right about that.  The heat goes from {f(a!.heat, 0)} to {f(b!.heat, 0)} J/mol, {f(100 * (1 - b!.heat / a!.heat), 0)} % less.  At {LIQUID.T1} K, A goes from {f(c!.A, 3)} to {f(d!.A, 3)}.  One measured heat settles it, or activity coefficients at a second temperature.</> },
    { id: "p2", q: "Repeat the step of Example 5 with a learning rate five times larger, 1 × 10⁻⁴.  Is the result better or worse than the small step?",
      a: <>p = {f(big.rate * Math.abs(LIQUID.slope[0]!), 3)} and q = {f(-big.rate * LIQUID.slope[1]!, 3)}.  The loss is {f(big.lossAct, 0)} for the activities and {f(big.lossHeat, 0)} for the heats, against {f(small.lossAct, 0)} and {f(small.lossHeat, 0)} after the small step.  The total is lower, {f(total(big), 0)} against {f(total(small), 0)}.  But the heats are twice as bad: p − q is {f(big.p - big.q, 2)}, and they ask for {f(LIQUID.asks.heat, 1)}.  The step overshot them.  Judge a step family by family.</> },
    { id: "p3", q: "Three demands: p = 1, p + 0.1 q = 1.11, p − q = 0.5.  Solve for the table that suits the activities alone.  How wrong is the heat of the mixture with equal parts?",
      a: <>From the first two, q = 0.11/0.1 = {f(act.q, 1)}.  The heat then goes with p − q = {f(act.p - act.q, 1)} in place of {f(LIQUID.asks.heat, 1)}, {f(LIQUID.asks.heat - (act.p - act.q), 1)} too little.  In joules: R × {LIQUID.T0} × {f(LIQUID.asks.heat - (act.p - act.q), 1)} × 0.25 = {f(LIQUID.R * LIQUID.T0 * (LIQUID.asks.heat - act.p + act.q) * 0.25, 0)} J/mol, more than the measured heat itself, {f(LIQUID.heat[1]!.y, 0)} J/mol.  The activities are met exactly, and the model says that the mixture gives off heat when it takes heat in.</> },
    { id: "p4", q: "Predict rubidium iodide from KBr, RbBr and KI.  Then from LiCl, RbCl and LiI.  Which value deserves more trust, and could that be known before seeing the measurement?",
      a: <>Near: {line(q.near)}.  Far: {line(q.far)}.  Measured {f(q.near.measured, 3)}, so the errors are {sg(q.near.error, 1)} and {sg(q.far.error, 1)} %.  The near square is the safer one, because potassium is next to rubidium and bromide next to iodide.  And the two answers differ by {f(100 * (q.far.predicted / q.near.predicted - 1), 0)} %.  When two routes to one number disagree, at least one is wrong by a good part of the difference.  That warning needs no measurement.</> },
    { id: "p5", q: `Four hydroxides were in no fit of section 7: ${SALTS.hydroxides.map((h) => `${h.cation} ${f(h.gamma, 3)}`).join(", ")}.  Is hydroxide like chloride or like acetate?  Predict CsOH from LiCl, CsCl and LiOH.  What would a list for hydroxide have needed?`,
      a: <>From lithium to cesium the values rise, as for acetate.  The square gives {line(q.hydroxide)}, against a measured {f(q.hydroxide.measured, 3)}: {sg(q.hydroxide.error, 0)} %.  With one product the anion has two numbers of its own, so at least two hydroxides must be measured, with cations far apart, before the others can be predicted.  A test that is honest about this names the degree: a whole ion that was never seen.</> },
    { id: "p6", q: `Someone offers a table that matches 24 salts within ${f(k2.seenMean, 1)} % with ${k2.numbers} numbers.  A 25th salt is needed.  Which three questions should be asked?`,
      a: <>One: what was kept aside, and was it chosen before the fit?  Two: what is the error on what was kept aside, by family, and what is its worst case?  Three: does the 25th salt have near neighbors in the table, in its row and in its column?  In Example 10 the answers would have been {f(k2.heldMedian, 1)} % for the middle salt, {f(k2.heldMax, 0)} % for the worst, and {k2.loose} salts without a stable value.</> },
  ];
  return (
    <Card id="problems" title="Six problems, each with its solution" marks={<>{pageMark("each solution shows its working")}{refMark(HAMER)}</>}>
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
  ({ id, title: FITTING_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
/** The results of a real fit, drawn only when they have arrived with the record they come from. */
const realFit = (): LessonBlock[] => {
  const slots = filled(SLOTS);
  return slots.length === 0 ? [] : [{ id: "real-fit", title: "The fit of the engine's own set", pieces: slots.map((s) => bench(<Text size="sm" data-slot={s.id}>{s.text}  {s.source}</Text>)) }];
};

export function ModelFittingTool(): JSX.Element {
  const k1 = freedom("K1"), k2 = freedom("K2");
  const doc: LessonDoc = {
    form: "handbook",
    title: FITTING_TITLE,
    question: FITTING_OPENING,
    openingNumber: (
      <Text component="div" size="sm" data-opening-number="">
        Three numbers from this page.  In a published set for table salt in water, one energy moved by 10 K, less than one per cent, takes the mean error of the activity coefficient from {f(BASE.gamma25, 1)} to {f(TEN_UP.gamma25, 1)} %, that of the heat of dilution from {f(BASE.heat25, 0)} to {f(TEN_UP.heat25, 0)} J/mol, and the salt that water can hold down by {f(Math.abs(SOLID_STEP.up), 1)} %.
        In a small liquid with six thousand measured activities and two measured heats, a plain fit leaves the heats {f(fitAt(6000, false).heat, 0)} J/mol wrong, and a balanced one {f(fitAt(6000, true).heat, 1)}.
        And on 25 measured salts, a table that grows from {k1.numbers} to {k2.numbers} numbers matches the salts it saw three times better and the hidden ones worse. {runMark("one energy of the set moved by hand; an evaluation, not a fit", BRINE)}{runMark("salt at equilibrium with its crystal", HALITE)}{refMark(HAMER)}{pageMark("the small liquid and the salts hidden one by one")}
      </Text>
    ),
    steps: FITTING_STEPS, quiz: FITTING_QUIZ, limits: FITTING_LIMITS, predictions: [],
    blocks: [
      section("table", 1, bench(<FourCard />), bench(<BoxesCard />)),
      section("one-table", 2, bench(<ScanCard />), bench(<SolidCard />)),
      section("way-back", 3, bench(<StepCard />)),
      section("balance", 4, bench(<BalanceCard />)),
      section("lists", 5, bench(<SquaresCard />), bench(<FailCard />)),
      section("third-step", 6, bench(<StepsCard />)),
      section("honest-test", 7, bench(<PointsCard />), bench(<HiddenCard />), bench(<SealedCard />)),
      section("hardest", 8, bench(<ElectricCard />), bench(<MapCard />)),
      ...realFit(),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="model-fitting" doc={doc} />;
}

export default ModelFittingTool;
