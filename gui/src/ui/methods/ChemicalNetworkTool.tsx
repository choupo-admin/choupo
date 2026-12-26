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
  ChemicalNetworkTool -- the chapter "Chemical network: recipes, shared products
  and what travels" (tool id `chemical-network`; BACKLOG C139), handbook form.

  WHAT IS THE ENGINE'S, THE STATISTICS' AND THE PAGE'S.  Flows and duties of the
  four plants are native runs, unit values and trade are Eurostat's, all stored in
  chemicalNetworkTable.json.  Recipes, walks, spreads, break-evens and placements
  are page arithmetic in chemicalNetworkFacts.ts.  The two controls set a price
  and evaluate a straight line; they run nothing.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Stack, Switch, Table, Text, Title } from "@mantine/core";

import {
  ACETONE, ANILINE, BOILER, CAUSTIC_KNOB, CELL_POWER, CRACKER, EXCESS, FETCHED, FLOOR, FREIGHT, FREIGHT_LIMIT, GAS_H2, GAS_KNOB, GAS_NH3, GAS_UREA, H2_COST, H2_HEADER, H2_NH3, HEAT_CH4, HEAT_H2, HOURS, INSIDE, METHANE_PER_H2, NH3_UREA,
  ON_SITE, PAIR_YEARS, PARK, PARK_YEAR, PVC_NEEDS, RECIPE, R_CAUSTIC, R_H2, SAVING, STEAM_T, TO_EDC, VENTED, WALK, YEAR,
  ammoniaImport, breakEven, electricity, f, g, hydrogenFuel, M, pairLeft, place, powerBill, showSpread, spread, tens, tradeShare, unitValue, uv, type Product,
} from "./chemicalNetworkFacts.js";
import { CargoFigure, CausticFigure, ChainFigure, PairFigure, ParkFigure, PlacesFigure, RecipesFigure, SpreadFigure, WalkFigure } from "./ChemicalNetworkFigures.js";
import { NETWORK_LIMITS, NETWORK_OPENING, NETWORK_QUIZ, NETWORK_STEPS, NETWORK_TITLE } from "./chemicalNetworkLesson.js";
import { KnobSlider } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const runMark = (note: string, where: string): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: where, commit: "stored results" }} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const refMark = (note: string): JSX.Element => <OriginMark of="reference" note={note} />;
const madeUp = (note: string): JSX.Element => <OriginMark of="assumption" note={note} />;
const SOLD = `value and quantity sold by producers in the EU: Eurostat, dataset DS-059358, read ${FETCHED}`;
const ENERGY = "mean price paid by the largest non-household users in the EU, taxes that are paid back left out: Eurostat, datasets nrg_pc_205 (electricity, 150 GWh a year and more) and nrg_pc_203 (gas, 4 PJ a year and more)";
const TRADE = `exports, imports and total production: Eurostat, datasets DS-059358 and DS-059359, and DS-045409 for ammonia and sulfuric acid, read ${FETCHED}`;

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

// ---- section 1 ---------------------------------------------------------------------------------------------

function RecipeCard(): JSX.Element {
  const a = RECIPE.aniline, c = RECIPE.acetone;
  return (
    <Card id="recipe" title="Example 1. The recipe of an aniline plant"
      marks={<>{runMark("flows at the fence and duties of the plant as shipped", "plant/aniline01_gas_phase")}{runMark("benzene from toluene", "plant/hda")}{runMark("acetone from isopropanol", "plant/acetonePlant")}{runMark("mass balance of the cell reaction, a copy of this case with five components", "steady/reactors/conversion01_hda")}{pageMark("flow of each feed over the flow of product in the product stream; least mass from the molar masses")}</>}>
      <RecipesFigure />
      <Text size="sm">The plant sends out {f(ANILINE.product_kg_h, 0)} kg/h of aniline and takes in {f(ANILINE.nitrobenzene_kg_h, 0)} kg/h of nitrobenzene.  The recipe is {f(ANILINE.nitrobenzene_kg_h, 0)}/{f(ANILINE.product_kg_h, 0)} = {f(a.nitrobenzene, 3)} t/t.  The reaction equation asks for {f(M("nitrobenzene"), 2)}/{f(M("aniline"), 2)} = {f(FLOOR.nitrobenzene, 3)} t/t.
        The plant uses {f(100 * EXCESS)} % more.  Its reactor converts nearly all the nitrobenzene; the loss is aniline that leaves with the waste water and with the heavy residue.</Text>
      <Text size="sm">The acetone plant shows a worse case.  The equation asks for {f(FLOOR.isopropanol, 3)} t of isopropanol, the plant takes {f(c.isopropanol, 3)} t.  Its reactor is not the reason: {f(ACETONE.gas_acetone_kg_h, 0)} kg/h of finished acetone leave with the hydrogen gas.  A recipe tells how much is lost.  Only the balance of the plant tells where.</Text>
    </Card>
  );
}

// ---- section 2 ---------------------------------------------------------------------------------------------

function WalkCard(): JSX.Element {
  const [price, setPrice] = useState(GAS_KNOB.def), w = WALK;
  return (
    <Card id="walk" title="Example 2. The year 2022 against the recipes"
      marks={<>{refMark(ENERGY)}{refMark(SOLD)}{refMark(`ammonia: value over quantity of the imports of the EU, Eurostat, dataset DS-045409, read ${FETCHED}`)}{pageMark("CH4 + 2 H2O to CO2 + 4 H2 for the methane, its gross heat of combustion from the formation enthalpies of the records, then the recipe factors")}</>}>
      <ChainFigure />
      <KnobSlider knob={GAS_KNOB} value={price} onChange={setPrice} showWhy />
      <Text size="sm" data-walk={price}>With gas at {price} EUR/MWh, the gas inside one tonne of ammonia costs {price} × {f(GAS_NH3, 2)} = {f(price * GAS_NH3, 0)} EUR, and the gas inside one tonne of urea {price} × {f(GAS_UREA, 2)} = {f(price * GAS_UREA, 0)} EUR.</Text>
      <WalkFigure price={price} />
      <Text size="sm">One kilogram of hydrogen takes {f(METHANE_PER_H2, 2)} kg of methane with {f(HEAT_CH4)} kWh each: {f(GAS_H2)} kWh.  From 2019 to 2022 the gas rose by {f(w.gas)} EUR/MWh.  That adds {f(w.gas * GAS_H2 / 1000, 2)} EUR to a kilogram of hydrogen, {f(w.gas * GAS_H2 / 1000, 2)} × {g(H2_NH3)} × 1000 = {f(w.ammonia, 0)} EUR to a tonne of ammonia and {f(w.ammonia, 0)} × {g(NH3_UREA)} = {f(w.urea, 0)} EUR to a tonne of urea.</Text>
      <Text size="sm">Ammonia in fact rose from {ammoniaImport(2019)} to {ammoniaImport(2022)} EUR/t, by {f(w.ammoniaSeen, 0)}.  Urea rose from {f(uv("urea", 2019), 0)} to {f(uv("urea", 2022), 0)} EUR/t, by about {tens(w.ureaSeen)}.  The feed gas explains {f(100 * w.ammonia / w.ammoniaSeen, 0)} % of the first and {f(100 * w.urea / w.ureaSeen, 0)} % of the second.  The same share twice is a good sign for the recipe between them: the factor {g(NH3_UREA)} carried the whole rise of ammonia into urea, margin included.</Text>
    </Card>
  );
}

// ---- section 3 ---------------------------------------------------------------------------------------------

function SpreadCard(): JSX.Element {
  const t = RECIPE.benzene.toluene, floor = FLOOR.toluene * uv("toluene", YEAR);
  return (
    <Card id="spread" title={`Example 3. Two spreads of ${YEAR}`}
      marks={<>{refMark(SOLD)}{runMark("toluene for each tonne of benzene", "plant/hda")}{pageMark("product less feed; the links to aniline and to PVC use the least feed of the equation")}</>}>
      <SpreadFigure />
      <Text size="sm">One tonne of aniline sold for {f(uv("aniline", YEAR), 0)} EUR in {YEAR}.  The benzene inside it is {f(FLOOR.benzeneAniline, 3)} × {f(uv("benzene", YEAR), 0)} = {f(FLOOR.benzeneAniline * uv("benzene", YEAR), 0)} EUR.  The link keeps {showSpread("aniline", YEAR)} EUR, out of which it buys nitric acid and hydrogen and pays two plants.</Text>
      <Text size="sm">One tonne of benzene sold for {f(uv("benzene", YEAR), 0)} EUR.  The recipe of the shipped plant takes {f(t, 3)} × {f(uv("toluene", YEAR), 0)} = {f(t * uv("toluene", YEAR), 0)} EUR of toluene.  The spread is {showSpread("benzene", YEAR)} EUR.  Is that the fault of the plant?  With the least toluene of the equation, {f(FLOOR.toluene, 3)} t/t, the bill is still {f(floor, 0)} EUR.  No improvement of the plant can turn the sign.</Text>
      <Text size="sm">The two unit values are both of what was sold in the EU, over all grades.  They say that the route is off at such values.  They do not say what a single producer earned.</Text>
    </Card>
  );
}

// ---- section 4 ---------------------------------------------------------------------------------------------

function PairCard(): JSX.Element {
  const c = uv("chlorine", YEAR), n = uv("caustic", YEAR), r = R_CAUSTIC, mass = 1 / (1 + r), sales = c / (c + r * n);
  return (
    <Card id="pair" title={`Example 4. One tonne of chlorine and its caustic soda in ${YEAR}`}
      marks={<>{refMark(SOLD)}{refMark(ENERGY)}{refMark(`electricity of membrane cells, ${f(CELL_POWER.low)} to ${f(CELL_POWER.high)} MWh/t, middle value ${f(CELL_POWER.median)}: European reference document (2014), section 3.3.4.3.4`)}{pageMark("sum of the two products; electricity times its price; three ways to split the bill")}</>}>
      <PairFigure />
      <Text size="sm">The pair brings {f(c, 0)} + {f(r, 3)} × {f(n, 0)} = {f(c, 0)} + {f(r * n, 0)} = about {tens(c + r * n)} EUR.  Its electricity costs {f(CELL_POWER.median)} × {f(electricity(YEAR))} = {f(powerBill(YEAR), 0)} EUR.  About {tens(pairLeft(YEAR))} EUR are left for everything else.</Text>
      <Text size="sm">Who pays the {f(powerBill(YEAR), 0)} EUR?  By mass, chlorine carries {f(100 * mass, 0)} % of it, {f(mass * powerBill(YEAR), 0)} EUR.  By moles, with two of caustic soda for each of chlorine, it carries {f(100 / 3, 0)} %, {f(powerBill(YEAR) / 3, 0)} EUR.  By sales it carries about {f(100 * sales, 0)} %, some {tens(sales * powerBill(YEAR))} EUR.  Three honest accountants give three costs of the same chlorine, and the owner's profit is the same in all three books.</Text>
      <Grid id="pair" head={["year", "chlorine, EUR/t", "range by rounding", "caustic soda, EUR/t", "electricity, EUR/MWh", "electricity for the pair, EUR"]}
        rows={PAIR_YEARS.map((y) => { const u = unitValue("chlorine", y)!; return [String(y), f(u.v, 0), `${f(u.low, 0)} to ${f(u.high, 0)}`, f(uv("caustic", y), 0), f(electricity(y)), f(powerBill(y), 0)]; })} />
    </Card>
  );
}

// ---- section 5 ---------------------------------------------------------------------------------------------

function CausticCard(): JSX.Element {
  const [price, setPrice] = useState(CAUSTIC_KNOB.def), [burned, setBurned] = useState(false), h = hydrogenFuel(YEAR);
  return (
    <Card id="caustic" title="Example 5. The caustic soda buyer closes"
      marks={<>{refMark(SOLD)}{refMark(ENERGY)}{refMark(`hydrogen sent to the air: middle plant ${VENTED.median} %, highest ${VENTED.most} % of ${VENTED.plants} plants (2010); European reference document (2014), Table 3.27`)}{runMark("propylene and ethylene from ethane", "steady/reactors/cracking01_ethane_sundaram_froment")}{refMark("propylene and ethylene from naphtha: the yield record of the naphtha cracker, bands")}{pageMark("the equation of this section")}</>}>
      <KnobSlider knob={CAUSTIC_KNOB} value={price} onChange={setPrice} showWhy />
      <Switch size="sm" checked={burned} onChange={(e) => setBurned(e.currentTarget.checked)} label="a neighbor burns the hydrogen in place of natural gas" />
      <Text size="sm" data-left={pairLeft(YEAR, price, burned)}>With caustic soda at {price} EUR/t and everything else as in {YEAR}: about {tens(pairLeft(YEAR, price, burned))} EUR left for each tonne of chlorine.</Text>
      <CausticFigure price={price} burned={burned} />
      <Text size="sm">With the buyer gone, {YEAR} gives {f(uv("chlorine", YEAR), 0)} − {f(powerBill(YEAR), 0)} = about {tens(pairLeft(YEAR, 0))} EUR.  The caustic soda price that brings the {YEAR} line back to zero is ({f(powerBill(YEAR), 0)} − {f(uv("chlorine", YEAR), 0)})/{f(R_CAUSTIC, 3)} = about {tens(breakEven(YEAR))} EUR/t.  In 2022 it was about {tens(breakEven(2022))} EUR/t.</Text>
      <Text size="sm">The hydrogen, {f(1000 * R_H2)} kg with {f(HEAT_H2)} kWh each, replaces {f(1000 * R_H2 * HEAT_H2 / 1000, 2)} MWh of gas and is worth {f(h, 0)} EUR in {YEAR}.  It helps and does not save the cell room.  Of {VENTED.plants} plants in a survey of 2010 the middle one sent {VENTED.median} % of its hydrogen into the air and the worst one {VENTED.most} %.</Text>
      <Text size="sm">In the cracker, one kilogram of ethylene from ethane brings {g(1000 * CRACKER.ethane, 2)} g of propylene.  From naphtha it brings {g(1000 * CRACKER.naphthaLow, 2)} to {g(1000 * CRACKER.naphthaHigh, 2)} g, at least forty times more.</Text>
    </Card>
  );
}

// ---- section 6 ---------------------------------------------------------------------------------------------

function ParkCard(): JSX.Element {
  const i = INSIDE, a = ANILINE;
  return (
    <Card id="park" title="Example 6. What three neighbors can really give each other"
      marks={<>{runMark("effluent, feed, columns and hydrogen", "plant/aniline01_gas_phase")}{runMark("hydrogen need", "plant/hda")}{runMark("hydrogen in the vent gas, steam of the vaporizer and of the columns", "plant/acetonePlant")}{refMark(ENERGY)}{pageMark(`constant heat capacities, ${HOURS} h a year, boiler efficiency ${BOILER}`)}{madeUp(`bought hydrogen at ${f(H2_COST)} EUR/kg, the value used in the chapter on competition`)}</>}>
      <ParkFigure />
      <Text size="sm">Inside first.  The effluent gives {f(a.effluent_kW / 1000)} MW between {f(a.effluent_T[0]!, 0)} and {f(a.effluent_T[1]!, 0)} K.  The feed needs {f(a.feed_kW / 1000)} MW up to {f(a.feed_T[1]!, 0)} K.  The water of this steam header boils at {f(STEAM_T, 0)} K, so with a difference of 10 K only the effluent above {f(STEAM_T + 10, 0)} K can raise steam: {f(i.hot / 1000)} MW.  The feed above {f(STEAM_T, 0)} K needs {f(i.feed / 1000)} MW of that and the columns of the plant {f(i.columns / 1000)} MW.  At most {f(i.most / 1000)} MW are left, not {f(a.effluent_kW / 1000)}.</Text>
      <Text size="sm">Now across the fence.  The acetone plant needs {f(ACETONE.steam_kW / 1000)} MW of steam, which the aniline plant could give.  In a boiler that heat takes {f(ACETONE.steam_kW / 1000 / BOILER * HOURS / 1000)} GWh of gas a year, {f(PARK.steam)} million EUR at the gas price of {PARK_YEAR}.  This value holds only if the steam is really there.  The {f(a.effluent_kW / 1000, 0)} MW of the drawing exist because hot oil heats the feed.  Once the plant uses its own heat first, at most the few megawatts of the paragraph before are left, and none if the whole effluent heats the feed.</Text>
      <Text size="sm">The hydrogen link is real.  The acetone plant offers {f(H2_HEADER.offered, 0)} kg/h and the two neighbors need {f(H2_HEADER.aniline, 0)} + {f(H2_HEADER.benzene, 0)} = {f(H2_HEADER.aniline + H2_HEADER.benzene, 0)} kg/h: {f(100 * H2_HEADER.share)} %.  Burned, that hydrogen is worth {f(PARK.fuelValue, 2)} EUR/kg ({PARK_YEAR}); as a feed it replaces hydrogen at about {f(H2_COST)} EUR/kg.  The gain is {g(PARK.hydrogen, 2)} million EUR a year before the gas is cleaned.</Text>
      <Text size="sm">And that gas holds a surprise.  By mass {f(100 * ACETONE.gas_acetone_kg_h / ACETONE.gas_kg_h, 0)} % of it is acetone, {f(ACETONE.gas_acetone_kg_h, 0)} kg/h.  At the unit value of {YEAR}, {f(uv("acetone", YEAR), 0)} EUR/t, that is {f(PARK.lostAcetone)} million EUR a year, more than the two links together.  The rule holds twice: first inside the fence, then across it.</Text>
    </Card>
  );
}

// ---- section 7 ---------------------------------------------------------------------------------------------

function CargoCard(): JSX.Element {
  const rows: readonly (readonly [Product, string])[] = [["chlorine", "chlorine"], ["dichloroethane", "dichloroethane"], ["sulfuricAcid", "sulfuric acid"], ["caustic", "caustic soda"], ["ethylene", "ethylene"], ["benzene", "benzene"], ["pvc", "PVC"], ["aniline", "aniline"]];
  return (
    <Card id="cargo" title={`Example 7. Value, freight and trade in ${YEAR}`}
      marks={<>{refMark(TRADE)}{refMark(SOLD)}{madeUp(`freight of ${FREIGHT} EUR/t, synthetic`)}{pageMark("exports plus imports over total production; freight over unit value")}</>}>
      <CargoFigure />
      <Grid id="cargo" head={["product", "sold unit value, EUR/t", `synthetic freight of ${FREIGHT} EUR/t, % of the value`, "crosses the EU border, % of production"]}
        rows={rows.map(([p, name]) => [name, f(uv(p, YEAR), 0), f(100 * FREIGHT / uv(p, YEAR), 0), g(tradeShare(p), 2)])} />
      <Text size="sm">Read the first two rows together.  A tonne of chlorine and a tonne of dichloroethane are worth nearly the same, and the synthetic freight would take nearly the same part of both.  Yet {g(tradeShare("dichloroethane"), 2)} % of one crosses the border and {g(tradeShare("chlorine"), 1)} % of the other.  The state and the hazard of the cargo decide.  In 2012 about {ON_SITE} % of the chlorine of the EU was used on the site that made it or next door.</Text>
      <Text size="sm">A share can pass 100 %.  Methanol stands at about {f(tradeShare("methanol") / 100, 0)} times what the EU makes and urea at {f(tradeShare("urea") / 100, 1)} times, because the EU imports most of what it uses.  Both are gas in a form that travels.</Text>
    </Card>
  );
}

// ---- section 8 ---------------------------------------------------------------------------------------------

function PlaceCard(): JSX.Element {
  const h = place("home"), a = place("away");
  return (
    <Card id="places" title="Example 8. Four cell rooms"
      marks={<>{refMark(SOLD)}{refMark(ENERGY)}{madeUp(`electricity ${SAVING} EUR/MWh cheaper; freight of dichloroethane ${FREIGHT} EUR/t, synthetic`)}{pageMark("income less electricity less freight, for each tonne of chlorine")}</>}>
      <PlacesFigure />
      <Text size="sm">At home, in {YEAR}: {f(h.chlorine, 0)} + {f(h.caustic, 0)} − {f(h.power, 0)} = about {tens(h.left)} EUR.  At the cheap electricity the bill falls by {f(CELL_POWER.median)} × {SAVING} = {f(CELL_POWER.median * SAVING, 0)} EUR.  One tonne of chlorine travels as {f(M("dichloroethane"), 2)}/{f(M("chlorine"), 2)} = {f(TO_EDC, 3)} t of dichloroethane, and the synthetic freight takes {f(TO_EDC, 3)} × {FREIGHT} = {f(a.freight, 0)} EUR.  The result is about {tens(a.left)} EUR.</Text>
      <Text size="sm">Without a caustic buyer both places lose {f(h.caustic, 0)} EUR.  The move alone brings {f(CELL_POWER.median * SAVING, 0)} − {f(a.freight, 0)} = {f(CELL_POWER.median * SAVING - a.freight, 0)} EUR, and it brings nothing once the freight reaches {f(CELL_POWER.median * SAVING, 0)}/{f(TO_EDC, 3)} = {f(FREIGHT_LIMIT, 0)} EUR for each tonne of dichloroethane.</Text>
    </Card>
  );
}

// ---- worked problems --------------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const fl = FLOOR.benzeneAniline, viaN = M("benzene") / M("nitrobenzene"), rec = viaN * RECIPE.aniline.nitrobenzene, other = 150, cl = uv("chlorine", YEAR), p2 = powerBill(YEAR), least = (p2 + other - cl) / R_CAUSTIC;
  const need = 2 * H2_HEADER.aniline + H2_HEADER.benzene, pvcFeed = PVC_NEEDS.ethylene * uv("ethylene", YEAR) + PVC_NEEDS.chlorine * cl;
  const list: { id: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: "Benzene becomes 200 EUR/t dearer.  By how much does the cost of aniline rise, first with the least feed of the equations and then with the recipe of the plant?  Take the step from benzene to nitrobenzene without loss.",
      a: <>One mole of benzene gives one of aniline: {f(M("benzene"), 2)}/{f(M("aniline"), 2)} = {f(fl, 3)} t/t, and the rise is {f(200 * fl, 0)} EUR/t.  With the plant, the nitrobenzene takes {f(M("benzene"), 2)}/{f(M("nitrobenzene"), 2)} = {f(viaN, 3)} t/t of benzene and the aniline {f(RECIPE.aniline.nitrobenzene, 3)} t/t of nitrobenzene.  The product is {f(rec, 3)} t/t and the rise {f(200 * rec, 0)} EUR/t.  The loss of {f(100 * EXCESS)} % at the last plant adds {f(200 * (rec - fl), 0)} EUR to each tonne of aniline.</> },
    { id: "p2", q: `In ${YEAR} electricity cost ${f(electricity(YEAR))} EUR/MWh and chlorine was sold for ${f(cl, 0)} EUR/t.  Salt, steam, labor and capital take ${other} EUR for each tonne of chlorine (an assumed value).  What is the lowest caustic soda price that covers everything?`,
      a: <>The electricity is {f(CELL_POWER.median)} × {f(electricity(YEAR))} = {f(p2, 0)} EUR.  The caustic soda has to bring {f(p2, 0)} + {other} − {f(cl, 0)} = about {tens(p2 + other - cl)} EUR, and there are {f(R_CAUSTIC, 3)} t of it: about {tens(least)} EUR/t.  It was sold for {f(uv("caustic", YEAR), 0)}, so the cell room earned money in {YEAR}, thanks to its second product.</> },
    { id: "p3", q: `The aniline plant is doubled.  Its hydrogen need and its heat duties double; the benzene and acetone plants stay as they are.  What happens to the hydrogen header, and is it now worth building a pipe for the steam?`,
      a: <>The need becomes 2 × {f(H2_HEADER.aniline, 0)} + {f(H2_HEADER.benzene, 0)} = {f(need, 0)} kg/h, and the acetone plant covers {f(100 * H2_HEADER.offered / need)} % instead of {f(100 * H2_HEADER.share)}.  The steam that the aniline plant could send out grows to at most 2 × {f(INSIDE.most / 1000, 2)} = {f(2 * INSIDE.most / 1000)} MW, but the acetone plant still needs {f(ACETONE.steam_kW / 1000)} MW.  The pipe is worth what the user needs, not what the maker has, so its value does not change.</> },
    { id: "p4", q: `A tonne of PVC takes ${f(PVC_NEEDS.ethylene, 3)} t of ethylene and ${f(PVC_NEEDS.chlorine, 3)} t of chlorine at least.  Find the spread in ${YEAR} (PVC ${f(uv("pvc", YEAR), 0)}, ethylene ${f(uv("ethylene", YEAR), 0)}, chlorine ${f(cl, 0)} EUR/t).  By how much does it fall if the electricity becomes 50 EUR/MWh dearer and the cell room passes the whole bill on to the chlorine?`,
      a: <>The feeds cost {f(PVC_NEEDS.ethylene, 3)} × {f(uv("ethylene", YEAR), 0)} + {f(PVC_NEEDS.chlorine, 3)} × {f(cl, 0)} = {f(pvcFeed, 0)} EUR, and the spread is about {tens(spread("pvc", YEAR))} EUR.  The electricity adds {f(CELL_POWER.median)} × 50 = {f(CELL_POWER.median * 50, 0)} EUR to a tonne of chlorine and {f(PVC_NEEDS.chlorine, 3)} × {f(CELL_POWER.median * 50, 0)} = {f(PVC_NEEDS.chlorine * CELL_POWER.median * 50, 0)} EUR to a tonne of PVC. The spread falls by {f(PVC_NEEDS.chlorine * CELL_POWER.median * 50, 0)} EUR, {f(100 * PVC_NEEDS.chlorine * CELL_POWER.median * 50 / spread("pvc", YEAR), 0)} % of it.  If the caustic soda carries part of the bill, it falls by less.</> },
  ];
  return (
    <Card id="problems" title="Four problems, each with its solution" marks={<>{runMark("recipe of the aniline plant", "plant/aniline01_gas_phase")}{refMark(SOLD)}{refMark(ENERGY)}{pageMark("each solution shows its working")}</>}>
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
  ({ id, title: NETWORK_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function ChemicalNetworkTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: NETWORK_TITLE,
    question: NETWORK_OPENING,
    openingNumber: (
      <Text component="div" size="sm" data-opening-number="">
        In {YEAR} a tonne of chlorine was sold in the EU for about {f(uv("chlorine", YEAR), 0)} EUR, and the electricity to make it cost {f(powerBill(YEAR), 0)} EUR at the mean price of the largest industrial users.  The caustic soda that came with it brought {f(R_CAUSTIC * uv("caustic", YEAR), 0)} EUR.  Without a buyer for the caustic soda, the cell room does not pay its own current.
        {refMark(SOLD)}{refMark(ENERGY)}{pageMark("value sold over quantity sold; 2.6 MWh for each tonne of chlorine")}
      </Text>
    ),
    steps: NETWORK_STEPS, quiz: NETWORK_QUIZ, limits: NETWORK_LIMITS, predictions: [],
    blocks: [
      section("recipe", 1, bench(<RecipeCard />)),
      section("walk", 2, bench(<WalkCard />)),
      section("spread", 3, bench(<SpreadCard />)),
      section("pair", 4, bench(<PairCard />)),
      section("buyer", 5, bench(<CausticCard />)),
      section("park", 6, bench(<ParkCard />)),
      section("travel", 7, bench(<CargoCard />)),
      section("places", 8, bench(<PlaceCard />)),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="chemical-network" doc={doc} />;
}

export default ChemicalNetworkTool;
