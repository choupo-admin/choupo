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
  IsopiesticMethodTool -- the chapter "The isopiestic method: where the
  activity data of electrolytes come from" (tool id `isopiestic-method`;
  BACKLOG C1046), handbook form.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Osmotic and activity
  coefficients, water activities, the molalities at equal water activity, the
  vapor pressures, the freezing points and the fit are native runs stored in
  isopiesticTable.json.  Measured values are quoted with their source.  Ratios
  and the voltage of the cell are page arithmetic in isopiesticFacts.ts.  The
  control chooses a stored row.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Stack, Table, Text, Title } from "@mantine/core";

import {
  AW_RESIDUAL, BELOW, DISHES, FIT, FPD_AAD, GD, LINE, M_CACL2, M_NACL, NU, PER_HUNDREDTH, PSAT, SIGNAL, START_KNOB, STOKES, STOKES_MEAN, STOKES_WORST,
  cellStep, dishMass, f, g, gdAt, lineAt, phiFromRatio, signalAt, small, stokesAt, temperatureFor, waterActivity,
} from "./isopiesticFacts.js";
import { AreaFigure, DishesFigure, GammaFigure, LineFigure, RangesFigure, SignalFigure, StokesFigure } from "./isopiesticFigures.js";
import { ISOP_LIMITS, ISOP_OPENING, ISOP_STEPS, ISOP_TITLE } from "./isopiesticLesson.js";
import { ISOP_QUIZ } from "./isopiesticQuiz.js";
import { KnobSlider } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const runMark = (note: string, where = "bin/curate/c1046_isopiestic_rows.py"): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: where, commit: "stored results" }} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const refMark = (note: string): JSX.Element => <OriginMark of="reference" note={note} />;
const pc = (v: number, d = 1): string => `${f(100 * v, d)} %`;
const staples = "Stokes (1945), as tabulated by Staples and Nuttall (1977), Table 2";

function Card({ id, title, marks, children }: { id: string; title: string; marks: React.ReactNode; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Title order={5}>{title}</Title>
      <Box>{marks}</Box>
      <Stack gap={8} mt={6}>{children}</Stack>
    </Box>
  );
}

function Grid({ id, head, rows }: { id: string; head: readonly string[]; rows: readonly (readonly string[])[] }): JSX.Element {
  return (
    <Box style={{ overflowX: "auto", maxWidth: "100%" }}>
      <Table withTableBorder withColumnBorders fz="xs" data-table={id}>
        <Table.Thead><Table.Tr>{head.map((h) => <Table.Th key={h}>{h}</Table.Th>)}</Table.Tr></Table.Thead>
        <Table.Tbody>{rows.map((r) => <Table.Tr key={r[0]} data-row={r[0]}>{r.map((c, i) => <Table.Td key={head[i]}>{c}</Table.Td>)}</Table.Tr>)}</Table.Tbody>
      </Table>
    </Box>
  );
}

// ---- sections 1 and 2 --------------------------------------------------------------------------------

function SignalCard(): JSX.Element {
  const a = signalAt(0.01), b = signalAt(0.1), c = signalAt(1);
  return (
    <Card id="signal" title="Example 1. How small the signal is"
      marks={<>{runMark("water activity of NaCl from 0.01 to 6 mol/kg (ionActivity, pitzerHMW); vapor pressure of water at 298.15 and 298.16 K (propertyPoint)")}{pageMark("(1 − water activity) times the vapor pressure of water")}</>}>
      <SignalFigure />
      <Text size="sm">Pure water at 25 °C has a vapor pressure of {f(PSAT, 0)} Pa.  Over NaCl at 1 mol/kg it is {f(c.pascal, 0)} Pa lower, {pc(c.lowering)}.  At 0.1 mol/kg the difference is {f(b.pascal)} Pa, and at 0.01 mol/kg {f(a.pascal)} Pa.  A rise of 0.01 K adds {f(PER_HUNDREDTH)} Pa.</Text>
      <Text size="sm">Suppose that the lowering at 0.1 mol/kg is wanted to one part in a thousand.  A manometer must then read {g(b.pascal / 1000, 2)} Pa.  Two dishes compared with each other must agree in temperature within {g(1e6 * temperatureFor(0.1, 0.001), 2)} millionths of
        a kelvin.  A balance needs only the same one part in a thousand of the water in the dish: one milligram in a gram.</Text>
    </Card>
  );
}

function DishesCard(): JSX.Element {
  const [raw, setM] = useState<number>(START_KNOB.def), start = Math.round(Math.min(START_KNOB.max, Math.max(START_KNOB.min, raw)) / START_KNOB.step!) * START_KNOB.step!;
  const d = DISHES.find((x) => x.start === start)!;
  return (
    <Card id="dishes" title="Example 2. Three dishes share their water"
      marks={<>{runMark(`water activity of the three salts at the start and at the end; the end is where the activities agree within ${small(AW_RESIDUAL)}`)}{pageMark("salt per dish fixed, total water fixed")}</>}>
      <Box w={320} maw="100%"><KnobSlider knob={START_KNOB} value={raw} used={start} onChange={setM} showWhy /></Box>
      <DishesFigure start={start} />
      <Text size="sm">All three dishes start at {f(start, 1)} mol/kg, and still their water activities differ.  The CaCl₂ solution holds water most firmly.  It takes water from the other two until it has {f(d.water.CaCl2, 2)} times what it had; NaCl keeps {f(d.water.NaCl, 2)} and
        KCl {f(d.water.KCl, 2)}.  The common water activity at the end is {f(d.aw, 4)}.  A balance finds the three molalities from the weights.</Text>
      <Text size="sm">NaCl and KCl both give two ions and behave almost alike.  The small difference between them is what the osmotic coefficient records, and it grows with the molality.</Text>
    </Card>
  );
}

// ---- section 3 ------------------------------------------------------------------------------------------

function LineCard(): JSX.Element {
  const r = lineAt(2), phi = (s: "KCl" | "CaCl2", q = r): number => phiFromRatio({ nu: NU.NaCl, m: q.NaCl.m, phi: q.NaCl.phi }, NU[s], q[s].m);
  return (
    <Card id="line" title="Example 3. One level of water activity across three salts"
      marks={<>{runMark("molality of each salt at the water activity of NaCl, and the osmotic coefficients there (ionActivity, pitzerHMW)")}{pageMark("isopiestic ratio 2 m(NaCl) / (ν m), times the osmotic coefficient of NaCl")}</>}>
      <LineFigure mRef={r.NaCl.m} />
      <Grid id="line" head={["water activity", "NaCl, mol/kg", "KCl, mol/kg", "CaCl₂, mol/kg", "φ of NaCl", "φ of KCl from the ratio", "φ of CaCl₂ from the ratio"]}
        rows={LINE.map((q) => [f(q.aw, 4), f(q.NaCl.m, 1), f(q.KCl.m, 4), f(q.CaCl2.m, 4), f(q.NaCl.phi, 4), f(phi("KCl", q), 4), f(phi("CaCl2", q), 4)])} />
      <Text size="sm">At {f(r.NaCl.m, 1)} mol/kg NaCl is in balance with KCl at {f(r.KCl.m, 3)} and with CaCl₂ at {f(r.CaCl2.m, 3)} mol/kg.  For CaCl₂ the ratio is 2 × {f(r.NaCl.m, 1)} / (3 × {f(r.CaCl2.m, 3)}) = {f(2 * r.NaCl.m / 3 / r.CaCl2.m, 4)}, and the osmotic coefficient {f(2 * r.NaCl.m / 3 / r.CaCl2.m, 4)} × {f(r.NaCl.phi, 4)} = {f(phi("CaCl2"), 4)}.
        The engine, asked directly, gives {f(r.CaCl2.phi, 4)}.  This is an identity: both numbers come from one model at one water activity.</Text>
    </Card>
  );
}

function StokesCard(): JSX.Element {
  const pick = [0.1255, 0.5617, 1.046, 1.963, 2.988, 3.937, 4.865, 6.008].map(stokesAt), r = stokesAt(2.988);
  return (
    <Card id="stokes" title="Example 4. Calcium chloride from real weighings"
      marks={<>{refMark(`molalities at isopiestic equilibrium: ${staples}; osmotic coefficient of NaCl: Hamer and Wu (1972), as used there`)}{runMark("molality of CaCl₂ at the water activity of each NaCl solution")}{pageMark("φ = 2 m(NaCl) φ(NaCl) / (3 m)")}</>}>
      <StokesFigure />
      <Grid id="stokes" head={["NaCl weighed, mol/kg", "CaCl₂ weighed, mol/kg", "φ of NaCl", "φ of CaCl₂", "CaCl₂ from the engine, mol/kg"]}
        rows={pick.map((q) => [f(q.mRef, 4), f(q.m, 4), f(q.phiRef, 4), f(phiFromRatio({ nu: 2, m: q.mRef, phi: q.phiRef }, 3, q.m), 4), f(q.engineM, 4)])} />
      <Text size="sm">In one vessel NaCl came to {r.mRef} mol/kg and CaCl₂ to {r.m}.  With {r.phiRef} for NaCl, CaCl₂ has {f(phiFromRatio({ nu: 2, m: r.mRef, phi: r.phiRef }, 3, r.m), 4)}.  Two weighed dishes and one trusted number have given a property of a salt that nobody measured alone.</Text>
      <Text size="sm">Over the {STOKES.length} experiments the engine places CaCl₂ within {f(Math.ceil(1000 * STOKES_WORST) / 10, 1)} % of the weighed molality, {pc(STOKES_MEAN)} on average.  Above 5 mol/kg of NaCl the osmotic coefficient of CaCl₂ passes 1.6: its ions bind so much water that the solution acts as if it held far more of them.</Text>
    </Card>
  );
}

// ---- section 4 -------------------------------------------------------------------------------------------

function DuhemCard(): JSX.Element {
  const one = gdAt(1), low = gdAt(0.1), six = gdAt(6);
  return (
    <Card id="duhem" title="Example 5. Activity coefficient of NaCl from its osmotic coefficient"
      marks={<>{runMark("osmotic and activity coefficients of NaCl at about ten thousand molalities (ionActivity, pitzerHMW)")}{runMark(`integral by trapezia in the square root of the molality; below ${small(GD.mFirst)} mol/kg the integrand keeps its value there`)}{refMark("evaluated coefficients: Hamer and Wu (1972), Table 16, as shipped with the case pitzer_gamma_hamer_wu")}</>}>
      <AreaFigure />
      <Text size="sm">Up to 1 mol/kg the integral is {f(one.integral, 3)}.  The osmotic coefficient there is {f(one.phi, 5)}, so ln γ± = {f(one.phi, 5)} − 1 − {f(-one.integral, 5)} = {f(BELOW.whole, 4)} and γ± = {f(one.gammaGD, 4)}.  The stretch below 0.1 mol/kg gives {f(low.integral, 3)}, or {pc(low.integral / one.integral, 0)} of
        the integral.  An integral started at 0.1 mol/kg would give γ± = {f(BELOW.without, 3)}.</Text>
      <GammaFigure />
      <Grid id="duhem" head={["molality, mol/kg", "φ", "γ± from the integral", "γ± of the engine", "γ± of Hamer and Wu"]}
        rows={GD.rows.map((r) => [f(r.m, 1), f(r.phi, 4), f(r.gammaGD, 4), f(r.gamma, 4), f(r.gammaMeasured, 3)])} />
      <Text size="sm">The integral and the engine's own coefficient differ by less than one part in a million, at every molality.  The model obtains the two coefficients from one Gibbs energy, and the check confirms it.  The evaluated table is a separate matter: the engine follows it within {pc(Math.max(...GD.rows.filter((r) => r.m <= 5).map((r) => Math.abs(r.gamma / r.gammaMeasured - 1))))} up
        to 5 mol/kg and lies {pc(six.gamma / six.gammaMeasured - 1)} above it at 6 mol/kg, close to saturation.</Text>
    </Card>
  );
}

// ---- sections 6 and 7 --------------------------------------------------------------------------------------

function RoutesCard(): JSX.Element {
  const a = signalAt(0.01), b = signalAt(0.1), rows = SIGNAL.filter((s) => s.m <= 2);
  return (
    <Card id="routes" title="Example 6. Three signals from the same solutions"
      marks={<>{runMark("freezing point of NaCl solutions: the case as shipped from 0.1 mol/kg, and a copy that starts at 0.01", "props/electrolyte/fpd01_nacl_freezing")}{runMark("water activity and activity coefficient of NaCl at 25 °C")}{refMark("ranges of the measurements: Hamer and Wu (1972), pp. 1066 and 1067")}{pageMark("voltage of the cell relative to 0.01 mol/kg, −(2RT/F) ln of the ratio of m γ±")}</>}>
      <RangesFigure />
      <Grid id="routes" head={["NaCl, mol/kg", "fall of the vapor pressure at 25 °C, Pa", "depression of the freezing point, K", "change of the cell voltage from 0.01 mol/kg, mV"]}
        rows={rows.map((s) => [g(s.m), s.pascal.toPrecision(3), s.depression!.toPrecision(3), f(1000 * cellStep(0.01, s.m))])} />
      <Text size="sm">From 0.1 down to 0.01 mol/kg the fall of the vapor pressure goes from {f(b.pascal)} to {f(a.pascal)} Pa, and the depression from {f(b.depression!, 3)} to {f(a.depression!, 3)} K: both lose a factor of ten.  The voltage of the cell moves by {f(-1000 * cellStep(0.01, 0.1), 0)} mV over the same step, and would
        move by a similar amount over the next one down.</Text>
      <Text size="sm">Between 0.5 and 2 mol/kg the calculated depressions lie {f(FPD_AAD, 1)} % on average from the curve that Hall, Sterner and Bodnar drew through their measurements.</Text>
    </Card>
  );
}

function FitCard(): JSX.Element {
  const n = [["β⁽⁰⁾, kg/mol", "beta0", 5], ["β⁽¹⁾, kg/mol", "beta1", 4], ["C^φ, kg²/mol²", "Cphi", 5]] as const;
  return (
    <Card id="fit" title="Example 7. A table turned into three parameters"
      marks={<>{runMark("Pitzer parameters fitted to the evaluated coefficients of NaCl, 0.1 to 6 mol/kg (electrolyteFit)", "props/electrolyte/electrolyteFit01_nacl")}{refMark("table: Hamer and Wu (1972); pair record of the catalogue: Appelo (2015)")}</>}>
      <Grid id="fit" head={["parameter", "fitted to the table of Hamer and Wu", "catalogue record"]} rows={n.map(([name, k, d]) => [name, f(FIT.fitted[k], d), f(FIT.record[k], d)])} />
      <Text size="sm">Three numbers reproduce the osmotic and activity coefficients of the {FIT.points} molalities used in the fit within {f(FIT.maxPct, 2)} %.  The {FIT.heldOut} molalities kept aside are met within {f(FIT.heldOutMaxPct, 2)} %; they belong to the same smooth table, so they test the interpolation.  The catalogue's set comes from another author and another selection of data.
        The two sets differ parameter by parameter and give nearly the same coefficients up to 5 mol/kg, as Example 5 shows.</Text>
    </Card>
  );
}

// ---- the problems --------------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const r = stokesAt(3.241), phi = phiFromRatio({ nu: 2, m: r.mRef, phi: r.phiRef }, 3, r.m), q = lineAt(1), a = dishMass(1, M_NACL, q.NaCl.m), b = dishMass(1, M_CACL2, q.CaCl2.m), wa = a - 1, wb = b - 1, one = signalAt(1), low = gdAt(0.1), two = gdAt(2);
  const mb = 1000 / M_CACL2 / Number(wb.toFixed(3)), ma = 1000 / M_NACL / Number(wa.toFixed(3)), x = signalAt(0.02), y = signalAt(0.05);
  const list: { id: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: `Two dishes hold 1.000 g of dry NaCl (${M_NACL} g/mol) and 1.000 g of dry CaCl₂ (${f(M_CACL2, 2)} g/mol).  At isopiestic equilibrium their contents weigh ${f(a, 3)} g and ${f(b, 3)} g.  The osmotic coefficient of NaCl at its final molality is ${f(q.NaCl.phi, 4)}.  Find the osmotic coefficient of CaCl₂.`,
      a: <>The water is {f(wa, 3)} g and {f(wb, 3)} g.  The molalities are 1000/({M_NACL} × {f(wa, 3)}) = {f(ma, 4)} and 1000/({f(M_CACL2, 2)} × {f(wb, 3)}) = {f(mb, 4)} mol/kg.  Then φ = 2 × {f(ma, 4)} × {f(q.NaCl.phi, 4)} / (3 × {f(mb, 4)}) = {f(phiFromRatio({ nu: 2, m: ma, phi: q.NaCl.phi }, 3, mb), 4)}.  The CaCl₂ dish holds about half as many moles of salt and still keeps {f(100 * wb / wa, 0)} % as much water: each formula gives three ions, and they hold water firmly.</> },
    { id: "p2", q: `Stokes found NaCl at ${f(r.mRef, 3)} mol/kg in balance with CaCl₂ at ${f(r.m, 3)} mol/kg.  With ${f(r.phiRef, 4)} for the osmotic coefficient of NaCl, find that of CaCl₂ and the vapor pressure over both dishes at 25 °C, where pure water has ${f(PSAT, 0)} Pa.`,
      a: <>φ = 2 × {f(r.mRef, 3)} × {f(r.phiRef, 4)} / (3 × {f(r.m, 3)}) = {f(phi, 4)}.  The water activity follows from either dish: ln a = −2 × {f(r.mRef, 3)} × 0.018015 × {f(r.phiRef, 4)} = {f(Math.log(waterActivity(2, r.mRef, r.phiRef)), 4)}, so a = {f(waterActivity(2, r.mRef, r.phiRef), 4)} and P = {f(waterActivity(2, r.mRef, r.phiRef) * PSAT, 0)} Pa.  No gauge was read in the experiment; the pressure comes from the reference.</> },
    { id: "p3", q: `For NaCl the integral of (φ − 1)/m from 0 to 0.1 mol/kg is ${f(low.integral, 4)}, and from 0 to 2 mol/kg ${f(two.integral, 4)}.  At 2 mol/kg φ = ${f(two.phi, 4)}.  Find γ± at 2 mol/kg, and the error made by a student who starts the integral at 0.1 mol/kg.`,
      a: <>ln γ± = {f(two.phi, 4)} − 1 − {f(-two.integral, 4)} = {f(two.phi - 1 + two.integral, 4)}, and γ± = {f(two.gammaGD, 4)}.  Without the first stretch ln γ± = {f(two.phi - 1 + two.integral - low.integral, 4)} and γ± = {f(two.gammaGD * Math.exp(-low.integral), 4)}, {pc(Math.exp(-low.integral) - 1, 0)} too high.  The same factor spoils every molality above 0.1.</> },
    { id: "p4", q: `A dish of NaCl at 1 mol/kg and a dish of KCl stand on the same block.  The vapor pressure over the NaCl solution is ${f(one.pascal, 0)} Pa below that of water, and 0.01 K changes the vapor pressure by ${f(PER_HUNDREDTH, 2)} Pa.  How equal must the two temperatures be for an error of 0.1 % in the lowering?  And in a cell, what change of voltage goes with a step from 0.02 to 0.05 mol/kg, where γ± is ${f(x.gamma, 4)} and ${f(y.gamma, 4)}?`,
      a: <>One thousandth of {f(one.pascal, 0)} Pa is {f(one.pascal / 1000, 3)} Pa, or 0.01 × {f(one.pascal / 1000, 3)}/{f(PER_HUNDREDTH, 2)} = {f(1000 * temperatureFor(1, 0.001), 2)} mK.  At 0.1 mol/kg the tolerance is ten times tighter.  For the cell, −(2RT/F) ln[(0.05 × {f(y.gamma, 4)})/(0.02 × {f(x.gamma, 4)})] = −{f(2 * 8.314462618 * 298.15 / 96485.33212 * 1000, 2)} × {f(Math.log(0.05 * y.gamma / 0.02 / x.gamma), 4)} = {f(1000 * cellStep(0.02, 0.05), 1)} mV, easily read to one part in a thousand.</> },
  ];
  return (
    <Card id="problems" title="Four problems, each with its solution" marks={<>{runMark("coefficients and water activities of the examples")}{refMark(staples)}{pageMark("each solution shows its working")}</>}>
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
  ({ id, title: ISOP_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function IsopiesticMethodTool(): JSX.Element {
  const o = stokesAt(1.046);
  const doc: LessonDoc = {
    form: "handbook",
    title: ISOP_TITLE,
    question: ISOP_OPENING,
    openingNumber: (
      <Text component="div" size="sm" data-opening-number="">
        In one closed vessel a dish of sodium chloride came to rest at {f(o.mRef, 3)} mol/kg and a dish of calcium chloride at {f(o.m, 4)} mol/kg.  From these two numbers the osmotic coefficient of calcium chloride follows: {f(phiFromRatio({ nu: 2, m: o.mRef, phi: o.phiRef }, 3, o.m), 3)}. {refMark(staples)}{pageMark("2 m φ of NaCl over 3 m of CaCl₂")}
      </Text>
    ),
    steps: ISOP_STEPS, quiz: ISOP_QUIZ, limits: ISOP_LIMITS, predictions: [],
    blocks: [
      section("water", 1, bench(<SignalCard />)),
      section("chamber", 2, bench(<DishesCard />)),
      section("osmotic", 3, bench(<LineCard />), bench(<StokesCard />)),
      section("salt", 4, bench(<DuhemCard />)),
      section("references", 5),
      section("routes", 6, bench(<RoutesCard />)),
      section("parameters", 7, bench(<FitCard />)),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="isopiestic-method" doc={doc} />;
}

export default IsopiesticMethodTool;
