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
  BiorefineryReactionsTool -- the chapter "Biorefinery reactions: taking the
  oxygen out of sugar" (tool id `biorefinery-reactions`; BACKLOG C215), handbook
  form.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Heats of reaction and of combustion
  and the equilibrium amounts are native runs stored in
  biorefineryReactionsTable.json (copies of landscape06_nitrogen_fixation_routes).
  Atom and electron counts, yields and the mix of two reactions under the hydrogen
  control are page arithmetic in biorefineryReactionsFacts.ts.  The controls of the
  equilibrium map choose a stored run.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Group, SegmentedControl, Stack, Table, Text, Title } from "@mantine/core";

import {
  CO2_PER_H2, CO2_PER_H2_FIRED, FERMENTATION_BY_HAND, FORMATION, H2_KNOB, HANDBOOK, M_O, ORGANIC, REFORM_HEAT, WATERS, at, blend, boughtShare, carbonYield, ceiling, dG, dH, el, energyYield, f, formula, g, gasEnergy,
  gramsPerKg, hydrogenEnergy, hydrogenPerKg, hydrogenPotential, massYield, megajoules, name, oxygenShare, pct, perCarbon, perElectron, perKg, point, reaction, route, sp,
} from "./biorefineryReactionsFacts.js";
import { CeilingFigure, DataFigure, ElectronsFigure, EquilibriumFigure, ExitsFigure, HydrogenFigure, OxygenFigure, YieldsFigure, type Exit } from "./BiorefineryReactionsFigures.js";
import { BIOREFINERY_LIMITS, BIOREFINERY_OPENING, BIOREFINERY_QUIZ, BIOREFINERY_STEPS, BIOREFINERY_TITLE } from "./biorefineryReactionsLesson.js";
import { KnobSlider } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const CASE = "props/gibbs/landscape06_nitrogen_fixation_routes";
const runMark = (note: string): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: CASE, commit: "stored results" }} note={`${note}, on a copy of the case with other species`} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const refMark = (note: string): JSX.Element => <OriginMark of="reference" note={note} />;
const HEATS = "heats of reaction and of combustion of pure species at 25 °C";

/** The equation of a recorded reaction, inputs first. */
function equation(id: string): string {
  const terms = Object.entries(reaction(id).terms as Record<string, number | undefined>).map(([s, nu]) => ({ s, nu: nu! }));
  const side = (sign: number): string => terms.filter((t) => t.nu * sign > 0).map((t) => `${Math.abs(t.nu) === 1 ? "" : `${Math.abs(t.nu)}\u00a0`}${formula(t.s)}`).join(" + ");
  return `${side(-1)} → ${side(1)}`;
}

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

function Pick({ label, value, options, onChange }: { label: string; value: string; options: readonly { value: string; label: string }[]; onChange: (v: string) => void }): JSX.Element {
  return <Box><Text size="xs" mb={4}>{label}</Text><SegmentedControl size="xs" aria-label={label} value={value} data={[...options]} onChange={onChange} /></Box>;
}

const G = sp("glucose"), ETH = sp("ethanol"), HEX = sp("nHexane"), OLE = sp("methylOleate"), H2 = sp("H2");

// ---- section 1 -----------------------------------------------------------------------------------------

function OxygenCard(): JSX.Element {
  const list = ["glucose", "glycerol", "furfural", "ethanol", "nButanol", "methylOleate", "nHexane", "CH4"].map(sp);
  return (
    <Card id="oxygen" title="Example 1. Sugar and hexane, one kilogram each" marks={<>{runMark(HEATS)}{pageMark("share of oxygen from the formula; heat per kilogram from heat per mole and molar mass")}</>}>
      <OxygenFigure />
      <Text size="sm">One mole of glucose weighs {f(G.M)} g and holds 6 × {f(M_O)} = {f(6 * M_O)} g of oxygen, {pct(oxygenShare(G))} % of its mass.  It gives {f(G.hhv, 0)} kJ, pure species at 25 °C, so one kilogram gives {f(G.hhv, 0)}/{f(G.M)} = {f(perKg(G))} MJ.  Hexane gives {f(HEX.hhv, 0)}/{f(HEX.M)} = {f(perKg(HEX))} MJ.  The ratio is {f(perKg(HEX) / perKg(G))}.</Text>
      <Text size="sm">Without its oxygen the sugar would weigh {pct(1 - oxygenShare(G))} % of what it does.  The same {f(G.hhv, 0)} kJ would then be {f(perKg(G) / (1 - oxygenShare(G)))} MJ/kg.  So the dead weight explains about half of the gap to hexane.  The rest is hydrogen: hexane has {f(point("nHexane").y, 2)} atoms of it per carbon and no oxygen of its own that has used them up.</Text>
      <Grid id="oxygen" head={["substance", "formula", "oxygen, % of mass", "kJ/mol", "MJ/kg"]} rows={list.map((s) => [name(s.id), formula(s.id), pct(oxygenShare(s)), f(s.hhv, 0), f(perKg(s))])} />
    </Card>
  );
}

// ---- section 2 -----------------------------------------------------------------------------------------

function ExitsCard(): JSX.Element {
  const [exit, setExit] = useState<Exit>("water"), e = point("ethanol");
  return (
    <Card id="exits" title="Example 2. Ethanol on the balance" marks={pageMark("atoms counted in the formulas; the lever on the carbon atoms")}>
      <Pick label="the oxygen leaves as" value={exit} onChange={(v) => setExit(v as Exit)} options={[{ value: "water", label: "water" }, { value: "hydrogen", label: "water, with bought hydrogen" }, { value: "CO2", label: "CO₂" }]} />
      <ExitsFigure exit={exit} />
      <Text size="sm">Fermentation makes two C₂H₆O and two CO₂ out of one C₆H₁₂O₆.  Ethanol stands at ({f(e.x)}, {f(e.y, 0)}) and holds four of the six carbon atoms.  CO₂ stands at (2, 0) and holds two.  Weigh the two points with their carbon.  Oxygen: (4 × {f(e.x)} + 2 × 2)/6 = 1.  Hydrogen: (4 × {f(e.y, 0)} + 2 × 0)/6 = 2.  That is the point of glucose, (1, 2).</Text>
      <Text size="sm">Read backwards, the map gives the carbon yield from the places alone: (2 − 1)/(2 − {f(e.x)}) = {pct(carbonYield(route("ethanol")))} % for ethanol, and (2 − 1)/(2 − 0) = {pct(carbonYield(route("methane")), 0)} % for methane.</Text>
    </Card>
  );
}

// ---- section 3 -----------------------------------------------------------------------------------------

function ElectronsCard(): JSX.Element {
  const list = ["glucose", "furfural", "ethanol", "nHexane", "CH4", "CO", "H2"];
  return (
    <Card id="electrons" title="Example 3. Seven purses" marks={<>{runMark(HEATS)}{pageMark("electrons from the formula; heat divided by electrons")}</>}>
      <ElectronsFigure />
      <Text size="sm">Glucose: 4 × 6 + 12 − 2 × 6 = {el("glucose")} electrons.  Ethanol: 4 × 2 + 6 − 2 × 1 = {el("ethanol")}.  Methane: 4 + 4 = {el("CH4")}.  The count closes for both fermentations: {el("glucose")} = 2 × {el("ethanol")} = 3 × {el("CH4")}.</Text>
      <Text size="sm">Per mole of electrons glucose gives {f(G.hhv, 0)}/{el("glucose")} = {f(perElectron(G))} kJ and hexane {f(HEX.hhv, 0)}/{el("nHexane")} = {f(perElectron(HEX))} kJ.  Their heats per kilogram differ by a factor of three, and per electron by {f(100 * (perElectron(G) / perElectron(HEX) - 1), 0)} %.</Text>
      <Grid id="electrons" head={["substance", "formula", "electrons", "degree of reduction", "kJ per mole of electrons"]} rows={list.map((id) => [name(id), formula(id), String(el(id)), sp(id).C > 0 ? f(perCarbon(id), 2) : "no carbon", f(perElectron(sp(id)))])} />
    </Card>
  );
}

// ---- section 4 -----------------------------------------------------------------------------------------

function YieldsCard(): JSX.Element {
  const e = route("ethanol"), m = route("methane"), l = route("lactic");
  return (
    <Card id="yields" title="Example 4. The account of a fermentation" marks={<>{runMark(HEATS)}{pageMark("yields at complete conversion")}{refMark("handbook heats of formation of liquid ethanol and of CO₂ in the second route")}</>}>
      <YieldsFigure />
      <Text size="sm">Mass: 2 × {f(ETH.M)}/{f(G.M)} = {pct(massYield(e))} %.  Carbon: 4/6 = {pct(carbonYield(e))} %.  Energy: 2 × {f(ETH.hhv, 0)}/{f(G.hhv, 0)} = {pct(energyYield(e))} %, which is also {f(perElectron(ETH))}/{f(perElectron(G))}, the ratio of the two values per electron.  For methane the three yields are {pct(massYield(m))}, {pct(carbonYield(m), 0)} and {pct(energyYield(m))} %.</Text>
      <Text size="sm">The heat of the fermentation is small beside the numbers it comes from, so it deserves a second route.  With handbook heats of formation, pure species at 25 °C: 2 × ({f(HANDBOOK.ethanol)}) + 2 × ({f(HANDBOOK.CO2)}) − ({f(FORMATION.glucose)}) = {f(FERMENTATION_BY_HAND)} kJ per mole of glucose.  The run gives {f(dH("ethanolFermentation"))}.  For methane the run gives {f(dH("methaneFermentation"))} kJ.</Text>
      <Text size="sm">A tank that ferments one kilogram of sugar to ethanol therefore has to lose {f(-1000 * dH("ethanolFermentation") / G.M, 0)} kJ.  Lactic acid: {pct(massYield(l), 0)} % of the mass, {pct(carbonYield(l), 0)} % of the carbon, {pct(energyYield(l))} % of the energy, and {f(perKg(sp("lacticAcid")))} MJ/kg where the sugar had {f(perKg(G))}.</Text>
    </Card>
  );
}

// ---- section 5 -----------------------------------------------------------------------------------------

function CeilingCard(): JSX.Element {
  const a = route("hexaneAlone"), s = route("succinic");
  return (
    <Card id="ceiling" title="Example 5. Hexane that pays for itself" marks={<>{runMark(HEATS)}{pageMark("degrees of reduction, carbon balance; succinic acid by hand from the heat of formation of its record")}</>}>
      <CeilingFigure />
      <Text size="sm">For hexane from glucose the ceiling is {f(perCarbon("glucose"), 0)}/{f(perCarbon("nHexane"), 2)} = {pct(ceiling("glucose", "nHexane"))} %.  Can it be reached?  Let a part of the sugar make hydrogen with water, {equation("glucoseReforming")}, and spend that hydrogen on the rest, {equation("glucoseHexane")}.  In the sum no hydrogen is left over: {equation("glucoseHexaneAlone")}.</Text>
      <Text size="sm">Of the 19 × 6 = 114 carbon atoms, 12 × 6 = 72 are in the hexane: {pct(carbonYield(a))} %, the ceiling itself.  It gives {f(gramsPerKg(a), 0)} g of hexane per kilogram of sugar.  The first of the two reactions takes {f(dH("glucoseReforming"), 0)} kJ per mole of glucose and the second releases {f(-dH("glucoseHexane"), 0)}, pure species at 25 °C.</Text>
      <Text size="sm">Succinic acid, C₄H₆O₄, has a degree of reduction of {f(perCarbon("succinicAcid"))}.  The ceiling is 4/{f(perCarbon("succinicAcid"))} = {pct(ceiling("glucose", "succinicAcid"))} %.  The atoms agree: 7 C₆H₁₂O₆ + 6 CO₂ → 12 C₄H₆O₄ + 6 H₂O.  A kilogram of sugar becomes {f(gramsPerKg(s) / 1000, 2)} kg of acid with {f(perKg(sp("succinicAcid")))} MJ/kg.</Text>
    </Card>
  );
}

// ---- section 6 -----------------------------------------------------------------------------------------

function HydrogenCard(): JSX.Element {
  const [raw, setN] = useState<number>(H2_KNOB.def), n = Math.min(7, Math.max(0, Math.round(raw * 2) / 2)), b = blend(n), full = blend(7), none = blend(0), o = route("octadecane"), h = route("heptadecane"), x = route("hexaneBought");
  return (
    <Card id="hydrogen" title="Example 6. The hydrogen bill of a sugar and of a fat"
      marks={<>{runMark(`${HEATS}; the two ends of the control are runs`)}{pageMark("electron and carbon balance for the hydrogen bought between the two ends; CO₂ of the hydrogen from CH₄ + 2 H₂O → CO₂ + 4 H₂, then with methane burned for its heat")}</>}>
      <Box w={320} maw="100%"><KnobSlider knob={H2_KNOB} value={raw} used={n} onChange={setN} showWhy /></Box>
      <HydrogenFigure n={n} />
      <Text size="sm">With {g(n)} mol of hydrogen, {f(b.h2Grams, 0)} g per kilogram of sugar, the electrons are 24 + {f(2 * n, 0)} = {f(24 + 2 * n, 0)}.  Hexane takes 38, so {f(24 + 2 * n, 0)}/38 = {f(b.hexane, 3)} mol of it form: {f(b.grams, 0)} g per kilogram, with {pct(b.carbon)} % of the carbon.  {n > 0 ? `${pct(b.bought)} % of its heating value was bought` : "Nothing of its heating value was bought"}, and {pct(b.energy)} % of what went in is in the hexane.  {f(b.co2, 0)} g of CO₂ leave.</Text>
      <Grid id="hydrogen" head={["route", "hydrogen, g per kg of feed", "product, g per kg of feed", "carbon kept, %", "share of the heating value that was bought, %", "heat released, kJ per mol of feed"]}
        rows={([["glucose to hexane", x, "glucoseHexane"], ["methyl oleate to octadecane", o, "oleateOctadecane"], ["methyl oleate to heptadecane", h, "oleateHeptadecane"]] as const).map(([n0, r, id]) => [n0, f(hydrogenPerKg(r)), f(gramsPerKg(r), 0), pct(carbonYield(r)), pct(boughtShare(r)), f(-dH(id), 0)])} />
      <Text size="sm">The reactions of the fat are {equation("oleateOctadecane")} and {equation("oleateHeptadecane")}, pure species at 25 °C.  The ester starts with {pct(oxygenShare(OLE))} % of oxygen, not {pct(oxygenShare(G))}, and needs {f(hydrogenPerKg(o))} g of hydrogen per kilogram against {f(hydrogenPerKg(x))}.  Its heats rest on an estimated heat of formation.  The hydrogen and the carbon do not.</Text>
      <Text size="sm">The CO₂ of the hydrogen.  One mole of CO₂ comes with four of H₂: {f(sp("CO").M + M_O)}/(4 × {f(H2.M, 3)}) = {f(CO2_PER_H2, 2)} kg per kg.  The reaction takes {f(REFORM_HEAT, 0)} kJ, and one mole of methane gives {f(sp("CH4").hhv, 0)} when it burns, so {f(REFORM_HEAT / sp("CH4").hhv, 2)} mol more are needed: {f(CO2_PER_H2, 2)} × {f(1 + REFORM_HEAT / sp("CH4").hhv, 2)} = {f(CO2_PER_H2_FIRED, 2)}.
        At the right end of the control {f(full.h2Grams, 1)} g of hydrogen bring {f(full.h2Grams * CO2_PER_H2, 0)} to {f(full.h2Grams * CO2_PER_H2_FIRED, 0)} g of CO₂.  At the left end {f(none.co2, 0)} g leave the sugar.</Text>
    </Card>
  );
}

// ---- section 7 -----------------------------------------------------------------------------------------

function EquilibriumCard(): JSX.Element {
  const [w, setW] = useState("6"), [c, setC] = useState("yes"), water = Number(w), carbon = c === "yes";
  const cold = at(400, water, carbon), hot = at(1000, water, carbon), h = at(1000, 6, true), wet = at(900, 18, true), press = at(1000, 6, true, 30), total = h.H2 + h.CH4 + h.CO + h.CO2 + h.water;
  const routes: readonly [string, string][] = [["ethanol", "ethanolFermentation"], ["acetic acid", "aceticFermentation"], ["butanol", "butanolFermentation"], ["methane", "methaneFermentation"], ["carbon and water", "glucoseChar"]];
  return (
    <Card id="equilibrium" title="Example 7. From charcoal to hydrogen with the same atoms" marks={<>{runMark("seven equilibrium maps of the atoms of one glucose with 0, 6 or 18 water, and the Gibbs energies of five reactions, pure species at 25 °C")}{pageMark("moles from the mole fractions by the oxygen balance; heating value of the gas")}</>}>
      <Group gap="lg" align="end">
        <Pick label="water per glucose, mol" value={w} onChange={setW} options={WATERS.map((v) => ({ value: String(v), label: String(v) }))} />
        <Pick label="solid carbon" value={c} onChange={setC} options={[{ value: "yes", label: "allowed" }, { value: "no", label: "not allowed" }]} />
      </Group>
      <EquilibriumFigure water={water} carbon={carbon} />
      <Text size="sm">The run shown, at 400 K: {f(cold.CH4, 2)} mol of methane, {f(cold.CO2, 2)} of CO₂{carbon ? `, ${f(cold.C, 2)} of solid carbon` : ""}.  At 1000 K: {f(hot.H2, 2)} of hydrogen, {f(hot.CO, 2)} of CO, {f(hot.CO2, 2)} of CO₂, {f(hot.CH4, 2)} of methane{carbon ? `, ${f(hot.C, 2)} of solid carbon` : ""}.</Text>
      <Text size="sm">How many moles of hydrogen can one glucose give?  With 6 of water at 1000 K and 1 bar the run gives mole fractions, {f(h.H2 / total, 4)} of hydrogen and {f((h.CO + h.CO2 + h.CH4) / total, 4)} of the three carbon gases together.  Six carbon atoms are in the gas, so its total is 6/{f((h.CO + h.CO2 + h.CH4) / total, 4)} = {f(total, 2)} mol, and hydrogen is {f(h.H2 / total, 4)} × {f(total, 2)} = {f(h.H2, 2)} mol.
        The limit is 24/2 = 12.  With 18 of water at 900 K it reaches {f(wet.H2, 2)}.  At 30 bar and 1000 K, with 6 of water, only {f(press.H2, 2)} are left, and methane is back with {f(press.CH4, 2)}.</Text>
      <Grid id="gibbs" head={["products of one glucose", "reaction", "heat of reaction, kJ/mol", "Gibbs energy of reaction, kJ/mol"]} rows={routes.map(([n, id]) => [n, equation(id), f(dH(id), 0), f(dG(id), 0)])} />
    </Card>
  );
}

// ---- section 8 -----------------------------------------------------------------------------------------

function DataCard(): JSX.Element {
  const others = ORGANIC.filter((s) => s.source === "engine"), mean = others.reduce((t, s) => t + perElectron(s), 0) / others.length, la = sp("lacticAcid"), su = sp("succinicAcid");
  const guess = (id: string): number => mean * el(id), off = (s: typeof la): string => f(100 * (guess(s.id) / s.hhv - 1));
  return (
    <Card id="data" title="Example 8. A guess, then the measurement" marks={<>{runMark(HEATS)}{pageMark("mean of the engine's values per mole of electrons; heats of the two acids by hand from the heats of formation in their records")}</>}>
      <DataFigure />
      <Text size="sm">The {others.length} compounds that the engine burned give {f(mean)} kJ per mole of electrons on average.  Lactic acid has {el("lacticAcid")} electrons, so the guess is {f(guess("lacticAcid"), 0)} kJ/mol.  Its measured heat of formation is {f(la.formation!)} kJ/mol, and by hand 3 × {f(-FORMATION.CO2, 1)} + 3 × {f(-FORMATION.water, 1)} − {f(-la.formation!)} = {f(la.hhv, 0)} kJ/mol, pure species at 25 °C.  The guess is {off(la)} % high.</Text>
      <Text size="sm">Succinic acid: {el("succinicAcid")} × {f(mean)} = {f(guess("succinicAcid"), 0)} against 4 × {f(-FORMATION.CO2, 1)} + 3 × {f(-FORMATION.water, 1)} − {f(-su.formation!)} = {f(su.hhv, 0)} kJ/mol, {off(su)} % high.  Good enough to rank routes, and useless for a heat of reaction: {off(su)} % of {f(su.hhv, 0)} is {f(guess("succinicAcid") - su.hhv, 0)} kJ, more than the whole heat of the ethanol fermentation.</Text>
      <Grid id="data" head={["substance", "heat of formation", "what can be said"]} rows={[
        ["glucose", "measured, crystal", "heats at 25 °C; no heat capacity of the solid, so no other temperature"],
        ["lactic and succinic acid", "measured, crystal", "heats at 25 °C by hand; no entropy, so no Gibbs energy"],
        ["ethanol, butanol, acetic acid, furfural, glycerol, alkanes", "gas value and heat of vaporization", "heats and Gibbs energies"],
        ["methyl oleate", "group estimate", "heats, with the error of the estimate"],
        ["cellulose, xylose, HMF, levulinic acid, triolein, lignin", "no measured value", "place on the map, electrons, carbon ceiling, hydrogen bill"]]} />
    </Card>
  );
}

// ---- section 9 -----------------------------------------------------------------------------------------

function ChoiceCard(): JSX.Element {
  const list = ["ethanol", "butanol", "methane", "hexaneAlone", "hexaneBought"].map(route), x = route("hexaneBought"), e = route("ethanol");
  return (
    <Card id="choice" title="Example 9. One kilogram of sugar, five fuels" marks={<>{runMark(HEATS)}{pageMark("grams, carbon and energy at complete conversion")}</>}>
      <Grid id="choice" head={["fuel", "product, g", "carbon kept, %", "energy of the product, MJ", "energy yield on sugar and hydrogen, %", "hydrogen bought, g", "energy of that hydrogen, MJ"]}
        rows={list.map((r) => [r.label, f(gramsPerKg(r), 0), pct(carbonYield(r), 0), f(megajoules(r)), pct(energyYield(r)), f(hydrogenPerKg(r), 0), f(hydrogenEnergy(r))])} />
      <Text size="sm">Ethanol and the hexane made with bought hydrogen weigh almost the same, {f(gramsPerKg(e), 0)} and {f(gramsPerKg(x), 0)} g.  The hexane holds {f(megajoules(x) - megajoules(e))} MJ more.  But {f(hydrogenEnergy(x))} MJ were bought to get them, so {f(hydrogenEnergy(x) - megajoules(x) + megajoules(e))} MJ went into heat along the way.  The hydrogen bought is a way to keep carbon.  It is no way to make energy.</Text>
      <Text size="sm">The mass of a fuel tank tells another story.  A kilogram of the ethanol holds {f(perKg(ETH))} MJ and a kilogram of the hexane {f(perKg(HEX))}.  An airplane pays for that difference, and a stationary engine does not.</Text>
    </Card>
  );
}

// ---- the problems ----------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const p = route("propane"), b = route("butanol"), h = at(1000, 6, true), GL = sp("glycerol"), PR = sp("propane"), BU = sp("nButanol");
  const list: { id: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: "Biodiesel plants have glycerol, C₃H₈O₃, left over.  It can be turned into propane, C₃H₈.  Count the electrons of both.  How much of the carbon can stay without bought hydrogen?  How much hydrogen keeps all of it, in grams per kilogram of glycerol, and what is then the energy yield on glycerol and hydrogen?",
      a: <>Glycerol: 12 + 8 − 6 = {el("glycerol")}, or {f(perCarbon("glycerol"), 2)} per carbon.  Propane: 12 + 8 = {el("propane")}, or {f(perCarbon("propane"), 2)}.  The ceiling is {el("glycerol")}/{el("propane")} = {pct(ceiling("glycerol", "propane"), 0)} %.  To keep all the carbon, {el("propane") - el("glycerol")} more electrons are needed, which is 3 H₂: {equation("glycerolPropane")}.  That is 3 × {f(H2.M, 3)}/{f(GL.M)} = {f(hydrogenPerKg(p))} g per kilogram.
        The energy yield is {f(PR.hhv, 0)}/({f(GL.hhv, 0)} + 3 × {f(H2.hhv, 1)}) = {pct(energyYield(p))} %, and {f(-dH("glycerolPropane"), 0)} kJ per mole leave as heat, pure species at 25 °C.</> },
    { id: "p2", q: "Some bacteria make butanol from sugar: C₆H₁₂O₆ → C₄H₁₀O + 2 CO₂ + H₂O.  Check the electrons.  Find the yields of mass, carbon and energy.  Why is the carbon yield the same as for ethanol?",
      a: <>Butanol has 16 + 10 − 2 = {el("nButanol")} electrons, all those of the glucose.  Mass: {f(BU.M)}/{f(G.M)} = {pct(massYield(b))} %.  Carbon: 4/6 = {pct(carbonYield(b))} %.  Energy: {f(BU.hhv, 0)}/{f(G.hhv, 0)} = {pct(energyYield(b))} %.  Butanol and ethanol both have six electrons per carbon, so both have the ceiling 4/6.  Butanol weighs less because part of the oxygen left as water, and its {f(perKg(BU))} MJ/kg are more than the {f(perKg(ETH))} of ethanol.</> },
    { id: "p3", q: "Place sorbitol, C₆H₁₄O₆, and levulinic acid, C₅H₈O₃, on the map.  Which arrow joins glucose to sorbitol?  Levulinic acid is made from HMF, C₆H₆O₃, by adding water.  Why is it not on the water line?",
      a: <>Sorbitol stands at (1, {f(point("sorbitol").y, 2)}), straight above glucose: one hydrogen came in.  Its degree of reduction is {el("sorbitol")}/6 = {f(perCarbon("sorbitol"), 2)}.  Levulinic acid stands at ({f(point("levulinicAcid").x)}, {f(point("levulinicAcid").y)}) with {el("levulinicAcid")}/5 = {f(perCarbon("levulinicAcid"))}, above the four of the sugar.  A sixth carbon atom has left with little to give: C₆H₆O₃ + 2 H₂O → C₅H₈O₃ + CH₂O₂.
        The formic acid takes {el("formicAcid")} electrons, and {el("levulinicAcid")} + {el("formicAcid")} = {el("hydroxymethylfurfural")}, those of HMF.</> },
    { id: "p4", q: `At 1000 K and 1 bar the atoms of one glucose with 6 of water give ${g(h.H2, 4)} mol of hydrogen, ${g(h.CO, 4)} of CO and ${g(h.CH4, 3)} of methane.  Compare the heating value of this gas with that of the sugar.  Where does the difference come from?  How much hydrogen is there after all the CO and all the methane have reacted with water?`,
      a: <>{g(h.H2, 4)} × {f(H2.hhv, 1)} + {g(h.CO, 4)} × {f(sp("CO").hhv, 1)} + {g(h.CH4, 3)} × {f(sp("CH4").hhv, 1)} = {f(gasEnergy(h) * G.hhv, 0)} kJ, or {pct(gasEnergy(h), 0)} % of the sugar.  Nothing was created.  Gasification takes heat, and the gas carries it: {equation("glucoseGasification")} alone takes {f(dH("glucoseGasification"), 0)} kJ, pure species at 25 °C.
        Each CO gives one more hydrogen and each methane four: {g(h.H2, 4)} + {g(h.CO, 4)} + 4 × {g(h.CH4, 3)} = {f(hydrogenPotential(h), 1)} mol.  It is the limit of 12 again, because no electron has been lost.</> },
  ];
  return (
    <Card id="problems" title="Four problems, each with its solution" marks={<>{runMark(HEATS)}{pageMark("each solution shows its working")}</>}>
      {list.map((q, i) => (
        <Box key={q.id} data-problem={q.id}>
          <Text size="sm"><b>{i + 1}.</b> {q.q}</Text>
          <details><summary style={{ cursor: "pointer" }}><Text span size="sm">Worked solution</Text></summary><Text size="sm" mt={4}>{q.a}</Text></details>
        </Box>
      ))}
    </Card>
  );
}

// ---- the chapter -----------------------------------------------------------------------------------------

const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
const section = (id: string, n: number, ...after: Piece[]): LessonBlock => ({ id, title: BIOREFINERY_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function BiorefineryReactionsTool(): JSX.Element {
  const e = route("ethanol"), x = route("hexaneBought");
  const doc: LessonDoc = {
    form: "handbook",
    title: BIOREFINERY_TITLE,
    question: BIOREFINERY_OPENING,
    openingNumber: (
      <Text component="div" size="sm" data-opening-number="">
        One kilogram of glucose can become {g(gramsPerKg(e))} g of ethanol with {pct(carbonYield(e), 0)} % of the carbon and {pct(energyYield(e), 0)} % of the energy.  Or it becomes {g(gramsPerKg(x))} g of hexane with all the carbon, once {f(hydrogenPerKg(x), 0)} g of hydrogen are bought. {runMark(HEATS)}{pageMark("atoms counted in the formulas, complete conversion")}
      </Text>
    ),
    steps: BIOREFINERY_STEPS, quiz: BIOREFINERY_QUIZ, limits: BIOREFINERY_LIMITS, predictions: [],
    blocks: [
      section("oxygen", 1, bench(<OxygenCard />)),
      section("exits", 2, bench(<ExitsCard />)),
      section("electrons", 3, bench(<ElectronsCard />)),
      section("yields", 4, bench(<YieldsCard />)),
      section("ceiling", 5, bench(<CeilingCard />)),
      section("hydrogen", 6, bench(<HydrogenCard />)),
      section("equilibrium", 7, bench(<EquilibriumCard />)),
      section("data", 8, bench(<DataCard />)),
      section("choice", 9, bench(<ChoiceCard />)),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="biorefinery-reactions" doc={doc} />;
}

export default BiorefineryReactionsTool;
