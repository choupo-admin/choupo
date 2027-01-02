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
  HeatOfReactionTool -- the chapter "Heat of reaction: computed, measured, and
  the cooling it sets" (tool id `heat-of-reaction`; BACKLOG C288), handbook
  form.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Heats of reaction, enthalpies
  of formation, duties, temperatures and the comparison with a declared heat
  are native runs stored in heatOfReactionTable.json.  Values from a paper are
  quoted as the shipped cases quote them.  The corrected duty is page
  arithmetic, labelled so: the engine does not apply a declared heat.  Both
  controls choose a stored row.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Stack, Table, Text, Title } from "@mantine/core";

import {
  ACID_BOILING, BATCH, COLD, CP, DECLARED, DECLARED_KNOB, DUTY, ESTER, ESTER_CHECK, ESTER_SIZE, ESTER_SPREAD, EXTENT, FAIL, FAILURE, GAS, GLYCOL, HYDRATION, HYDRATION_CHECK, HYDRATION_GAS,
  HYDRATION_SPREAD, LIQ, NEUTRAL, OXIDE, PARKER, RATE_LAW, SHIFTED, SHIFT_KNOB, STATED, STATED_K, T25, TANK, corrected, f, heat, heatFromRatio, hess, kWperKmolh, ratioK, species,
} from "./heatOfReactionFacts.js";
import {
  CalorimeterFigure, ColumnsFigure, DeclaredFigure, FailureFigure, LadderFigure, PhaseFigure, ReactorsFigure, RoutesFigure, ShiftFigure, TemperatureFigure,
} from "./heatOfReactionFigures.js";
import { HEAT_LIMITS, HEAT_OPENING, HEAT_STEPS, HEAT_TITLE } from "./heatOfReactionLesson.js";
import { HEAT_QUIZ } from "./heatOfReactionQuiz.js";
import { KnobSlider } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const engine = (id: string, note: string): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: id, commit: "stored results" }} note={note} />;
const runMark = (note: string): JSX.Element => engine("bin/curate/c288_reaction_heat_rows.py", note);
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const refMark = (note: string): JSX.Element => <OriginMark of="reference" note={note} />;
const paper = "Pöpken, Götze and Gmehling (2000)";
const pc = (v: number, d = 0): string => `${f(100 * v, d)} %`;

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

// ---- sections 1 to 3 ---------------------------------------------------------------------------------

function RoutesCard(): JSX.Element {
  return (
    <Card id="routes" title="Example 1. Methyl acetate by four routes"
      marks={<>{runMark("heat of the esterification at 298.15 K with every substance a gas and with every substance a liquid (reactionGibbs)")}{refMark(`the slope of the equilibrium constant and the two activation energies: ${paper}, as stated in the cases column05_reactive_methylacetate and cstr07_lhhw_methylAcetate`)}{pageMark("activation energy forward less reverse")}</>}>
      <RoutesFigure />
      <Text size="sm">The tables give {f(GAS, 2)} kJ/mol for the gases and {f(LIQ, 2)} for the liquids.  The equilibrium constant, {STATED_K} at {T25} K, falls with temperature as a heat of {f(STATED, 2)} kJ/mol requires.  The rate law was fitted with
        activation energies of {f(RATE_LAW.Ea, 2)} and {f(RATE_LAW.EaRev, 2)} kJ/mol, and {f(RATE_LAW.Ea, 2)} − {f(RATE_LAW.EaRev, 2)} = {f(RATE_LAW.heat, 2)}.  The same paper thus carries two values, one from each fit.</Text>
    </Card>
  );
}

function LadderCard(): JSX.Element {
  const [o, w, e] = GLYCOL, re = o.s.liquid + w.s.liquid;
  return (
    <Card id="ladder" title="Example 2. Ethylene glycol from three numbers"
      marks={<>{runMark("enthalpies of formation of the three liquids and the heat of the reaction at 298.15 K (reactionGibbs)")}{pageMark("product less reactants")}</>}>
      <LadderFigure />
      <Text size="sm">The reactants stand at {f(o.s.liquid, 2)} + ({f(w.s.liquid, 2)}) = {f(re, 2)} kJ/mol and the product at {f(e.s.liquid, 2)}.  By hand, {f(e.s.liquid, 2)} − ({f(re, 2)}) = {f(e.s.liquid - re, 2)} kJ/mol.  The engine gives {f(HYDRATION, 2)}.</Text>
    </Card>
  );
}

function PhaseCard(): JSX.Element {
  const [m, a, e, w] = ESTER, sum = hess(ESTER, (s) => s.latent);
  return (
    <Card id="phase" title="Example 3. From the gases to the liquids"
      marks={<>{runMark("enthalpy of formation of each substance as an ideal gas and as a liquid at 298.15 K; the two heats of reaction; the hydration of ethylene oxide in both phases")}{pageMark("gas less liquid, products less reactants")}</>}>
      <PhaseFigure />
      <Text size="sm">The products lose {f(e.s.latent, 2)} + {f(w.s.latent, 2)} and the reactants {f(m.s.latent, 2)} + {f(a.s.latent, 2)}, so the sum is {f(sum, 2)} kJ/mol.  By hand, {f(GAS, 2)} − ({f(sum, 2)}) = {f(GAS - sum, 2)} kJ/mol.  The engine gives {f(LIQ, 2)}.</Text>
      <Text size="sm">Acetic acid boils with a heat of only {f(ACID_BOILING, 1)} kJ/mol, because its vapor is largely pairs.  Used in the sum in place of {f(a.s.latent, 1)}, it would move the heat of reaction by {f(a.s.latent - ACID_BOILING, 0)} kJ/mol, more than six times its size.  For the
        hydration of ethylene oxide the phases matter little: {f(HYDRATION_GAS, 1)} for the gases and {f(HYDRATION, 1)} for the liquids.</Text>
    </Card>
  );
}

// ---- sections 4 to 6 -----------------------------------------------------------------------------------

function TemperatureCard(): JSX.Element {
  const hot = heat("liquid", "methylAcetate", 333.15), g0 = HYDRATION, g1 = heat("liquid", "glycol", 333.15);
  return (
    <Card id="temperature" title="Example 4. From 298 K to the reactor at 333 K"
      marks={<>{runMark("heat of the esterification and of the hydration in the liquid at eight temperatures (reactionGibbs)")}{pageMark("difference divided by 35 K; ratio to the uncertainty of Example 5")}</>}>
      <TemperatureFigure />
      <Text size="sm">Between {T25} and 333.15 K the esterification goes from {f(LIQ, 2)} to {f(hot, 2)} kJ/mol, or {f((hot - LIQ) / 35, 3)} kJ/mol for each kelvin.  The change is {pc((hot - LIQ) / -LIQ)} of the heat, and {pc((hot - LIQ) / ESTER_SPREAD)} of the uncertainty of its level.  The hydration
        moves from {f(g0, 1)} to {f(g1, 1)}, {pc((g1 - g0) / g0, 1)}.</Text>
    </Card>
  );
}

function DifferenceCard(): JSX.Element {
  const [raw, setShift] = useState<number>(SHIFT_KNOB.def), shift = Math.round(Math.min(SHIFT_KNOB.max, Math.max(SHIFT_KNOB.min, raw)));
  const u = (id: string): string => f(species(id).tolerance!, 2), up = SHIFTED.find((r) => r.shift === 5)!, down = SHIFTED.find((r) => r.shift === -5)!;
  return (
    <Card id="difference" title="Example 5. How well do the tables know this heat?"
      marks={<>{runMark("enthalpies of formation; eleven copies of the record of methyl acetate, each with its enthalpy of formation moved, and the stirred tank run on each")}{refMark("tolerances and second values as written on the component records")}{pageMark("root of the sum of squares")}</>}>
      <ColumnsFigure />
      <Text size="sm">The four enthalpies add up to {f(ESTER_SIZE, 0)} kJ/mol in size and the heat is {f(-LIQ, 1)}, three parts in a thousand.  The records state tolerances of {u("methanol")} for methanol, {u("methylAcetate")} for methyl acetate and {u("water")} for water.  By hand,
        √({u("methanol")}² + {u("methylAcetate")}² + {u("water")}²) = {f(ESTER_SPREAD, 2)} kJ/mol, more than the heat itself.  Acetic acid states none.</Text>
      <Text size="sm">Each record also carries a second value of the enthalpy of formation of the liquid.  With those of methanol, methyl acetate and water the sum becomes {f(ESTER_CHECK, 2)} kJ/mol, almost twice the first.  For the hydration the second values give {f(HYDRATION_CHECK, 2)} ± {f(HYDRATION_SPREAD, 2)} against {f(HYDRATION, 2)}: the
        same kind of error, and nobody would notice it.</Text>
      <Box w={320} maw="100%"><KnobSlider knob={SHIFT_KNOB} value={raw} used={shift} onChange={setShift} showWhy /></Box>
      <ShiftFigure shift={shift} />
      <Text size="sm">An error of −5 kJ/mol in one substance out of four makes the heat {f(down.dH, 2)} kJ/mol.  An error of +5 makes it {f(up.dH, 2)}, and the same reactor would ask for a heater: its duty goes from {f(down.Q, 3)} to {f(up.Q, 3)} kW, while the conversion does not move.</Text>
    </Card>
  );
}

function MeasureCard(): JSX.Element {
  const r = ratioK(STATED, T25, 333.15), n = NEUTRAL[0]!;
  return (
    <Card id="measure" title="Example 6. Two measurements, one on paper and one in a run"
      marks={<>{engine(BATCH.case, "the batch as shipped: heat given to the jacket and moles of ester against time")}{engine("steady/flowsheets/neutralisation01_hcl_naoh_heat", "the case as shipped; rows of the chapter Calorimetry")}{refMark(`equilibrium constant and its slope: ${paper}, as stated in column05_reactive_methylacetate; heat of ionization of water: Parker (1965), p. 1`)}{pageMark("heat over moles; ratio of two equilibrium constants")}</>}>
      <CalorimeterFigure />
      <Text size="sm">The batch gives {f(-BATCH.heat, 3)} kJ to its jacket in one hour and makes {f(BATCH.moles, 3)} mol of ester.  By hand, −{f(-BATCH.heat, 3)}/{f(BATCH.moles, 3)} = {f(BATCH.heat / BATCH.moles, 3)} kJ/mol, and the engine's own value at 333.15 K is {f(heat("liquid", "methylAcetate", 333.15), 3)}.  The two must agree, since the run
        took its heat from the same enthalpies.  It shows how the measurement works and is no evidence for the number.  In a laboratory the heat comes from the vessel, and the division is the same.</Text>
      <Text size="sm">The slope is harder.  With {f(STATED, 2)} kJ/mol the equilibrium constant falls from {STATED_K} at {T25} K to {f(STATED_K * r, 1)} at 333.15 K, a ratio of {f(r, 3)}.  An error of 5 % in that ratio would turn the heat into {f(heatFromRatio(r * 1.05, T25, 333.15), 1)} or {f(heatFromRatio(r * 0.95, T25, 333.15), 1)} kJ/mol.</Text>
      <Text size="sm">One heat in this chapter can be held against a calorimeter: a strong acid with a strong base.  The engine gives {f(-n.heat, 2)} kJ/mol and the measured value is {f(-PARKER, 2)}, a difference of {pc(n.heat / PARKER - 1, 2)}.</Text>
    </Card>
  );
}

// ---- sections 7 to 9 ----------------------------------------------------------------------------------------

function ReactorsCard(): JSX.Element {
  const a = BATCH.adiabatic, h = DUTY / EXTENT;
  return (
    <Card id="reactors" title="Example 7. A duty and a rise of temperature"
      marks={<>{engine(TANK.case, "the stirred tank as shipped: extent of reaction and duty")}{engine(a.case, "the insulated batch as shipped: final temperature and moles of ethyl acetate")}{runMark("liquid heat capacities at 320 K; heat of the reaction to ethyl acetate at 320 K")}{pageMark("extent times heat; heat over heat capacity")}</>}>
      <ReactorsFigure />
      <Text size="sm">In the tank {f(EXTENT, 5)} mol react each second at 333.15 K, where the heat of reaction is {f(h, 3)} kJ/mol.  By hand, {f(EXTENT, 5)} × ({f(h, 3)}) = {f(EXTENT * h, 4)} kW; the engine reports {f(DUTY, 4)}.</Text>
      <Text size="sm">The insulated batch makes ethyl acetate from ethanol, with a heat of {f(COLD.dH, 2)} kJ/mol at {f(a.T0, 0)} K.  In {f(a.t / 60, 0)} minutes {f(a.moles, 2)} mol react and release {f(COLD.released, 2)} kJ.  The liquid then holds {f(COLD.left, 2)} mol of each reactant and {f(a.moles, 2)} of each product, so its heat
        capacity is {f(COLD.left, 2)} × ({f(CP.ethanol, 1)} + {f(CP.aceticAcid, 1)}) + {f(a.moles, 2)} × ({f(CP.ethylAcetate, 1)} + {f(CP.water, 1)}) = {f(1000 * COLD.C, 0)} J/K.  By hand the rise is {f(COLD.released, 2)}/{f(COLD.C, 3)} = {f(COLD.rise, 2)} K; the engine goes from {f(a.T0, 0)} to {f(a.T, 2)} K, a rise of {f(a.T - a.T0, 2)}.</Text>
    </Card>
  );
}

function DeclaredCard(): JSX.Element {
  const [raw, setValue] = useState<number>(DECLARED_KNOB.def), value = Math.round(Math.min(DECLARED_KNOB.max, Math.max(DECLARED_KNOB.min, raw))), at = DECLARED.find((r) => r.declared === value)!;
  const s = TANK.stated, w = TANK.stated318, q = corrected(s.difference), q318 = corrected(w.difference);
  return (
    <Card id="declared" title="Example 8. The tank with a declared heat"
      marks={<>{engine(TANK.case, "copies of the case with a heatOfReaction block: declared value, value from the enthalpies of formation, difference, duty")}{refMark(`the declared value: ${paper}, as stated in column05_reactive_methylacetate`)}{pageMark("corrected duty = duty + extent × difference; the engine does not compute it")}</>}>
      <Text size="sm">The value from the slope of the equilibrium constant is declared for the tank of Example 7, at {T25} K and in the liquid.  The engine answers with three numbers and leaves its duty where it was.</Text>
      <Grid id="declared" head={["kJ/mol", "placed at 298.15 K", "placed at 318 K"]}
        rows={[["declared", f(s.declared, 2), f(w.declared, 2)], ["from the enthalpies of formation", f(s.formation, 3), f(w.formation, 3)], ["difference", f(s.difference, 3), f(w.difference, 3)],
          ["duty reported, kW", f(s.Q, 4), f(w.Q, 4)], ["duty corrected on this page, kW", f(q, 4), f(q318, 4)]]} />
      <Text size="sm">By hand, with the value placed at {T25} K: {f(DUTY, 4)} + {f(EXTENT, 5)} × ({f(s.difference, 3)}) = {f(q, 4)} kW, {pc(q / DUTY - 1)} more cooling than the engine reports.  The same value placed at 318 K gives {f(q318, 4)} kW.  Twenty kelvin in the label of a measurement are worth {pc((q318 - q) / DUTY)} of
        the duty, which is why the temperature is required.</Text>
      <Box w={320} maw="100%"><KnobSlider knob={DECLARED_KNOB} value={raw} used={value} onChange={setValue} showWhy /></Box>
      <DeclaredFigure value={value} />
      <Text size="sm">With {f(value, 0)} kJ/mol declared, the engine prints {f(at.formation, 3)} from the enthalpies of formation and a difference of {f(at.difference, 3)}.  The correction on this page is {f(EXTENT, 5)} × ({f(at.difference, 3)}) = {f(EXTENT * at.difference, 4)} kW, and the duty becomes {f(corrected(at.difference), 4)} kW.</Text>
      <Text size="sm">In a copy of the tank set to run with insulated walls the same declaration stops the run.  The message names both values and offers two ways out: remove the block, or run the reactor at one temperature.</Text>
    </Card>
  );
}

function ErrorCard(): JSX.Element {
  const dh = 3, row = (name: string, h: number, u: number): string[] => [name, `${f(h, 1)} ± ${f(u, 1)}`, f(-kWperKmolh(h), 2), pc(dh / -h)], b = FAIL.base, left = FAIL.left;
  return (
    <Card id="error" title="Example 9. Three reactions, and one batch without cooling"
      marks={<>{runMark("heats of the esterification and of the hydration at 298.15 K; an insulated batch asked for the hydration of propylene oxide")}{engine(FAILURE.case, "nine copies, with the enthalpy of formation of the product moved so that the heat of reaction changes by −20 to +20 %")}{engine(OXIDE.case, "the case as shipped: temperature of complete conversion")}{refMark("measured rises: Furusawa, Nishimura and Miyauchi (1969), as stated in the case")}{engine("props/thermo/bubble01_reaction_mass_boiling_point", "boiling point of the liquid at the moment of the failure")}{pageMark("1 kJ/mol over 1 kmol/h = 1/3.6 kW; heat over heat capacity")}</>}>
      <Grid id="sizes" head={["reaction, liquid", "heat of reaction, kJ/mol", "cooling for 1 kmol/h, kW", "an error of 3 kJ/mol, as part of it"]}
        rows={[row("methyl acetate from methanol", LIQ, ESTER_SPREAD), row("ethylene glycol from the oxide", HYDRATION, HYDRATION_SPREAD), ["1,2-propanediol from the oxide", "the engine refuses", "\u2014", "\u2014"]]} />
      <Text size="sm">An error of 3 kJ/mol over 1 kmol/h is {f(kWperKmolh(dh), 2)} kW in every row.  It is {pc(dh / -LIQ)} of one duty and {pc(dh / -HYDRATION)} of the other.  For 1,2-propanediol the run stops: the enthalpy of formation is known for the gas, and the record lacks the boiling point and the heat of vaporization that would carry it to the liquid.  With no declared
        heat and no computed one, the final temperature of an insulated batch cannot be found.</Text>
      <Text size="sm">A shipped reactor for this reaction carries its own record, with the enthalpy of formation of the liquid measured by combustion.  It gets a number: at complete conversion and with no heat lost, the feed at {f(OXIDE.feed, 1)} K would reach {f(OXIDE.ceiling, 1)} K, a rise of {f(OXIDE.rise, 1)} K.  The authors who
        ran this reactor measured {f(OXIDE.vessel, 1)} K in an insulated vessel and {f(OXIDE.running, 1)} K in the reactor itself.  The computed heat is {pc(OXIDE.rise / OXIDE.running - 1)} to {pc(OXIDE.rise / OXIDE.vessel - 1)} larger than the measured one, although the measured enthalpy of formation of the glycol is known to one percent.  Mixing is a likely part of the reason: the
        engine takes the liquid as ideal, and the heats of dissolving oxide and glycol in water are left out.</Text>
      <FailureFigure />
      <Text size="sm">A batch holds 5 mol of each reactant at {f(FAIL.T0, 0)} K.  After ten minutes its cooling fails.  By then the jacket has removed {f(b.removed, 1)} kJ, so {f(b.removed, 1)}/{f(-b.heat, 0)} = {f(FAIL.converted, 2)} mol have reacted and {f(left, 2)} mol are left.  Their {f(left * -b.heat, 1)} kJ stay in the liquid, whose
        heat capacity is {FAILURE.charge.map((c) => `${c.moles} × ${c.cp}`).join(" + ")} = {f(1000 * FAIL.C, 0)} J/K, the two reactants and the solvent.  By hand the rise is {f(left * -b.heat, 1)}/{f(FAIL.C, 2)} = {f(FAIL.hand, 1)} K, to {f(FAIL.T0 + FAIL.hand, 1)} K; the engine gives {f(b.T, 1)} K.
        The liquid boils at {f(FAILURE.boiling, 1)} K, {f(FAILURE.boiling - b.T, 1)} K above.  The rise grows in proportion to the heat, so the limit is reached with a heat {f(FAIL.limit, 3)} times larger.  An error of {pc(FAIL.limit - 1, 1)}, or {f(-b.heat * (FAIL.limit - 1), 1)} kJ/mol, separates a vessel that gets hot from one that boils.</Text>
      <Text size="sm">The case fixes 60 kJ/mol by definition.  For a real reaction with a heat of that size, an uncertainty of 5 kJ/mol from the tables would be {pc(5 / 60)}, and the calculation could not tell on which side of the limit the reactor would end.</Text>
    </Card>
  );
}

// ---- the problems --------------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const e = species("ethanol"), a = species("aceticAcid"), p = species("ethylAcetate"), w = species("water"), dH = p.liquid + w.liquid - e.liquid - a.liquid;
  const u = Math.sqrt(e.tolerance! ** 2 + p.tolerance! ** 2 + w.tolerance! ** 2), u2 = Math.sqrt(u * u + 0.25), M = 74.08, n = 5000 / M;
  const gentle = FAILURE.rows.find((q) => q.factor === 1.1)!;
  const list: { id: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: `Ethanol and acetic acid form ethyl acetate and water, all liquid.  The enthalpies of formation at 298.15 K are ${f(e.liquid, 2)}, ${f(a.liquid, 2)}, ${f(p.liquid, 2)} and ${f(w.liquid, 2)} kJ/mol.  Find the heat of reaction.`,
      a: <>Products: {f(p.liquid, 2)} + ({f(w.liquid, 2)}) = {f(p.liquid + w.liquid, 2)}.  Reactants: {f(e.liquid, 2)} + ({f(a.liquid, 2)}) = {f(e.liquid + a.liquid, 2)}.  The difference is {f(dH, 2)} kJ/mol, and the engine gives {f(heat("liquid", "ethylAcetate", T25), 2)}.  The reaction gives off heat, a little less than its neighbor with methanol.</> },
    { id: "p2", q: `The records of Problem 1 state tolerances of ${f(e.tolerance!, 2)} kJ/mol for ethanol, ${f(p.tolerance!, 2)} for ethyl acetate and ${f(w.tolerance!, 2)} for water, and none for acetic acid.  How uncertain is the heat, and what changes if acetic acid is known to 0.5 kJ/mol?`,
      a: <>The three stated ones give √({f(e.tolerance!, 2)}² + {f(p.tolerance!, 2)}² + {f(w.tolerance!, 2)}²) = {f(u, 2)} kJ/mol.  With 0.5 for acetic acid the root becomes {f(u2, 2)}.  Either way the heat of {f(dH, 1)} kJ/mol is known to about one third of its size.  Its sign is safe, which could not be said of methyl acetate.</> },
    { id: "p3", q: `A reactor makes 5 t/h of methyl acetate (molar mass ${M} g/mol) in the liquid.  The heat of reaction was taken as ${f(LIQ, 1)} kJ/mol and turns out to be 3 kJ/mol larger in size.  Find the cooling that was planned and the cooling that is needed.`,
      a: <>5000/{M} = {f(n, 1)} kmol/h react.  Planned: {f(n, 1)} × {f(-LIQ, 1)}/3.6 = {f(n * -LIQ / 3.6, 0)} kW.  The error adds {f(n, 1)} × 3/3.6 = {f(n * 3 / 3.6, 0)} kW, and {f(n * (3 - LIQ) / 3.6, 0)} kW are needed.  Both are small for a plant of this size, and the cooler must still be {pc(3 / -LIQ)} larger.</> },
    { id: "p4", q: `The batch of Example 9 loses its cooling at the same moment, and a measurement has shown that the heat of reaction is 10 % larger than believed.  Find the final temperature and compare it with the boiling point.`,
      a: <>The moles left are the same and the rise is proportional to the heat: {f(FAIL.rise, 2)} × 1.10 = {f(FAIL.rise * 1.1, 2)} K, so the liquid would reach {f(FAIL.T0, 0)} + {f(FAIL.rise * 1.1, 2)} = {f(FAIL.T0 + FAIL.rise * 1.1, 1)} K.  The engine gives {f(gentle.T, 1)}.  That is {f(gentle.T - FAILURE.boiling, 1)} K above the boiling point.  In an open vessel the liquid would boil before it got there, and the vapor needs a way out.</> },
  ];
  return (
    <Card id="problems" title="Four problems, each with its solution" marks={<>{runMark("enthalpies of formation, heats of reaction and the cooling failure with the heat 10 % larger")}{pageMark("each solution shows its working")}</>}>
      {list.map((q, i) => (
        <Box key={q.id} data-problem={q.id}>
          <Text size="sm"><b>{i + 1}.</b> {q.q}</Text>
          <details><summary style={{ cursor: "pointer" }}><Text span size="sm">Worked solution</Text></summary><Text size="sm" mt={4}>{q.a}</Text></details>
        </Box>
      ))}
    </Card>
  );
}

// ---- the chapter ----------------------------------------------------------------------------------------------

const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
  ({ id, title: HEAT_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function HeatOfReactionTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: HEAT_TITLE,
    question: HEAT_OPENING,
    openingNumber: (
      <Text size="sm" data-opening-number="">
        For one reaction in the liquid, methanol with acetic acid, three routes give {f(LIQ, 2)}, {f(STATED, 2)} and {f(RATE_LAW.heat, 2)} kJ/mol.  The tables alone allow an error of {f(ESTER_SPREAD, 1)}. {runMark("heat of the esterification in the liquid at 298.15 K")}{refMark(`${paper}, as stated in two shipped cases`)}{pageMark("activation energy forward less reverse; root of the sum of squares of the tolerances")}
      </Text>
    ),
    steps: HEAT_STEPS, quiz: HEAT_QUIZ, limits: HEAT_LIMITS, predictions: [],
    blocks: [
      section("routes", 1, bench(<RoutesCard />)),
      section("formation", 2, bench(<LadderCard />)),
      section("phase", 3, bench(<PhaseCard />)),
      section("temperature", 4, bench(<TemperatureCard />)),
      section("difference", 5, bench(<DifferenceCard />)),
      section("measurement", 6, bench(<MeasureCard />)),
      section("reactors", 7, bench(<ReactorsCard />)),
      section("declared", 8, bench(<DeclaredCard />)),
      section("error", 9, bench(<ErrorCard />)),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="heat-of-reaction" doc={doc} />;
}

export default HeatOfReactionTool;
