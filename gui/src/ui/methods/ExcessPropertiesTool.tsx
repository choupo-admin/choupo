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
  ExcessPropertiesTool -- the chapter "Excess properties: what one Gibbs
  function gives an energy balance" (tool id `excess-properties`; BACKLOG
  C1050, part 1), handbook form.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Activity coefficients, the
  properties of the pure liquids, the boiling points and the two mixers are
  native runs stored in excessPropertiesTable.json (the curve in temperature:
  calorimetryTable.json).  Measured heats and densities are quoted with their
  source.  Differences, sums and ratios are page arithmetic in
  excessPropertiesFacts.ts.  The control chooses a stored row.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Code, Stack, Table, Text, Title } from "@mantine/core";

import {
  AT_50, AT_75, BOILING, BOILING_FROM, BUBBLE_ONLY, COOL, CP_E, CP_E_MEASURED, CP_IDEAL, DENSITY, DILUTE, ELSEWHERE, G_IDEAL, G_MIX, HEATS, IN_USE, LEDGER, MEASURED_V, MIXER_CASE, NRTL_MIXER,
  PREHEAT, PURE, RICH, RISE, RISE_MEASURED, STATE, S_E, S_IDEAL, T_SE, T_ZERO, V_IDEAL, V_MIX, WARM, X_KNOB, f, rowAt, signed, tangent,
} from "./excessPropertiesFacts.js";
import {
  EntropySlopeFigure, EquipmentFigure, HeatCapacityFigure, HeatSlopeFigure, PartsFigure, SharesFigure, TangentFigure,
} from "./excessPropertiesFigures.js";
import { EXC_LIMITS, EXC_OPENING, EXC_STEPS, EXC_TITLE } from "./excessPropertiesLesson.js";
import { EXC_QUIZ } from "./excessPropertiesQuiz.js";
import { KnobSlider } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const recorded = (note: string): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: "bin/curate/c1050_excess_rows.py", commit: "stored results" }} note={note} />;
const curveMark = <OriginMark of="engine" run={{ mode: "recorded", case: "bin/curate/c1040_calorimetry_rows.py", commit: "stored results" }} note="activity coefficients at equal moles, 290 to 390 K, and at the states of the measured heats" />;
const mixerMark = <OriginMark of="engine" run={{ mode: "recorded", case: MIXER_CASE, commit: "stored results" }} note="the case with one feed of pure water and one of pure ethanol, both at 298.15 K, on the NRTL pair" />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const refMark = (note: string): JSX.Element => <OriginMark of="reference" note={note} />;
const heatRef = refMark("measured heats: Nagamachi and Francesconi (2006) at 25 and 50 °C; Brandt et al. (2014) at 60, 90 and 110 °C");
const densityRef = refMark("densities at 25 °C: International Organization of Legal Metrology, R 22 (1973), Table I");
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

/** The ledger as it stands at the end of section `n`: the row just found is shaded, the rows to come keep only their names. */
function Ledger({ n }: { n: number }): JSX.Element {
  return (
    <Box data-ledger={n}>
      <Text size="sm" fw={700}>The ledger so far: equal moles, 25 °C, 1 atm</Text>
      <Box style={{ overflowX: "auto", maxWidth: "100%" }}>
        <Table withTableBorder withColumnBorders fz="xs">
          <Table.Thead><Table.Tr><Table.Th>quantity</Table.Th><Table.Th>how it comes out of gᴱ</Table.Th><Table.Th>value</Table.Th></Table.Tr></Table.Thead>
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

function PartsCard(): JSX.Element {
  return (
    <Card id="parts" title="Example 1. The state, and the size of its excess part"
      marks={<>{recorded("activity coefficients of ethanol and water at 298.15 K and equal moles (activityCoefficients); bubble temperatures at 1 atm (propertyPoint)")}{pageMark("RT Σ x ln x; gᴱ = RT Σ x ln γ")}</>}>
      <PartsFigure />
      <Text size="sm">Ideal mixing lowers the Gibbs energy by RT × ln 2 = {f(-G_IDEAL)} J for each mole of mixture.  The model adds gᴱ = {signed(STATE.gE)} J/mol.  The sum is {f(G_MIX)} J/mol: below zero, so the liquids mix, and above the ideal value,
        so their molecules leave the liquid more easily than from an ideal solution.</Text>
      <Text size="sm">The boiling point shows it.  At 1 atm this mixture boils at {f(BOILING.nrtl)} K on the model; as an ideal solution it would boil at {f(BOILING.ideal)} K, {f(BOILING.ideal - BOILING.nrtl)} K higher.</Text>
      <Ledger n={1} />
    </Card>
  );
}

function TangentCard(): JSX.Element {
  const [raw, setX] = useState<number>(X_KNOB.def), row = rowAt(Math.min(X_KNOB.max, Math.max(X_KNOB.min, raw))), t = tangent(STATE);
  return (
    <Card id="tangent" title="Example 2. Two activity coefficients read from one tangent"
      marks={<>{recorded("activity coefficients at 298.15 K and 21 compositions (activityCoefficients)")}{pageMark("gᴱ/RT = Σ x ln γ; slope of the tangent = ln γ of ethanol less ln γ of water")}</>}>
      <Box w={320} maw="100%"><KnobSlider knob={X_KNOB} value={raw} onChange={setX} showWhy /></Box>
      <TangentFigure row={row} />
      <Text size="sm">At equal moles the tangent ends at {f(t.atEthanol, 4)} on the ethanol side and at {f(t.atWater, 4)} on the water side.  The exponentials are the coefficients: γ = {f(STATE.gamma1, 4)} for ethanol and {f(STATE.gamma2, 4)} for water.  At 25 °C each component
        has a partial pressure {pc(STATE.gamma1 - 1)} and {pc(STATE.gamma2 - 1)} above that of an ideal solution.</Text>
      <Text size="sm">Move the state toward water, to {f(X_KNOB.min, 1)}.  The curve is steeper there, and the ethanol end of the tangent climbs: a little ethanol among much water escapes most easily.  The water end comes down toward zero, since water surrounded by water is almost pure.</Text>
      <Ledger n={2} />
    </Card>
  );
}

function HeatCard(): JSX.Element {
  return (
    <Card id="heat" title="Example 3. The heat of mixing without a calorimeter, and with one"
      marks={<>{curveMark}{recorded("the same coefficients at 297.15 and 299.15 K")}{heatRef}{pageMark("slope of gᴱ/T against 1/T, from the rows one kelvin on either side")}</>}>
      <HeatSlopeFigure />
      <Text size="sm">At 25 °C the slope is hᴱ = {f(STATE.hE)} J/mol.  The calorimeter gives {f(COOL.measured, 0)} ± {COOL.u} J/mol.  The sign says that heat leaves: to keep the tank at 25 °C, about 0.4 kJ must be taken out for each mole of mixture made.  Near {f(T_ZERO - 273.15, 0)} °C the hill is
        flat and mixing gives no heat.  Hotter than that, the slope changes sign and mixing takes heat in.</Text>
      <Ledger n={3} />
    </Card>
  );
}

function EntropyCard(): JSX.Element {
  const hot = HEATS[4]!;
  return (
    <Card id="entropy" title="Example 4. Attraction and disorder share the deviation"
      marks={<>{curveMark}{recorded("coefficients at 298.15 K and 21 compositions")}{heatRef}{pageMark("T sᴱ = hᴱ − gᴱ; share = −T sᴱ / gᴱ, with the measured heat")}</>}>
      <EntropySlopeFigure />
      <Text size="sm">At the state, T sᴱ = hᴱ − gᴱ = {f(STATE.hE)} − {f(STATE.gE)} = {f(T_SE)} J/mol, and sᴱ = {f(S_E, 2)} J/(mol K).  The slope of the drawing gives the same number with its sign changed.  Ideal mixing brings {signed(S_IDEAL, 2)} J/(mol K) of disorder; the
        order in this liquid takes {f(-100 * S_E / S_IDEAL, 0)} % of it away.</Text>
      <SharesFigure />
      <Grid id="shares" head={["temperature, °C", "mole fraction of ethanol", "gᴱ, engine, J/mol", "hᴱ measured, J/mol", "−T sᴱ = gᴱ − hᴱ, J/mol", "part of gᴱ"]}
        rows={HEATS.map((h) => [f(h.t, 0), String(h.x), signed(h.gE, 0), `${signed(h.measured, Math.abs(h.measured) < 10 ? 1 : 0)} ± ${f(h.u, 0)}`, signed(h.rest, 0), pc(h.share)])} />
      <Text size="sm">This answers the opening question.  At 25 °C the mixer reads hᴱ = {f(STATE.hE)} J/mol and the tank warms.  The vapor reads gᴱ = {signed(STATE.gE)} J/mol and the molecules leave easily.  The two have opposite signs because the entropy term, {signed(-T_SE, 0)} J/mol,
        outweighs the heat.  At {f(hot.t, 0)} °C it carries {pc(hot.share)} of gᴱ and the heat the rest.</Text>
      <Ledger n={4} />
    </Card>
  );
}

function CapacityCard(): JSX.Element {
  return (
    <Card id="capacity" title="Example 5. A heat capacity from two heats"
      marks={<>{curveMark}{recorded("coefficients at 323.15 K and equal moles, one kelvin on either side")}{heatRef}{pageMark("difference of two heats over 25 K; mean heat capacity of the two liquids")}</>}>
      <HeatCapacityFigure />
      <Text size="sm">The calorimeter: ({f(WARM.measured, 0)} − ({f(COOL.measured, 0)})) / 25 = {f(CP_E_MEASURED)} J/(mol K).  The second heat was measured at a mole fraction of {WARM.x}, close enough to equal moles for this purpose.  The model: ({f(AT_50.hE)} − ({f(STATE.hE)})) / 25 = {f(CP_E)} J/(mol K).  The two liquids apart
        have a mean of {f(CP_IDEAL)} J/(mol K), so the mixture needs {pc(CP_E_MEASURED / CP_IDEAL)} more heat per kelvin by the measurement and {pc(CP_E / CP_IDEAL)} more by the model.</Text>
      <Text size="sm">The curve bends, so its slope is not one number.  The value in the ledger is the mean from 25 to 50 °C.</Text>
      <Ledger n={5} />
    </Card>
  );
}

function VolumeCard(): JSX.Element {
  const m = MEASURED_V;
  return (
    <Card id="volume" title="Example 6. The volume that disappears"
      marks={<>{recorded("densities of the two liquids and of their equimolar mixture at 298.15 K (propertyPoint)")}{densityRef}{pageMark("molar volume = molar mass over density; difference from the sum by mole fraction")}</>}>
      <Text size="sm">In the engine a mole of ethanol takes {f(PURE.ethanol.v, 2)} cm³ and a mole of water {f(PURE.water.v, 2)} cm³.  Half of each makes {f(V_IDEAL, 2)} cm³, and the engine gives the mixture {f(V_MIX, 2)} cm³: the volumes add up.</Text>
      <Text size="sm">The alcohol tables tell another story.  At 25 °C they give {DENSITY.water} kg/m³ for water, {DENSITY.ethanol} for ethanol and {DENSITY.mixture} for the mixture with {f(100 * DENSITY.massFraction, 0)} % of ethanol by mass, a mole fraction of {f(m.x, 3)}.  A mole of it takes {f(m.v, 2)} cm³ where the sum of
        the two liquids is {f(m.ideal, 2)}.  So vᴱ = {f(m.vE, 2)} cm³/mol: the mixture is {pc(-m.share, 1)} smaller.  Mix liquids that fill {f(20, 0)} liters apart, and more than half a liter is gone.</Text>
      <Text size="sm">On gᴱ the effect is tiny.  A pressure of 1 bar more changes it by {f(-m.vE, 2)} cm³/mol × 1 bar = {f(-m.vE / 10, 1)} J/mol, beside {f(STATE.gE, 0)}.</Text>
      <Ledger n={6} />
    </Card>
  );
}

function SlopeCard(): JSX.Element {
  return (
    <Card id="two-fits" title="Example 7. Two fits of the same pair"
      marks={<>{refMark("both fits: the header of the pair record data/standards/parameters/NRTL/ethanol-water.dat")}{heatRef}{pageMark("difference from the measured heat")}</>}>
      <Grid id="two-fits" head={["parameters fitted to", "mean error in boiling point, K", "hᴱ at 25 °C, J/mol", "less the measured heat, J/mol"]}
        rows={[
          ["boiling points alone", f(BUBBLE_ONLY.meanError, 2), signed(BUBBLE_ONLY.hE, 0), signed(BUBBLE_ONLY.hE - COOL.measured, 0)],
          ["boiling points and heats", f(IN_USE.meanError, 2), signed(IN_USE.hE, 0), signed(IN_USE.hE - COOL.measured, 0)],
        ]} />
      <Text size="sm">Judged by boiling points the first set is even slightly better.  Its tank cools on mixing; the real one warms.  Nothing in the boiling points gave a warning.</Text>
      <Text size="sm">The second set has limits too.  Its boiling points begin at {BOILING_FROM} K, {f(BOILING_FROM - STATE.T, 0)} K above the state of the ledger.  And at a mole fraction of ethanol of {DILUTE.x} the measured heat is {f(DILUTE.hE, 0)} J/mol, while the model gives {f(rowAt(DILUTE.x).hE, 0)}.  At
        {" "}{RICH.x} the measured heat is {f(RICH.hE, 0)} and the model gives {signed(rowAt(RICH.x).hE, 0)}, with the wrong sign.  Near equal moles, where this chapter works, it is within {f(Math.max(...HEATS.map((h) => Math.abs(h.hE - h.measured))), 0)} J/mol of the calorimeter.</Text>
    </Card>
  );
}

function LedgerCard(): JSX.Element {
  return (
    <Card id="ledger" title="Example 8. The full ledger, and what a mixer does with it"
      marks={<>{recorded("every engine value of the ledger: heat capacities, vapor pressures and volumes of the pure liquids at 298.15 K and 1 atm (propertyPoint)")}{curveMark}{mixerMark}{heatRef}{densityRef}{pageMark("each row as in its own section")}</>}>
      <EquipmentFigure />
      <Grid id="ledger-model" head={["from the model", "how", "engine", "measured", "enters"]}
        rows={LEDGER.map((r) => [`${r.symbol}, ${r.name}`, r.from, r.value, r.measured, r.enters])} />
      <Grid id="ledger-elsewhere" head={["from elsewhere", "where", "value at 25 °C", "enters"]}
        rows={ELSEWHERE.map((r) => [`${r.symbol}, ${r.name}`, r.from, r.value, r.enters])} />
      <Text size="sm">Now use it.  An insulated mixer receives equal moles of the two liquids at 25 °C.  The heat given off warms the mixture: ΔT = −hᴱ / (cₚ of the liquids + cₚᴱ) = {f(-STATE.hE)} / ({f(CP_IDEAL)} + {f(CP_E)}) = {f(RISE)} K from the model, and {f(RISE_MEASURED)} K from the measured
        heats.</Text>
      <Text size="sm">The mixer of the engine, run on the same pair, returns {f(NRTL_MIXER.T_out, 2)} K, the temperature of its feeds.  The run gives the reason:</Text>
      <Code block data-engine-line="" style={{ whiteSpace: "pre-wrap" }}>{NRTL_MIXER.line}</Code>
      <Text size="sm">Without that flag the entropy balance has a zero for hᴱ as well.  Its sᴱ is −gᴱ/T = {f(-STATE.gE / STATE.T, 2)} J/(mol K) in place of {f(S_E, 2)}, and the mixer generates {f(S_IDEAL, 2)} − {f(STATE.gE / STATE.T, 2)} = {f(NRTL_MIXER.sGen, 2)} J/(mol K).  The Gibbs energy, and with it every phase equilibrium, stays
        that of the model.</Text>
    </Card>
  );
}

// ---- the problems ----------------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const flow = 20, duty = -COOL.measured * flow / 3600, limit = 35, p = PREHEAT, zero = STATE.T - STATE.hE / CP_E, h90 = HEATS[3]!, m = MEASURED_V;
  const list: { id: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: `An insulated tank blends 10 kmol/h of ethanol with 10 kmol/h of water, both at 25 °C.  The blend must stay below ${limit} °C.  Does the tank need a cooler?  The flowsheet returns exactly 25 °C at the outlet: which temperature goes in the report?`,
      a: <>With the measured heat the rise is {f(-COOL.measured, 0)} / ({f(CP_IDEAL)} + {f(CP_E_MEASURED)}) = {f(RISE_MEASURED)} K, so the blend leaves at about {f(25 + RISE_MEASURED, 0)} °C.  It stays below {limit} °C and the tank needs no cooler.  To hold it at 25 °C a cooler would take {f(-COOL.measured, 0)} J/mol × {flow} kmol/h
        = {f(duty)} kW.  The report gives {f(25 + RISE_MEASURED, 0)} °C with its calculation.  The flowsheet returned 25 °C because the pair is not flagged for heats; the line of the run about H^E says so, and the report should quote it.</> },
    { id: "p2", q: `An equimolar feed is heated from 25 to 75 °C before a column.  Two parameter sets have the same boiling points and, suppose, the same excess enthalpy at 75 °C, ${signed(AT_75.hE, 0)} J/mol.  At 25 °C one gives ${f(STATE.hE, 0)} and the other ${signed(BUBBLE_ONLY.hE, 0)} J/mol.  The exchanger was sized with a margin of 10 %.  Does the margin cover the choice of the set?`,
      a: <>The two liquids alone would need {f(CP_IDEAL)} × {f(p.dT, 0)} = {f(p.pure, 0)} J/mol.  The change of hᴱ comes on top.  First set: {f(p.pure, 0)} + {f(AT_75.hE, 0)} − ({f(STATE.hE, 0)}) = {f(p.inUse, 0)} J/mol.  Second set: {f(p.pure, 0)} + {f(AT_75.hE, 0)} − {BUBBLE_ONLY.hE} = {f(p.other, 0)} J/mol.  An exchanger sized on the second
        set with 10 % on top can give {f(1.1 * p.other, 0)} J/mol, and the first set asks for {f(p.inUse, 0)}.  The margin does not cover the choice.  Boiling points alone do not qualify a set for an energy balance; ask for a heat in the fit.</> },
    { id: "p3", q: "From the mean excess heat capacity of Example 5, at which temperature should the heat of mixing vanish?  And in a column at 1 atm, near 90 °C, is it still right to say that the deviation of ethanol and water comes from entropy?",
      a: <>The heat must rise by {f(-STATE.hE)} J/mol at {f(CP_E)} J/(mol K), which takes {f(zero - STATE.T, 0)} K: the straight line reaches zero at {f(zero - 273.15, 0)} °C.  The curve itself gives {f(T_ZERO - 273.15, 0)} °C and the measured heat is close to zero at 60 °C.  At {f(h90.t, 0)} °C the measured heat is {signed(h90.measured, 0)} J/mol
        and the entropy term {signed(h90.rest, 0)}, or {pc(h90.share)} of gᴱ.  In the column the entropy still has the larger part, and the heat now works in the same direction.  A sentence written for 25 °C, where the heat works against it, would be wrong there.</> },
    { id: "p4", q: `A blend of ${f(100 * DENSITY.massFraction, 0)} % ethanol by mass is sold by the cubic meter at 25 °C, and the volume is computed from the volumes of the two liquids.  By how much is the delivered volume wrong, and what must be measured?`,
      a: <>The sum of the volumes gives {f(m.ideal, 2)} cm³/mol and the real liquid takes {f(m.v, 2)}.  The computed volume is {pc(m.ideal / m.v - 1, 1)} too large: the invoice counts {f(1000 * (m.ideal / m.v - 1), 0)} liters too many for each cubic meter delivered.  The activity model cannot repair it, whatever its parameters, since its formula is silent on
        pressure.  The density of the blend must be measured, or the blend sold by mass.</> },
  ];
  return (
    <Card id="problems" title="Four problems, each with its solution" marks={<>{recorded("rows at 25 and 75 °C; heat capacities of the liquids")}{heatRef}{densityRef}{refMark("the other set of Problem 2: the header of the pair record")}{pageMark("each solution shows its working")}</>}>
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
  ({ id, title: EXC_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function ExcessPropertiesTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: EXC_TITLE,
    question: EXC_OPENING,
    openingNumber: (
      <Text size="sm" data-opening-number="">
        For one mole of this mixture gᴱ = {signed(STATE.gE, 0)} J/mol, and the heat of mixing is {f(COOL.measured, 0)} ± {COOL.u} J/mol: opposite signs. {recorded("activity coefficients at 298.15 K and equal moles")}{refMark("Nagamachi and Francesconi (2006)")}{pageMark("gᴱ = RT Σ x ln γ")}
      </Text>
    ),
    steps: EXC_STEPS, quiz: EXC_QUIZ, limits: EXC_LIMITS, predictions: [],
    blocks: [
      section("excess", 1, bench(<PartsCard />)),
      section("composition", 2, bench(<TangentCard />)),
      section("heat", 3, bench(<HeatCard />)),
      section("entropy", 4, bench(<EntropyCard />)),
      section("heat-capacity", 5, bench(<CapacityCard />)),
      section("volume", 6, bench(<VolumeCard />)),
      section("fit", 7, bench(<SlopeCard />)),
      section("ledger", 8, bench(<LedgerCard />)),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="excess-properties" doc={doc} />;
}

export default ExcessPropertiesTool;
