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
  FilmCoefficientTool -- the chapter "Film coefficients" (tool id
  `film-coefficient`; BACKLOG C1062), handbook form.

  WHAT IS THE ENGINE'S AND WHAT IS NOT.  Coefficients, resistances, pressure
  drops and duties are native runs of the exchanger, condenser and boiler units,
  stored in filmCoefficientTable.json.  The thickness and the conductivity of a
  film, exponents, ratios and powers are page arithmetic in
  filmCoefficientFacts.ts.  Section 8, a pipe in a room, is the recorder's hand
  arithmetic on gas properties of a run.  The control chooses a recorded pair of
  flows; nothing is interpolated.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Group, SegmentedControl, Stack, Table, Text, Title } from "@mantine/core";

import {
  BOILING, BUNDLE, CEILING, CONDENSING, FIRST, GAS_ASKED, GAS_FLOWS, HALVED, LAST, LAWS, NITROGEN, ROOM, SHELL, TEXTBOOK, TUBE, WALLS, WALL_K, WATERS, WATER_ASKED, WATER_FLOWS, WIRE_PEAK,
  AREA_IN, AREA_OUT, GAS_PER_KELVIN, TEN_KW, TUBE_LENGTH, analogy, at, big, celsius, coat, cooler, f, falls, g, kIn, layerIn, power, ruleRadius, shares, sig, slope, sublayer, whole, type Run,
} from "./filmCoefficientFacts.js";
import { DoubtFigure, FilmsFigure, LayersFigure, LeverFigure, PhaseFigure, PriceFigure, RoomFigure, SharesFigure, TubeFigure } from "./FilmCoefficientFigures.js";
import { DOUBT, FILM_LIMITS, FILM_OPENING, FILM_QUIZ, FILM_STEPS, FILM_TITLE, GAS_DOUBT } from "./filmCoefficientLesson.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const FINGER = { label: { minHeight: 40, display: "flex", alignItems: "center", justifyContent: "center" } } as const, FOLD = { cursor: "pointer", minHeight: 40, lineHeight: "40px" } as const;
const COOLER = "steady/heat/heatExchanger06_gas_cooler_in_tubes", EXCHANGER = "steady/heat/heatExchanger02_geometry_U";
const runMark = (note: string, c = COOLER): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: c, commit: "stored results" }} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const refMark = (note: string): JSX.Element => <OriginMark of="reference" note={note} />;
const BOTH = "the two exchangers in their original cases", micro = (m: number): string => sig(1e6 * m, 3), pct = (v: number, d = 1): string => `${v >= 0 ? "+" : "−"}${f(Math.abs(100 * v), d)} %`;
const MM = 1000 * BUNDLE.Di, STEEL: Record<string, string> = { aluminium: "aluminum", carbonSteel: "carbon steel, original case", SS304: "stainless steel" };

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
        <Table.Tbody>{rows.map((r) => <Table.Tr key={r.slice(0, 2).join()} data-row={r[0]}>{r.map((c, i) => <Table.Td key={head[i]}>{c}</Table.Td>)}</Table.Tr>)}</Table.Tbody>
      </Table>
    </Box>
  );
}
interface Flows { gas: string; water: string; setGas: (v: string) => void; setWater: (v: string) => void }
/** The two flows of the gas cooler, for the whole chapter; every pair is a recorded run. */
const FlowChoice = ({ gas, water, setGas, setWater }: Flows): JSX.Element => (
  <Group gap="lg">
    {([["nitrogen in the tubes, kmol/h", gas, setGas, GAS_FLOWS], ["water outside, kmol/h", water, setWater, WATER_FLOWS]] as const).map(([name, v, set, data]) => (
      <Box key={name}>
        <Text size="xs" c="dimmed">{name}</Text>
        <Box style={{ overflowX: "auto", maxWidth: "100%" }}><SegmentedControl size="xs" styles={FINGER} aria-label={name} value={v} data={[...data]} onChange={set} /></Box>
      </Box>
    ))}
  </Group>
);

// ---- sections 1 to 3 -----------------------------------------------------------------------------------------

function SharesCard(c: Flows): JSX.Element {
  const w = WATERS, n = NITROGEN, r = cooler(c.gas, c.water), s = shares(r), flooded = cooler(GAS_ASKED, "6000"), fast = cooler("200"), e4 = (v: number): string => sig(1e4 * v, 3);
  const R = whole(n), sum = R[0] + R[1] + R[2], d = falls(n), k5 = (v: number): string => f(1e5 * v, 2);
  return (
    <Card id="shares" title="Example 1. Three resistances in a row" marks={<>{runMark("sixteen pairs of flows of the gas cooler")}{runMark("water in the tubes and around them, original case", EXCHANGER)}{pageMark("resistances over the outer surface of the tubes; heat times resistance; shares of the sum")}</>}>
      <Text size="sm">The original case of the gas cooler has nitrogen at {GAS_ASKED} and water at {WATER_ASKED} kmol/h.  The controls change these two flows.</Text>
      <FlowChoice {...c} />
      <TubeFigure gas={c.gas} water={c.water} />
      <Text size="sm">At the chosen flows {f(r.Q, 1)} kW cross the tubes, U is {f(r.U, 0)} W/(m² K), and the gas film holds {f(100 * s[0], 1)} % of the resistance.</Text>
      <Text size="sm">Now the original case by hand.  All the tubes together are {BUNDLE.tubes} × {BUNDLE.gasLength} = {f(TUBE_LENGTH, 0)} m long, with {f(AREA_IN, 2)} m² inside and {f(AREA_OUT, 2)} m² outside.  The gas film has 1/({f(n.hi, 1)} × {f(AREA_IN, 2)}) = {k5(R[0])}·10⁻⁵ K/W, the wall ln(19/16)/(2π × {f(WALL_K.carbonSteel!, 0)} × {f(TUBE_LENGTH, 0)}) = {k5(R[1])}·10⁻⁵, and the water film 1/({f(n.ho, 0)} × {f(AREA_OUT, 2)}) = {k5(R[2])}·10⁻⁵.  The sum is {k5(sum)}·10⁻⁵ K/W.</Text>
      <Text size="sm">With {f(n.Q, 1)} kW the falls are {f(d[0], 1)} K in the gas, {f(d[1], 1)} K in the wall and {f(d[2], 1)} K in the water.  And U is 1/({f(AREA_OUT, 2)} × {k5(sum)}·10⁻⁵) = {f(1 / (AREA_OUT * sum), 0)} W/(m² K), the value of the run.</Text>
      <SharesFigure gas={c.gas} water={c.water} />
      <Grid id="shares" head={["original case", "h inside, W/(m² K)", "h outside, W/(m² K)", "for 1 m² outside: inside film, 10⁻⁴ m² K/W", "wall, 10⁻⁴", "outside film, 10⁻⁴", "sum, 10⁻⁴", "U, W/(m² K)"]}
        rows={([["water with water", w], ["nitrogen with water", n]] as const).map(([name, q]) => [name, big(q.hi), big(q.ho), e4(q.Ri), e4(q.Rw), e4(q.Ro), e4(q.Ri + q.Rw + q.Ro), big(q.U)])} />
      <Text size="sm">Now the two changes of the opening question.  Four times the water lifts the outside coefficient from {big(n.ho)} to {big(flooded.ho)} and the overall one from {f(n.U, 1)} to {f(flooded.U, 1)}, a gain of {f(100 * (flooded.U / n.U - 1), 1)} %.  Twice the nitrogen gives {f(fast.U, 1)}, a gain of {f(100 * (fast.U / n.U - 1), 0)} %.</Text>
    </Card>
  );
}

function LayersCard(): JSX.Element {
  const w = WATERS, n = NITROGEN;
  return (
    <Card id="layers" title="Example 2. How thick is the layer?" marks={<>{runMark(BOTH)}{pageMark("diameter over Nusselt number; viscous sublayer 5 ν/u* from the friction factor of the run")}</>}>
      <LayersFigure />
      <Text size="sm">The water in the tubes has a Nusselt number of {f(w.Nu, 1)}.  So {f(w.Nu, 0)} equivalent still layers would fit across the bore of {f(MM, 0)} mm, and one of them is {f(MM, 0)}/{f(w.Nu, 1)} = {f(MM / w.Nu, 4)} mm thick, {f(1000 * MM / w.Nu, 0)} micrometers.  That is less than a hair.  For the nitrogen it is {f(MM, 0)}/{f(n.Nu, 2)} = {f(MM / n.Nu, 3)} mm, {f(1000 * MM / n.Nu, 0)} micrometers.</Text>
      <Text size="sm">Check the first with the conductivity of the water, {f(kIn(w), 3)} W/(m K): {f(kIn(w), 3)}/{g(layerIn(w), 3)} = {big(Number(kIn(w).toFixed(3)) / Number(layerIn(w).toPrecision(3)))} W/(m² K), the coefficient of Example 1.</Text>
      <Text size="sm">There is another thin layer at the same wall, the {f(1e6 * sublayer(w), 0)} and {f(1e6 * sublayer(n), 0)} micrometers in which viscosity rules, estimated from the friction of the two flows.  The layer for heat is thicker in both.  In the water it is {f(layerIn(w) / sublayer(w), 1)} times as thick, and in the gas {f(layerIn(n) / sublayer(n), 1)} times.  Heat and momentum do not have the same layer.</Text>
    </Card>
  );
}

function PoorCard(): JSX.Element {
  const w = WATERS, n = NITROGEN, ratioK = kIn(w) / kIn(n), ratioD = layerIn(n) / layerIn(w), fromRe = (w.Re / n.Re) ** 0.8;
  return (
    <Card id="poor" title="Example 3. A factor of 66 taken apart" marks={<>{runMark(BOTH)}{pageMark("k = h D/Nu and D/Nu, and their ratios; the part of the flow as the power 0.8 of the Reynolds number")}</>}>
      <FilmsFigure />
      <Grid id="poor" head={["in the tubes", "Reynolds number", "Prandtl number", "k, W/(m K)", "still layer, µm", "h, W/(m² K)"]}
        rows={([["water", w], ["nitrogen", n]] as const).map(([name, r]) => [name, big(r.Re), sig(r.Pr, 3), sig(kIn(r), 3), micro(layerIn(r)), big(r.hi)])} />
      <Text size="sm">The coefficient of the water is {big(w.hi)}/{f(n.hi, 0)} = {f(w.hi / n.hi, 0)} times that of the gas.  The conductivity makes {f(kIn(w), 3)}/{f(kIn(n), 5)} = {f(ratioK, 1)} of it and the thickness {f(1e6 * layerIn(n), 1)}/{f(1e6 * layerIn(w), 1)} = {f(ratioD, 2)}.  The product is {f(ratioK * ratioD, 0)}.</Text>
      <Text size="sm">Why is the gas layer {f(ratioD, 1)} times thicker?  The water has the higher Reynolds number, and that explains a factor of about ({big(w.Re)}/{big(n.Re)})⁰·⁸ = {f(fromRe, 1)}.  The other factor, about {f(ratioD / fromRe, 1)}, is left for the Prandtl number, {f(w.Pr, 1)} against {f(n.Pr, 2)}.</Text>
    </Card>
  );
}

// ---- sections 4 and 5 ------------------------------------------------------------------------------------------

function PriceCard(c: Flows): JSX.Element {
  const n = NITROGEN, n2 = cooler("200"), w = WATERS, turns = (r: Run, L: number): number => 1 / (1 + (r.fF * L) / BUNDLE.Di);
  const rows = ([["nitrogen, original case", n], ["nitrogen, twice the flow", n2], ["water, original case", w], ["water, twice the flow", TUBE["2"]!]] as const);
  const a = analogy(w), b = analogy(n);
  return (
    <Card id="price" title="Example 4. What twice the flow buys and costs" marks={<>{runMark("tube-side coefficient, pressure drop and heat")}{runMark("the water exchanger at four tube flows", EXCHANGER)}{pageMark("pressure drop × volume flow; slopes; f/8 and Nu/(Re Pr^(1/3))")}</>}>
      <FlowChoice {...c} />
      <PriceFigure gas={c.gas} />
      <Grid id="price" head={["in the tubes", "h inside, W/(m² K)", "pressure drop, kPa", "power against friction, kW", "heat transferred, kW"]} rows={rows.map(([name, r]) => [name, big(r.hi), sig(r.dP, 3), sig(power(r), 3), g(r.Q, 3)])} />
      <Text size="sm">Twice the nitrogen multiplies the film coefficient by {f(n2.hi / n.hi, 2)}, the pressure drop by {f(n2.dP / n.dP, 2)} and the power by {f(n2.dP / n.dP, 2)} × 2 = {f(power(n2) / power(n), 2)}.</Text>
      <Text size="sm">Look at the last two columns.  The water exchanger spends {f(power(w), 1)} kW to move {f(w.Q, 0)} kW of heat.  The gas cooler spends {f(power(n), 0)} kW to move {f(n.Q, 0)}.  At twice the flow it spends {f(power(n2), 0)} kW for {f(n2.Q, 0)}.  Gas is light and needs a large volume, and the volume has to be pushed.  This is why gas is led through wide passages at low pressure drop, although its film is the poor one.</Text>
      <Text size="sm">The gas comes in at 101 kPa and at twice the flow it would lose {f(n2.dP, 0)} of them.  This run shows the tendency; nobody would build it.  The turns at the ends of the passes take {f(100 * turns(n, BUNDLE.gasLength), 0)} % of the pressure drop in the short gas cooler and {f(100 * turns(w, BUNDLE.waterLength), 0)} % in the longer water exchanger.</Text>
      <Text size="sm">How close are friction and heat?  The share of the momentum that the wall takes, f/8, is {f(1000 * a.friction, 2)}·10⁻³ for the water and {f(1000 * b.friction, 2)}·10⁻³ for the gas.  The same share for heat, Nu/(Re Pr¹ᐟ³), is {f(1000 * a.heat, 2)}·10⁻³ and {f(1000 * b.heat, 2)}·10⁻³.  They agree within a third, although heat and momentum have nothing in common but the eddies.  This likeness has a name, the Chilton-Colburn analogy.</Text>
    </Card>
  );
}

function LeverCard(c: Flows): JSX.Element {
  const w = WALLS.water, n = WALLS.gas, steps = ["aluminium", "carbonSteel", "SS304"] as const;
  return (
    <Card id="lever" title="Example 5. Which change is felt?" marks={<>{runMark("one flow changed, or the material of the tubes")}{runMark("one flow changed, or the material of the tubes", EXCHANGER)}{pageMark("ratios to the original case")}</>}>
      <FlowChoice {...c} />
      <LeverFigure gas={c.gas} water={c.water} />
      <Text size="sm">Twice the flow in the tubes brings {pct(TUBE["2"]!.U / WATERS.U - 1, 0)} in the water exchanger, and twice the flow around them {pct(SHELL["2"]!.U / WATERS.U - 1, 0)}.  In the gas cooler the same two changes bring {pct(cooler("200").U / NITROGEN.U - 1, 0)} and {pct(cooler(GAS_ASKED, "3000").U / NITROGEN.U - 1, 1)}.</Text>
      <Grid id="walls" head={["tubes of", "conductivity, W/(m K)", "water exchanger: share of the wall", "U, W/(m² K)", "gas cooler: share of the wall", "U, W/(m² K) "]}
        rows={steps.map((k) => [STEEL[k]!, g(WALL_K[k]!, 3), `${f(100 * shares(w[k]!)[1], 1)} %`, big(w[k]!.U), `${f(100 * shares(n[k]!)[1], 1)} %`, sig(n[k]!.U, 4)])} />
      <Text size="sm">Stainless tubes in place of carbon steel cost the water exchanger {f(100 * (1 - w.SS304!.U / w.carbonSteel!.U), 0)} % of its overall coefficient.  In the gas cooler they cost {f(100 * (1 - n.SS304!.U / n.carbonSteel!.U), 1)} %.  The films are the same in all three rows, only the wall changes.</Text>
    </Card>
  );
}

// ---- sections 6 and 7 --------------------------------------------------------------------------------------------

function PhaseCard(): JSX.Element {
  const c0 = FIRST(CONDENSING), c1 = LAST(CONDENSING), b0 = FIRST(BOILING), b1 = LAST(BOILING), fall = (c0.dT / c1.dT) ** 0.25;
  return (
    <Card id="phase" title="Example 6. Two films that the heat makes" marks={<>{runMark("steam at 1 bar on horizontal tubes, cooling water at six temperatures", "steady/heat/condenser01_film_nusselt")}{runMark("water at 1 bar on copper tubes, heating medium at seven temperatures", "steady/heat/reboiler_water_copper")}{pageMark("flux over superheat; k/h; the cubic law carried on to the critical flux")}</>}>
      <PhaseFigure />
      <Grid id="condensing" head={["cooling water, K", "steam minus wall, K", "h, W/(m² K)", "liquid film k/h, µm", "heat, kW"]} rows={CONDENSING.map((r) => [String(r.T), sig(r.dT, 3), big(r.h), sig(1e6 * r.k / r.h, 2), g(r.Q, 3)])} />
      <Text size="sm">From {sig(c1.dT, 2)} to {sig(c0.dT, 3)} K the difference grows {f(c0.dT / c1.dT, 0)} times.  The rule asks for a fall by {f(c0.dT / c1.dT, 0)}¹ᐟ⁴ = {f(fall, 2)}, and the coefficient falls by {big(c1.h)}/{big(c0.h)} = {f(c1.h / c0.h, 2)}.  The small rest comes from the liquid, which is colder and thicker next to a cold wall.</Text>
      <Grid id="boiling" head={["heating medium, K", "wall superheat, K", "flux, kW/m²", "h, W/(m² K)", "share of the critical flux"]} rows={BOILING.map((r) => [String(r.T), sig(r.dT, 3), sig(r.q / 1000, 3), big(r.h), `${f(100 * r.q / r.qMax, 0)} %`])} />
      <Text size="sm">Check the cube with the first and the last row.  The superheat grows {sig(b1.dT, 3)}/{sig(b0.dT, 3)} = {f(b1.dT / b0.dT, 2)} times, the cube of that is {f((b1.dT / b0.dT) ** 3, 1)}, and {f(b1.q / 1000, 0)}/{f(b0.q / 1000, 1)} = {f(b1.q / b0.q, 1)}.  The law would reach the critical heat flux of {f(b1.qMax / 1000, 0)} kW/m² near {f(CEILING.dT, 0)} K.  These numbers are good to a factor of two at best.</Text>
    </Card>
  );
}

function DoubtCard(): JSX.Element {
  const a = LAWS.Gnielinski, b = LAWS.DittusBoelter, share = shares(a)[0];
  return (
    <Card id="doubt" title="Example 7. Two accepted laws, one exchanger" marks={<>{runMark("the same exchanger rated with Gnielinski", "steady/heat/hxWorkflow2_rate_designed")}{runMark("and with Dittus and Boelter", "steady/heat/hxWorkflow2b_rate_designed_dittus_boelter")}{runMark("the bench that holds both laws to a textbook example", "props/heat/htbench01_correlations")}{pageMark("differences; the gas cooler with its film lowered by the same factor")}</>}>
      <DoubtFigure />
      <Grid id="doubt" head={["law in the tubes", "h inside, W/(m² K)", "U, W/(m² K)", "heat, kW"]} rows={[["Gnielinski", big(a.hi), big(a.U), g(a.Q, 4)], ["Dittus and Boelter", big(b.hi), big(b.U), g(b.Q, 4)]]} />
      <Text size="sm">The film coefficients lie {f(100 * (1 - DOUBT), 0)} % apart.  This film holds {f(100 * share, 0)} % of the resistance, so the rule of section 5 expects {f(100 * (1 - DOUBT), 0)} × {f(share, 2)} = {f(100 * (1 - DOUBT) * share, 1)} % in the overall coefficient.  The runs give {f(100 * (1 - b.U / a.U), 1)} %, a little more because the change is not small.  In the heat only {f(100 * (1 - b.Q / a.Q), 1)} % is left.</Text>
      <Text size="sm">In the gas cooler the gas film holds {f(100 * shares(NITROGEN)[0], 0)} %.  With its coefficient {f(100 * (1 - DOUBT), 0)} % lower the overall one falls from {f(NITROGEN.U, 0)} to {f(GAS_DOUBT, 0)} W/(m² K), by {f(100 * (1 - GAS_DOUBT / NITROGEN.U), 0)} %.</Text>
      <Text size="sm">Which law is right?  On an example of a textbook with a Nusselt number of {TEXTBOOK.Gnielinski.book} by one law and {TEXTBOOK.DittusBoelter.book} by the other, the simulator returns {f(TEXTBOOK.Gnielinski.Nu, 0)} and {f(TEXTBOOK.DittusBoelter.Nu, 0)}.  Such a check finds a wrong formula in the program.  It does not tell which law describes a real tube better.</Text>
    </Card>
  );
}

// ---- section 8: by hand --------------------------------------------------------------------------------------------

function RoomCard(): JSX.Element {
  const q = ROOM.bare, i = ROOM.input, m = ROOM.perMeter, D = i.pipeD, wire = coat("wire", 0), c25 = coat("pipe", 25), p = WIRE_PEAK, deg = (K: number): string => f(celsius(K), 0), sumR = m.steam + m.steel + m.outside;
  const by = (name: string, e: number, hr: number, loss: number): string[] => [name, f(e, 1), f(q.h, 1), f(hr, 1), f(loss, 0), `${f((100 * hr) / (q.h + hr), 0)} %`];
  return (
    <Card id="room" title="Example 8. A steam pipe, and a wire" marks={<><OriginMark of="engine" run={{ mode: "recorded", case: "props/transport/headNumbers01_water_nitrogen_20C", commit: "stored results" }} note="viscosity, conductivity, heat capacity and volume of nitrogen at 1 atm, six temperatures" />{refMark("free convection around a horizontal cylinder: Churchill and Chu (1975)")}<OriginMark of="assumption" note="emissivities, conductivities of insulation and rubber, sizes and temperatures are declared" />{pageMark("everything else in this section, by hand calculation")}</>}>
      <RoomFigure />
      <Text size="sm">The pipe is {f(1000 * D, 0)} mm wide outside, and its surface is at {deg(i.Tsurface)} °C in a room at {deg(i.Troom)} °C.  At the mean temperature of {f(q.Tfilm, 0)} K the gas has ν = {f(1e5 * q.nu, 3)}·10⁻⁵ m²/s, α = {f(1e5 * q.alpha, 3)}·10⁻⁵ m²/s and k = {f(q.k, 5)} W/(m K).</Text>
      <Text size="sm">The Rayleigh number is 9.81 × {f(i.Tsurface - i.Troom, 0)} × {f(D, 3)}³/({f(q.Tfilm, 0)} × {f(1e5 * q.nu, 3)}·10⁻⁵ × {f(1e5 * q.alpha, 3)}·10⁻⁵) = {f(q.Ra / 1e6, 2)}·10⁶.  The formula turns it into Nu = {f(q.Nu, 1)}, so the still layer is {f(1000 * D, 0)}/{f(q.Nu, 1)} = {f((1000 * D) / q.Nu, 1)} mm thick and the coefficient is {f(q.Nu, 1)} × {f(q.k, 5)}/{f(D, 3)} = {f(q.h, 1)} W/(m² K).</Text>
      <Grid id="room" head={["surface", "emissivity", "free convection, W/(m² K)", "radiation, W/(m² K)", "loss, W per meter", "radiated"]} rows={[by("painted or rusty", i.emissivityDark, q.hr, q.loss), by("polished metal", i.emissivityPolished, q.hrPolished, q.lossPolished)]} />
      <Text size="sm">Loss of the painted pipe: ({f(q.h, 2)} + {f(q.hr, 2)}) × π × {f(D, 3)} × {f(i.Tsurface - i.Troom, 0)} = {f(q.loss, 0)} W for every meter.  Where is the resistance?  For one meter the condensing steam has {g(m.steam, 2)} K m/W, even with the weakest film of Example 6.  The steel has {g(m.steel, 2)}, and the outside {g(m.outside, 3)}.  The outside is {f((100 * m.outside) / sumR, 1)} % of the sum.</Text>
      <Text size="sm">With {f(c25.mm, 0)} mm of insulation (k = {i.kInsulation} W/(m K)) the loss falls to {f(c25.loss, 0)} W per meter.  The surface is then at {deg(c25.Ts)} °C and can be touched.  Another {f(c25.mm, 0)} mm bring it to {f(coat("pipe", 50).loss, 0)} W.</Text>
      <Text size="sm">The wire of {f(1000 * i.wireD, 0)} mm behaves differently.  Its small size makes free convection strong, {f(wire.hc, 0)} W/(m² K); a textbook quotes 29 for such a wire.  Still, bare at {deg(i.Tsurface)} °C it loses only {f(wire.loss, 1)} W per meter, because its surface is so small.  Under rubber (k = {i.kRubber} W/(m K)) the loss climbs to {f(p.loss, 1)} W at a coat of {f(p.mm, 0)} mm, {f(p.loss / wire.loss, 1)} times as much.  The curve is flat there: {f(coat("wire", 4).mm, 0)} mm already give {f(coat("wire", 4).loss, 0)} W.</Text>
      <Text size="sm">The rule k/h with the coefficient at the best coat gives a radius of {i.kRubber}/{f(p.hc + p.hr, 1)} = {f(ruleRadius(p), 4)} m, {f(1000 * ruleRadius(p), 0)} mm.  The curve has its top at {f(p.mm + 500 * i.wireD, 0)} mm.  The rule keeps the coefficient constant, but here it falls as the coat grows, so the top comes earlier.  The rule tells the size and not the exact place.</Text>
    </Card>
  );
}

// ---- section 9 and the problems -------------------------------------------------------------------------------------

function SummaryCard(): JSX.Element {
  const q = ROOM.bare, c = CONDENSING, b = BOILING, range = (x: number, y: number): string => `${big(Math.min(x, y), 2)} to ${big(Math.max(x, y), 2)}`;
  return (
    <Card id="summary" title="Example 9. The films of this chapter in one table" marks={<>{runMark("the range of the recorded runs")}{pageMark("the first row by hand calculation")}</>}>
      <Grid id="summary" head={["film", "h here, W/(m² K)", "what makes it thinner", "what that costs"]} rows={[
        ["still air around a pipe", f(q.h, 0), "almost nothing; a draft helps", "little, and radiation adds as much"],
        ["gas in tubes", range(cooler("25").hi, cooler("200").hi), "a faster flow", "power, close to the cube of the flow"],
        ["water in tubes or around them", range(cooler(GAS_ASKED, "750").ho, TUBE["2"]!.hi), "a faster flow", "power, but water is dense and needs little"],
        ["steam condensing", range(FIRST(c).h, LAST(c).h), "a smaller temperature difference", "less heat, or more area"],
        ["water boiling", range(FIRST(b).h, LAST(b).h), "a larger temperature difference", "the margin to the critical heat flux"],
      ]} />
      <Text size="sm">From the first row to the strongest film of the runs there is a factor of {big(Math.max(LAST(b).h, LAST(c).h) / q.h, 1)}.</Text>
    </Card>
  );
}

function Problems(): JSX.Element {
  const h = HALVED, base = h["as shipped"]!, four = h["four passes"]!, w = WATERS, w2 = TUBE["2"]!, c0 = at(300).cond, c1 = at(340).cond, i = ROOM.input, rBare = 1 / ((coat("wire", 0).hc + coat("wire", 0).hr) * Math.PI * i.wireD), c4 = coat("wire", 4), D4 = i.wireD + 0.008, rCoat = Math.log(D4 / i.wireD) / (2 * Math.PI * i.kRubber), rOut = 1 / ((c4.hc + c4.hr) * Math.PI * D4);
  const gain = (k: string): string => pct(h[k]!.U / base.U - 1), list: { id: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: `The gas cooler runs at half its nitrogen flow, ${GAS_FLOWS[1]} kmol/h, with U = ${f(base.U, 1)} W/(m² K).  Four changes are proposed: four times the water; aluminum tubes; stainless tubes; or the same 160 tubes connected as four passes of 40 in place of two of 80.  Rank them by the overall coefficient.  Then look at the heat.`,
      a: <>The gas film holds {f(100 * shares(base)[0], 0)} % of the resistance, so only the last change can matter.  The runs give {gain("water x 4")} for the water, {gain("aluminium")} for aluminum, {gain("SS304")} for stainless steel and {gain("four passes")} for four passes.  Half the tubes per pass means twice the velocity, and twice the way.  By hand the pressure drop grows about 2² × 2 = 8 times; the run goes from {f(base.dP, 1)} to {f(four.dP, 1)} kPa.  Now the heat: it rises only from {f(base.Q, 1)} to {f(four.Q, 1)} kW.  The gas already leaves at {f(base.Tout, 0)} K, close to the water at 300 K, and has little left to give.  A better film gains little once the temperature difference is used up.</> },
    { id: "p2", q: "In the water exchanger the flow in the tubes is doubled.  How do the inside coefficient, the overall coefficient, the pressure drop and the pump power change?  Which film should be worked on next?",
      a: <>The inside coefficient goes from {big(w.hi)} to {big(w2.hi)} W/(m² K), a factor of {f(w2.hi / w.hi, 2)}.  The overall one goes from {big(w.U)} to {big(w2.U)}, a factor of {f(w2.U / w.U, 2)}.  The pressure drop grows {f(w2.dP / w.dP, 1)} times, to {f(w2.dP, 0)} kPa, and the power {f(power(w2) / power(w), 1)} times, from {f(power(w), 1)} to {f(power(w2), 0)} kW.  For these {f(power(w2) - power(w), 0)} kW the exchanger moves {f(w2.Q - w.Q, 0)} kW more heat.  The film outside now holds {f(100 * shares(w2)[2], 0)} % of the resistance, so it comes next.</> },
    { id: "p3", q: `The cooling water of the condenser warms up from ${c0.T} to ${c1.T} K in summer.  The film coefficient of the steam rises from ${big(c0.h)} to ${big(c1.h)} W/(m² K), and yet less steam condenses.  Explain both, and check the coefficient with the power −1/4.`,
      a: <>With warmer water the difference between steam and wall shrinks from {f(c0.dT, 1)} to {f(c1.dT, 2)} K.  Less steam condenses, the liquid film gets thinner and the coefficient rises.  The rule gives ({f(c0.dT, 1)}/{f(c1.dT, 2)})¹ᐟ⁴ = {f((c0.dT / c1.dT) ** 0.25, 2)} and the runs {f(c1.h / c0.h, 2)}.  The flux is the coefficient times the difference: {f((c0.h * c0.dT) / 1000, 0)} kW/m² before and {f((c1.h * c1.dT) / 1000, 0)} after.  The difference falls more than the coefficient rises, and the heat goes from {f(c0.Q, 0)} to {f(c1.Q, 0)} kW.</> },
    { id: "p4", q: `A heating wire of ${f(1000 * i.wireD, 0)} mm is held ${f(i.Tsurface - i.Troom, 0)} K above the room.  Bare, it has ${f(coat("wire", 0).hc + coat("wire", 0).hr, 1)} W/(m² K) outside, convection and radiation together.  A coat of 4 mm of rubber (k = ${i.kRubber} W/(m K)) brings this down to ${f(c4.hc + c4.hr, 1)}.  What does one meter lose before and after?  Why does the same coat save heat on the pipe of ${f(1000 * i.pipeD, 0)} mm?`,
      a: <>Bare, the resistance of one meter is 1/({f(coat("wire", 0).hc + coat("wire", 0).hr, 1)} × π × {i.wireD}) = {f(rBare, 2)} K m/W, and the loss {f(100 / rBare, 1)} W.  With the coat the wire is {f(1000 * D4, 0)} mm wide.  The rubber has ln(9)/(2π × {i.kRubber}) = {f(rCoat, 2)} and the outside 1/({f(c4.hc + c4.hr, 1)} × π × {f(D4, 3)}) = {f(rOut, 2)} K m/W.  Together they are {f(rCoat + rOut, 2)}, and the loss is {f(100 / (rCoat + rOut), 0)} W, about twice as much.  The critical radius {i.kRubber}/{f(c4.hc + c4.hr, 1)} is {f((1000 * i.kRubber) / (c4.hc + c4.hr), 0)} mm.  The wire begins far inside it.  The pipe begins at {f(500 * i.pipeD, 0)} mm, beyond it, and there a coat only adds resistance.</> },
    { id: "p5", q: `At its original flows the gas cooler needs ${f(TEN_KW.before, 0)} kW to push its gas through the tubes.  Another 10 kW of pumping power can be had, for the water or for the gas.  Where should it go, what would it bring, and which data does a decision still need?`,
      a: <><b>What the runs decide.</b>  To the gas.  Even a water film without any resistance would lift U only from {f(NITROGEN.U, 0)} to {f(TEN_KW.noWater, 0)} W/(m² K), by {f(100 * (TEN_KW.noWater / NITROGEN.U - 1), 0)} %, whatever its pump gets.<br /><b>What needs assumptions.</b>  Assume that all of the 10 kW reach the gas, that its flow may grow, and that the slopes between the original flow and twice that flow hold.  The power goes from {f(TEN_KW.before, 1)} to {f(TEN_KW.before + 10, 1)} kW with the slope {f(slope(1, 2, power(NITROGEN), power(cooler("200"))), 2)}, so the flow grows {f(TEN_KW.flow, 2)} times and the gas film {f(TEN_KW.film, 2)} times.  U becomes {f(TEN_KW.U, 0)} W/(m² K), a gain of {f(100 * (TEN_KW.U / NITROGEN.U - 1), 0)} %.  The heat rises by {f(NITROGEN.Q * (TEN_KW.heat - 1), 0)} kW, for 10 kW of power: a poor bargain.<br />If the process fixes the gas flow, the power can only buy velocity in another bundle, with more passes or narrower tubes.  The gas leaves at {f(NITROGEN.Tout, 0)} K now and the water enters at 300 K.  Two runs show that the gas gives up {f(GAS_PER_KELVIN, 2)} kW for each kelvin, so at most {f(GAS_PER_KELVIN, 2)} × {f(NITROGEN.Tout - 300, 0)} = {f(GAS_PER_KELVIN * (NITROGEN.Tout - 300), 0)} kW more can be had.<br /><b>What is still needed.</b>  The efficiency of the fan, the pressure drop that the process allows, whether the gas flow is free, and the price of power against the value of the heat.</> },
  ];
  return (
    <Card id="problems" title="Five problems, each with its solution" marks={<>{runMark("the gas cooler at half flow with four changes, the water exchanger and the condenser")}{pageMark("each solution shows its working; the fourth by hand calculation")}</>}>
      {list.map((p, k) => (
        <Box key={p.id} data-problem={p.id}>
          {p.id === "p5" && <Title order={6} mt="xs">A last problem, with no formula given</Title>}
          <Text size="sm"><b>{k + 1}.</b> {p.q}</Text>
          <details><summary style={FOLD}><Text span size="sm">Worked solution</Text></summary><Text size="sm" mt={4}>{p.a}</Text></details>
        </Box>
      ))}
    </Card>
  );
}

// ---- the chapter --------------------------------------------------------------------------------------------------------

const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
  ({ id, title: FILM_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function FilmCoefficientTool(): JSX.Element {
  const [gas, setGas] = useState<string>(GAS_ASKED), [water, setWater] = useState<string>(WATER_ASKED), flows: Flows = { gas, water, setGas, setWater };
  const doc: LessonDoc = {
    form: "handbook",
    title: FILM_TITLE,
    question: FILM_OPENING,
    openingNumber: (
      <Text component="div" size="sm" data-opening-number="">
        The nitrogen film alone holds {f(100 * shares(NITROGEN)[0], 0)} % of the resistance between the two fluids.  It is worth a layer of still gas {f(1e6 * layerIn(NITROGEN), 0)} micrometers thick. {runMark(BOTH)}{pageMark("share of the sum; diameter over Nusselt number")}
      </Text>
    ),
    steps: FILM_STEPS, quiz: FILM_QUIZ, limits: FILM_LIMITS, predictions: [],
    blocks: [
      section("shares", 1, bench(<SharesCard {...flows} />)),
      section("layers", 2, bench(<LayersCard />)),
      section("poor", 3, bench(<PoorCard />)),
      section("price", 4, bench(<PriceCard {...flows} />)),
      section("lever", 5, bench(<LeverCard {...flows} />)),
      section("phase", 6, bench(<PhaseCard />)),
      section("doubt", 7, bench(<DoubtCard />)),
      section("room", 8, bench(<RoomCard />)),
      section("summary", 9, bench(<SummaryCard />)),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="film-coefficient" doc={doc} />;
}

export default FilmCoefficientTool;
