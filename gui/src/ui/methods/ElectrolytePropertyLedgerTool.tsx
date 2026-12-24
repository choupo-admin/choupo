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
  ElectrolytePropertyLedgerTool -- the chapter "From one function to an
  equipment: the property ledger of a brine" (tool id
  `electrolyte-property-ledger`; BACKLOG C1050, part 2), handbook form.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Activities, heats, the heater,
  the boiling points, the flash and the mixer are native runs on the set
  Thomsen1996, stored in electrolytePropertyLedgerTable.json with the tracked
  records they are read beside.  Measured values are quoted with their source.
  Sums, differences and ratios are page arithmetic in
  electrolytePropertyLedgerFacts.ts.  The control chooses a stored row.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Code, Stack, Table, Text, Title } from "@mantine/core";

import {
  AREA, BLEND, BOILING, CP_E, DUTY, ELSEWHERE, GAMMA_WATER, GAMMA_X, HALITE, HEATER, H_SALT_RUN, K_SP, LEDGER, L_50, L_EVAPORATOR, L_PPM, L_STATE, MIXER, M_KNOB, N_WATER, PAIRS, PI, PI_IDEAL, PI_MEASURED, R,
  RISE, RISE_3, RISE_6, SALT, SATURATED, SIZE, STATE, STOPS, STRONG, STRONG_CUT, S_DILUTE, S_E, S_SALT, S_SALT_RUN, TO_3, TO_6, TS_E, T_ZERO, X_W, areaFor, f, idealAw, ionProduct, measuredAt, measuredHeatAt,
  rowAt, signed,
} from "./electrolytePropertyLedgerFacts.js";
import { ChainFigure, DutyFigure, EntropyFigure, EquipmentFigure, HeatFigure, RangesFigure, RulersFigure } from "./electrolytePropertyLedgerFigures.js";
import { EPL_LIMITS, EPL_OPENING, EPL_STEPS, EPL_TITLE } from "./electrolytePropertyLedgerLesson.js";
import { EPL_QUIZ } from "./electrolytePropertyLedgerQuiz.js";
import { KnobSlider } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const recorded = (note: string): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: "bin/curate/c1050_ledger_rows.py", commit: "stored results" }} note={note} />;
const activityMark = recorded("ionActivity on the set Thomsen1996: γ±, φ, a_w and L per mole of salt");
const strongMark = <OriginMark of="engine" run={{ mode: "recorded", case: STRONG.case, commit: "stored results" }} note="the golden rows of the shipped heater: duty, outlet temperature, heat of the aqueous part" />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const refMark = (note: string): JSX.Element => <OriginMark of="reference" note={note} />;
const activityRef = refMark("tabulated activities at 25 °C: Thomsen (2009), Table 5.3");
const heatRef = refMark("measured heats of dilution at 25 °C: Parker (1965)");
const ionRef = refMark("enthalpy, entropy, heat capacity and volume of Na⁺ and Cl⁻ alone in water: the records data/standards/species/Na.dat and Cl.dat");
const solidRef = refMark("solubility product and measured solubility of NaCl at 25 °C: the record data/standards/components/NaCl.dat");
const pc = (v: number, d = 0): string => `${f(100 * v, d)} %`;
const celsius = (T: number, d = 1): string => f(T - 273.15, d);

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

/** The ledger as it stands at the end of section `n`: the rows just found are shaded, the rows to come keep only their names. */
function Ledger({ n }: { n: number }): JSX.Element {
  return (
    <Box data-ledger={n}>
      <Text size="sm" fw={700}>The ledger so far: 1 kg of water, 1 mol of NaCl, 25 °C</Text>
      <Box style={{ overflowX: "auto", maxWidth: "100%" }}>
        <Table withTableBorder withColumnBorders fz="xs">
          <Table.Thead><Table.Tr><Table.Th>quantity</Table.Th><Table.Th>how it comes out of Gᴱ</Table.Th><Table.Th>value</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {LEDGER.map((r) => {
              const known = r.section <= n;
              return (
                <Table.Tr key={r.id} data-row={r.id} data-known={known} style={r.section === n ? { background: "var(--mantine-color-violet-light)" } : undefined}>
                  <Table.Td c={known ? undefined : "dimmed"}><b>{r.symbol}</b>, {r.name}</Table.Td>
                  <Table.Td>{known ? r.from : ""}</Table.Td>
                  <Table.Td fw={r.section === n ? 700 : undefined}>{known ? r.value : ""}</Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

// ---- the examples -------------------------------------------------------------------------------------------

function StateCard(): JSX.Element {
  return (
    <Card id="state" title="Example 1. The brine, and the road ahead" marks={pageMark("1 kg of water over its molar mass")}>
      <ChainFigure />
      <Text size="sm">One kilogram of water is {f(N_WATER, 2)} mol.  The mole of salt adds 1 mol of Na⁺ and 1 mol of Cl⁻.  Every number of the ledger is for this amount, the brine that holds 1 kg of water.</Text>
      <Ledger n={1} />
    </Card>
  );
}

function RulersCard(): JSX.Element {
  const m = measuredAt(STATE.m);
  return (
    <Card id="rulers" title="Example 2. One brine on three rulers"
      marks={<>{activityMark}{activityRef}{pageMark("mole fraction of water with both ions counted; coefficient on the mole-fraction ruler = γ± over that fraction; ideal a_w from φ = 1")}</>}>
      <RulersFigure />
      <Text size="sm">Water is {f(X_W, 4)} of all the particles.  On the mole-fraction ruler the salt has a mean coefficient of {f(GAMMA_X, 4)}.  On the molality ruler it is {f(GAMMA_X, 4)} × {f(X_W, 4)} = {f(STATE.gamma, 4)}.  The brine is the same; the unit changed.</Text>
      <Text size="sm">The water activity is {f(X_W, 4)} × {f(GAMMA_WATER, 4)} = {f(STATE.aw, 4)}.  Ideal ions would give {f(idealAw(STATE.m), 4)}.  The two differ in the third decimal.  The osmotic coefficient says the same thing louder: {f(STATE.phi, 3)} in place of 1, so the lowering is {pc(1 - STATE.phi)} smaller than the ideal one.</Text>
      <Text size="sm">The tables give γ± = {f(m.gamma, 3)} and φ = {f(m.phi, 4)} for this brine.  The model is {pc(1 - STATE.gamma / m.gamma)} low in the first and {pc(1 - STATE.phi / m.phi)} low in the second.</Text>
      <Ledger n={2} />
    </Card>
  );
}

function RangesCard(): JSX.Element {
  const [raw, setM] = useState<number>(M_KNOB.def), row = rowAt(Math.min(M_KNOB.max, Math.max(M_KNOB.min, raw))), dense = rowAt(6), g = Math.log(STATE.gamma);
  return (
    <Card id="ranges" title="Example 3. Charges against size and neighbors"
      marks={<>{activityMark}{activityRef}{pageMark("charge part from the constants A and b of the set; the rest is ln γ± less that part; Gᴱ = R T ν m (ln γ± + 1 − φ)")}</>}>
      <Box w={320} maw="100%"><KnobSlider knob={M_KNOB} value={raw} onChange={setM} showWhy /></Box>
      <RangesFigure row={row} />
      <Text size="sm">At 1 mol/kg the charges give {f(STATE.charges, 3)} and the rest only {signed(STATE.rest, 3)}.  This does not mean that size and neighbors are absent there.  Their effects have opposite signs and happen to cancel.  At {f(dense.m, 0)} mol/kg the rest has grown to {signed(dense.rest, 3)}, almost as large as the
        {" "}{f(dense.charges, 3)} of the charges, and γ± is back near one.  A coefficient near one can therefore hide two large effects.</Text>
      <Text size="sm">Now the value of the function itself.  For the brine of the chapter Gᴱ = R T × 2 × [ln γ± + 1 − φ] = {f(R * STATE.T, 1)} × 2 × [{f(g, 4)} + {f(1 - STATE.phi, 4)}] = {f(STATE.gE, 0)} J.  It is negative: the ions lower the Gibbs energy of the brine by holding each other.</Text>
      <Ledger n={3} />
    </Card>
  );
}

function HeatCard(): JSX.Element {
  const b = BLEND;
  return (
    <Card id="heat" title="Example 4. A heat, a heat capacity, and a mixer that uses them"
      marks={<>{activityMark}{recorded("a flowsheet mixer held at 25 °C on the same set")}{heatRef}{pageMark("L = m × L per mole of salt; difference of two rows over 25 K; heat of the mixer = L out less L in")}</>}>
      <HeatFigure />
      <Text size="sm">At 25 °C the slope is L = {f(L_STATE, 0)} J per kg of water.  At {celsius(T_ZERO, 0)} °C it is zero, and at 50 °C it is {signed(L_50, 0)} J.  So this brine takes in heat when it is diluted cold and gives heat out when it is diluted warm.  The excess heat capacity is ({f(L_50, 0)} − ({f(L_STATE, 0)})) / 25 = {f(CP_E, 1)} J/K.</Text>
      <Text size="sm">The calorimeter gives {f(measuredHeatAt(STATE.m), 0)} J at 1 mol/kg, about half of the model&apos;s value.  The gap of {f(measuredHeatAt(STATE.m) - L_STATE, 0)} J would change the temperature of the brine by about {f((measuredHeatAt(STATE.m) - L_STATE) / 4180, 2)} K.  At 3 mol/kg the two agree within {pc(Math.abs(rowAt(3).Lphi / measuredHeatAt(3) - 1))}: {f(rowAt(3).Lphi, 0)} J/mol
        from the model and {f(measuredHeatAt(3), 0)} J/mol measured.</Text>
      <Text size="sm">Here is L at work.  A tank held at 25 °C blends two brines of {f(MIXER.a, 0)} and {f(MIXER.b, 1)} mol/kg, each with 1 kg of water.  The water and the ions keep their own enthalpies, since the temperature does not change.  Only L moves.  Before mixing the two brines hold {f(b.strong, 0)} and {signed(b.weak, 0)} J.  The blend, at {f(MIXER.out, 2)} mol/kg, holds
        {" "}{f(b.out, 0)} J.  The heat to supply is {f(b.out, 0)} − ({f(b.strong, 0)}) − {f(b.weak, 0)} = {f(b.heat, 0)} J.  The mixer of the engine returns {f(MIXER.Q * 1000, 0)} J.</Text>
      <Ledger n={4} />
    </Card>
  );
}

function EntropyCard(): JSX.Element {
  return (
    <Card id="entropy" title="Example 5. Little heat, much entropy"
      marks={<>{activityMark}{recorded("entropy of the brine and of pure water at the inlet of the heater of Example 6")}{ionRef}{pageMark("T Sᴱ = L − Gᴱ; entropy of the salt as the sum of three rows")}</>}>
      <EntropyFigure />
      <Text size="sm">T Sᴱ = {f(L_STATE, 0)} − ({f(STATE.gE, 0)}) = {f(TS_E, 0)} J, and Sᴱ = {f(TS_E, 0)} / {f(STATE.T, 2)} = {signed(S_E, 2)} J/K.  The entropy term makes {pc(TS_E / -STATE.gE)} of Gᴱ.</Text>
      <Text size="sm">A run confirms it.  In a flowsheet the salt raises the entropy of the liquid by {f(S_SALT_RUN, 1)} J/K per kg of water.  The two ions alone in water bring {f(SALT.s)}, ideal dilution brings {f(S_DILUTE, 1)}, and Sᴱ brings {f(S_E, 1)}.  The sum is {f(S_SALT, 1)} J/K.</Text>
      <Ledger n={5} />
    </Card>
  );
}

function DutyCard(): JSX.Element {
  const d = DUTY;
  return (
    <Card id="duty" title="Example 6. The duty of a heater, cut into its rows"
      marks={<>{recorded("a flowsheet heater on the set, from 25 to 50 °C at 1 bar, with the brine and with pure water")}{activityMark}{ionRef}{pageMark("ions: heat capacity × 25 K; model: L at 50 °C less L at 25 °C")}</>}>
      <Grid id="elsewhere" head={["from elsewhere", "where", "value at 25 °C, per kg of water", "enters"]}
        rows={ELSEWHERE.map((r) => [`${r.symbol}, ${r.name}`, r.from, r.value, r.enters])} />
      <Text size="sm">First the size of things.  The enthalpy of the brine in the engine is {f(HEATER.H_in, 0)} kJ per kg of water.  The salt accounts for {f(H_SALT_RUN, 1)} kJ of it, and L for {f(L_STATE / 1000, 3)} kJ.  That is {f(L_PPM, 0)} parts in a million.</Text>
      <DutyFigure />
      <Text size="sm">Now a difference.  Heating the water alone from 25 to 50 °C takes {f(d.water, 2)} kJ.  The ions change this by {f(SALT.cp, 1)} J/K × {f(d.dT, 0)} K = {f(d.ions, 2)} kJ.  Their heat capacity is negative because they hold water molecules that then take up less heat.  The change of L adds {f(d.model, 2)} kJ.  The sum is {f(d.sum, 2)} kJ, and
        the heater of the engine asks for {f(HEATER.duty, 2)} kJ.</Text>
      <Text size="sm">So L is almost nothing in the enthalpy and {pc(d.model / d.sum)} of the duty.  The row that is not in the model, that of the ions, is larger and has the other sign.  Leave both out, and the errors partly cancel: the
        duty of pure water is only {f(d.water - d.sum, 2)} kJ too high.  Problem 1 asks how far this comfort can be trusted.</Text>
      <Ledger n={6} />
    </Card>
  );
}

function EquipmentCard(): JSX.Element {
  const sat = SATURATED;
  return (
    <Card id="equipment" title="Example 7. The four answers"
      marks={<>{recorded("on the set: a heater, a flash at 1 atm and boiling points at 1 atm; the vapor pressure of pure water; and three units that stop")}{activityMark}{solidRef}{pageMark("Π with the function of the chapter on electrolyte models; ion product = (m γ±)²; share of L in the duty")}</>}>
      <EquipmentFigure />
      <Text size="sm"><b>Heater.</b>  From 25 to 50 °C: {f(HEATER.duty, 1)} kJ per kg of water, the sum of Example 6.</Text>
      <Text size="sm"><b>Evaporator.</b>  At 1 atm pure water boils at {celsius(BOILING.water)} °C and the brine of the chapter at {celsius(BOILING.brine)} °C, {f(RISE, 1)} K higher.  As water leaves, the brine becomes stronger.  At 3 mol/kg it boils at {celsius(TO_3.T_boil, 2)} °C.  Check it: pure water at that temperature has a vapor pressure of {f(TO_3.Psat / 1000, 2)} kPa,
        and the water activity is {f(TO_3.aw, 4)}.  The product is {f(TO_3.Psat * TO_3.aw / 1000, 1)} kPa, one atmosphere.  To bring the brine from 25 °C to this point and boil off {f(TO_3.vapor, 3)} kg of steam for each kg of water takes {f(TO_3.duty, 0)} kJ.  The change of L is {f(L_EVAPORATOR, 1)} kJ of it, or {pc(L_EVAPORATOR / TO_3.duty, 1)}.  The
        steam, whose enthalpy comes from the record of water, rules the duty.</Text>
      <Text size="sm"><b>Membrane.</b>  The osmotic pressure of the brine is {f(PI, 1)} bar.  With ideal ions, φ = 1, it would be {f(PI_IDEAL, 1)} bar.  With the tabulated water activity it is {f(PI_MEASURED, 1)} bar.</Text>
      <Text size="sm"><b>Crystallizer.</b>  The record of solid NaCl gives Kₛₚ = {f(K_SP, 1)} (mol/kg)² at 25 °C.  The brine of the chapter has (1 × {f(STATE.gamma, 3)})² = {f(ionProduct(STATE), 2)}, far below.  At the measured solubility, {f(HALITE.solubility, 3)} mol/kg, the model gives ({f(sat.m, 3)} × {f(sat.gamma, 3)})² = {f(ionProduct(sat), 1)}.  The model of the liquid and
        the record of the solid meet within {pc(ionProduct(sat) / K_SP - 1, 0)}.</Text>
      <Text size="sm" fw={700}>The full ledger of the model, per kg of water at 25 °C</Text>
      <Grid id="ledger-model" head={["from the model", "engine", "calorimeter or tables", "enters"]}
        rows={LEDGER.map((r) => [`${r.symbol}, ${r.name}`, r.value, r.measured, r.enters])} />
      <Text size="sm">Not every unit of the engine accepts this set of parameters yet.  This table says which of the numbers above come from a unit and which from the ledger by hand.</Text>
      <Grid id="runs" head={["on this set", "what the engine does today"]} rows={[
        ["heater, flash, boiling point, mixer held at one temperature", "runs; the numbers above and in Example 4"],
        ["membrane module (spiral wound)", "stops; Π above is arithmetic on a_w"],
        ["crystallizer with solid NaCl", "stops; the saturation above is arithmetic on γ±"],
        ["mixer without a given temperature", "stops"],
      ]} />
      <details><summary style={{ cursor: "pointer" }}><Text span size="sm">The three messages of the engine</Text></summary>
        <Stack gap={6} mt={6}>{[STOPS.module, STOPS.solid, STOPS.mixer].map((s) => <Code block key={s} data-engine-line="" style={{ whiteSpace: "pre-wrap" }}>{s}</Code>)}</Stack>
      </details>
    </Card>
  );
}

const ION_NAME: Record<string, string> = { H2O: "water", Na: "Na⁺", Cl: "Cl⁻", K: "K⁺" };
function ParametersCard(): JSX.Element {
  const inSalt = (s: string): boolean => s !== "K", name = (s: string): string => ION_NAME[s]!, value = (u: number, fixed: boolean, d: number): string => (fixed ? "0, by convention" : f(u, d));
  const pairs = PAIRS.filter((p) => inSalt(p.i) && inSalt(p.j)), extra = PAIRS.filter((p) => !inSalt(p.i) || !inSalt(p.j)).filter((p) => !p.fixed);
  return (
    <Card id="parameters" title="Example 8. Every parameter behind the ledger" marks={refMark("the set of 1996: data/standards/parameters/ExtendedUNIQUAC/Thomsen1996, species.dat and interactions.dat")}>
      <Grid id="sizes" head={["species", "volume number r", "surface number q"]} rows={["H2O", "Na", "Cl"].map((s) => [name(s), String(SIZE[s]![0]), String(SIZE[s]![1])])} />
      <Grid id="pairs" head={["pair", "u at 25 °C, K", "slope of u, K/K"]} rows={pairs.map((p) => [`${name(p.i)} with ${name(p.j)}`, value(p.u0, p.fixed, 1), value(p.ut, p.fixed, 3)])} />
      <Text size="sm">Six numbers of size and {pairs.filter((p) => !p.fixed).length} pairs with two numbers each carry NaCl in water.  To add KCl, the ion K⁺ brings its own r and q, and {extra.length} more pairs: {extra.map((p) => `${name(p.i)} with ${name(p.j)}`).join(", ")}.  None of these can be read off the table for NaCl.</Text>
    </Card>
  );
}

// ---- the problems ----------------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const c = STRONG_CUT, pump = 60, plot = 40, real = pump - PI, wrong = pump - PI_IDEAL, six = rowAt(6), n = STRONG.flows, per = (v: number): string => signed(100 * (v / STRONG.duty - 1), 1);
  const list: { id: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: `A stronger brine, 2 mol/kg of NaCl and 1 mol/kg of KCl with ${f(n.water * 18.01528, 0)} kg/h of water, is heated from 25 to ${celsius(STRONG.T_out, 0)} °C.  The engine asks for ${f(STRONG.duty, 1)} kW.  Three colleagues simplify.  The first leaves out the heat capacity of the ions, the second leaves out L, the third treats the brine as pure water.  Which of the three may be trusted?`,
      a: <>The ions contribute Σ n cₚ° ΔT = {f(c.ions, 1)} kW, and the change of L is {signed(c.model, 1)} kW.  Without the ions the duty is {f(c.noIons, 1)} kW ({per(c.noIons)} %).  Without L it is {f(c.noModel, 1)} kW ({per(c.noModel)} %).  With neither it is {f(c.water, 1)} kW ({per(c.water)} %).  The third looks best, and only because two errors have opposite signs.  At another temperature or
        molality they need not cancel.  None of the three may be trusted without this check; keep both rows.</> },
    { id: "p2", q: `A pump delivers the brine of the chapter to a membrane at ${pump} bar, and the water passes at a rate proportional to the pressure above Π.  An engineer takes φ = 1.  By how much is the flow of water at the inlet wrong, and is that error on the safe side?`,
      a: <>The pressure that drives the water is {pump} − {f(PI, 1)} = {f(real, 1)} bar.  With φ = 1 it seems to be {pump} − {f(PI_IDEAL, 1)} = {f(wrong, 1)} bar.  An error of {pc(PI_IDEAL / PI - 1)} in Π has become {pc(1 - wrong / real)} in the flow, because Π is subtracted from a pressure not much larger.  The engineer buys too much membrane, so the plant will work, at a higher
        price.  The answer used a_w from the model and the volume of water from its record.</> },
    { id: "p3", q: `One evaporator at 1 atm receives the brine of the chapter at 25 °C with ${AREA.water} kg/h of water.  The steam condenses at ${celsius(AREA.steam, 0)} °C, and the heat transfer coefficient is ${f(AREA.U * 1000, 0)} W/(m² K).  There is room for ${plot} m².  Can the brine leave at 3 mol/kg?  At 6 mol/kg?`,
      a: <>To 3 mol/kg the duty is {f(TO_3.duty, 0)} kJ/kg × {AREA.water} / 3600 = {f(TO_3.duty * AREA.water / 3600, 0)} kW.  The brine boils {f(RISE_3, 2)} K above water, so the steam is only {f(AREA.steam - TO_3.T_boil, 2)} K hotter and the area is {f(areaFor(TO_3), 0)} m².  It fits.  With the boiling point of pure water the answer would have been {f(areaFor(TO_3, TO_3.T_water), 0)} m², too small by a third.
        {" "}To 6 mol/kg the duty is {f(TO_6.duty * AREA.water / 3600, 0)} kW, and the rise of {f(RISE_6, 2)} K leaves {f(AREA.steam - TO_6.T_boil, 2)} K.  The area is {f(areaFor(TO_6), 0)} m².  It does not fit.  Hotter steam or a vessel under vacuum is needed; more area is a poor answer to a vanishing difference of temperature.</> },
    { id: "p4", q: `A brine leaves an evaporator and is cooled to 25 °C at 6 mol/kg.  Does salt come out?  The next step is a crystallizer that works at 10 °C.  Which numbers must be found before it can be designed?`,
      a: <>At 6 mol/kg the model gives (6 × {f(six.gamma, 3)})² = {f(ionProduct(six), 1)}, below Kₛₚ = {f(K_SP, 1)}.  The brine is close to saturation, at {pc(ionProduct(six) / K_SP)} of the product, and no salt comes out.  For 10 °C the model still gives γ± and L.  Two numbers are not in it: Kₛₚ at 10 °C, and the enthalpy of the crystal, without which its duty cannot be computed.  Both belong to
        the solid.  And the crystallizer of the engine must run on another model today, because on this set it stops when a solid is declared.</> },
  ];
  return (
    <Card id="problems" title="Four problems, each with its solution" marks={<>{activityMark}{recorded("the flash at 1 atm to 3 and to 6 mol/kg")}{strongMark}{ionRef}{solidRef}{pageMark("each solution shows its working")}</>}>
      {list.map((q, i) => (
        <Box key={q.id} data-problem={q.id}>
          <Text size="sm"><b>{i + 1}.</b> {q.q}</Text>
          <details><summary style={{ cursor: "pointer" }}><Text span size="sm">Worked solution</Text></summary><Text size="sm" mt={4}>{q.a}</Text></details>
        </Box>
      ))}
    </Card>
  );
}

// ---- the chapter ------------------------------------------------------------------------------------------------

const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
  ({ id, title: EPL_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function ElectrolytePropertyLedgerTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: EPL_TITLE,
    question: EPL_OPENING,
    openingNumber: (
      <Text size="sm" data-opening-number="">
        For this brine the model gives Gᴱ = {f(STATE.gE, 0)} J per kg of water.  Out of it come a boiling point {f(RISE, 1)} K above that of water, an osmotic pressure of {f(PI, 1)} bar and {pc(DUTY.model / DUTY.sum)} of the duty of a heater. {activityMark}{recorded("boiling points at 1 atm and the heater from 25 to 50 °C")}{pageMark("the rows as in Examples 3, 6 and 7")}
      </Text>
    ),
    steps: EPL_STEPS, quiz: EPL_QUIZ, limits: EPL_LIMITS, predictions: [],
    blocks: [
      section("chain", 1, bench(<StateCard />)),
      section("rulers", 2, bench(<RulersCard />)),
      section("inside", 3, bench(<RangesCard />)),
      section("heat", 4, bench(<HeatCard />)),
      section("entropy", 5, bench(<EntropyCard />)),
      section("elsewhere", 6, bench(<DutyCard />)),
      section("equipments", 7, bench(<EquipmentCard />)),
      section("parameters", 8, bench(<ParametersCard />)),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="electrolyte-property-ledger" doc={doc} />;
}

export default ElectrolytePropertyLedgerTool;
