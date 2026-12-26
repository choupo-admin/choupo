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
  EffluentTreatmentTool -- the chapter "Liquid effluents" (tool id
  `effluent-treatment`; BACKLOG C206), handbook form.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Streams of plants, pH and duty,
  the stripper, calcium and the basin are native runs, stored in
  effluentTreatmentTable.json.  Oxygen demand, efficiencies, Kremser's equation,
  the steam for the aniline water, the settler and the last bar chart are page
  arithmetic (effluentTreatmentFacts.ts).  Limits and growth values are read in
  their sources.  The two controls choose recorded runs.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, SegmentedControl, Select, Stack, Table, Text, Title } from "@mantine/core";

import {
  ANILINE, BASIN, BURNED, CALCITE, CALCIUM, COD_ANILINE, COD_CELLS, COD_PROPANOL, COLD_GAS, CULTURE, DECK, DILUTION, EVAPORATION, FEED, FLOW, HEAT, HOURS, KIN, K_NH3, LIMITS, LIQUID, NEUTRAL, NH3_CARRIED, NH3_IN, PATH, PRODUCT, RAW, REAGENT, SALT, SLUDGE_L, STEAM, STILL, STRENGTH, STRENGTH_LEFT, S_STEAM, THICKENER, T_WASHOUT, WARMING, W_ACETONE, W_ANILINE, X_HELD,
  arrives, basin, doseGap, doseRow, f, factor, g, growth, heatOfDesorption, k, kremserLeft, kremserStages, leftAt, loading, needed, oxygenShare, perYear, removed, sci, settler, strip, type AcidKind,
} from "./effluentTreatmentFacts.js";
import { AgeFigure, BarsFigure, CalciumFigure, EfficiencyFigure, PathFigure, PhFigure, StreamsFigure, StripFigure, TrainFigure } from "./EffluentTreatmentFigures.js";
import { EFFLUENT_LIMITS, EFFLUENT_OPENING, EFFLUENT_QUIZ, EFFLUENT_STEPS, EFFLUENT_TITLE } from "./effluentTreatmentLesson.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const PLANT = "plant/aniline01_gas_phase", ACETONE_PLANT = "plant/acetonePlant", ACID = "steady/flowsheets/neutralisation01_hcl_naoh_heat", STRIPPER = "steady/absorption/stripper01_NH3_water";
const FLASH = "steady/flash/flash16_calcite_precipitation", SETTLE = "steady/solids/thickener01_settlingTest_talmageFitch", YEAST = "ctrl/ctrl23_fedbatch_yeast_mazzoleni2015";
const runMark = (of: string, note: string): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: of, commit: "stored results" }} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const declared = (note: string): JSX.Element => <OriginMark of="assumption" note={note} />;
const read = (note: string): JSX.Element => <OriginMark of="reference" note={note} />;
const basinMark = (note: string): JSX.Element => <>{runMark(YEAST, `an aerated basin built on the records of this case, no settler: ${note}`)}{read("growth values typical of sewage at 20 °C, Moore (2020), slide 12")}</>;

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

// ---- sections 1 to 3 -----------------------------------------------------------------------------------

const StreamsBench = (): JSX.Element => (
  <Box><Box>{runMark(PLANT, "and eight more plants, each run once: streams that leave and feed no unit")}{declared("which substances of a stream count as unwanted")}</Box><StreamsFigure /></Box>
);

function DemandCard(): JSX.Element {
  return (
    <Card id="demand" title="Example 1. The oxygen that would burn the aniline"
      marks={<>{runMark(PLANT, "flow and composition of the water layer")}{pageMark("the balanced equation and the products")}</>}>
      <Text size="sm">Aniline is C₆H₇N.  Burned completely, with the nitrogen left as ammonia: C₆H₇N + 7 O₂ → 6 CO₂ + 2 H₂O + NH₃.  Count the oxygen atoms: 14 on the left, 12 + 2 on the right.</Text>
      <Text size="sm">One mole of aniline weighs {f(PRODUCT.mwAniline, 1)} g and takes 7 × 32.00 = 224.0 g of oxygen.  That is {f(COD_ANILINE, 2)} g of oxygen for each gram of aniline.</Text>
      <Text size="sm">The plant sends out {k(ANILINE.kg, 4)} kg/h of water with {f(W_ANILINE.organic, 0)} kg/h of aniline in it.  The load is {f(W_ANILINE.organic, 0)} × {f(COD_ANILINE, 2)} = {f(W_ANILINE.load, 0)} kg of oxygen demand per hour.  The water takes up {f(W_ANILINE.m3, 2)} m³/h, so its concentration is {f(W_ANILINE.load, 0)}/{f(W_ANILINE.m3, 2)} = {f(W_ANILINE.cod / 1000, 0)} kg/m³, or about {k(W_ANILINE.cod, 2)} mg/L.  A town&apos;s sewage holds a few hundred.</Text>
    </Card>
  );
}

function LimitCard(): JSX.Element {
  const ninety = W_ANILINE.cod * (1 - LIMITS.abatement);
  return (
    <Card id="limit" title="Example 2. From the limit to the efficiency"
      marks={<>{read("Decision (EU) 2016/902, section 3.4: yearly averages for direct discharge to a river, lake or sea")}{declared(`${HOURS} hours of operation in a year`)}{pageMark("efficiencies, loads and dilution")}</>}>
      <Grid id="limits" head={["quantity", "range of the decision, mg/L", "applies above, t per year"]} rows={[
        ["chemical oxygen demand", `${LIMITS.codLow} to ${LIMITS.codHigh}`, `${LIMITS.codLoad}`],
        ["suspended solids", `${f(LIMITS.tssLow, 1)} to ${LIMITS.tssHigh}`, `${LIMITS.tssLoad}`],
      ]} />
      <Text size="sm">The aniline water brings {f(W_ANILINE.load, 0)} kg/h × {HOURS} h = {k(perYear(W_ANILINE.load), 3)} tonnes of oxygen demand per year, far above the {LIMITS.codLoad} tonnes from which the limit applies.</Text>
      <Text size="sm">To reach {LIMITS.codHigh} mg/L: 1 − {LIMITS.codHigh}/{k(W_ANILINE.cod, 3)} = {f(needed(W_ANILINE.cod, LIMITS.codHigh), 4)}, so {f(100 * needed(W_ANILINE.cod, LIMITS.codHigh), 1)} % has to be removed.  The river then receives {f(W_ANILINE.load * LIMITS.codHigh / W_ANILINE.cod, 2)} kg/h.</Text>
      <Text size="sm">For strong waters the decision allows up to {LIMITS.codExtended} mg/L when at least {f(100 * LIMITS.abatement, 0)} % is removed and the biological step runs at a low load or also oxidizes the ammonia.  Is {f(100 * LIMITS.abatement, 0)} % then enough here?  It would leave {k(ninety, 2)} mg/L.  Both conditions count, and the concentration is the hard one.</Text>
      <Text size="sm">And dilution?  {k(W_ANILINE.cod, 3)}/{LIMITS.codHigh} gives {k(DILUTION, 2)} volumes for one.  The river would receive {f(W_ANILINE.load, 0)} kg/h as before.  The decision itself asks for treatment near the source, to avoid dilution.</Text>
    </Card>
  );
}

function LossCard(): JSX.Element {
  return (
    <Card id="loss" title="Example 3. Waste or product?"
      marks={<>{runMark(PLANT, "aniline in the water and in the product")}{declared(`${HOURS} hours of operation in a year`)}{pageMark("the ratio and the yearly loss")}</>}>
      <Text size="sm">The plant makes {k(PRODUCT.kg, 4)} kg/h of aniline and loses {f(W_ANILINE.organic, 0)} kg/h in the water: {f(100 * W_ANILINE.organic / PRODUCT.kg, 1)} %, or {k(perYear(W_ANILINE.organic), 2)} tonnes a year.</Text>
      <Text size="sm">What would it take to burn that in a biological basin?  Up to {f(RAW.oxygen, 0)} kg of oxygen per hour, by the shares of Example 10.  Blown in as air, it costs power every hour, and the aniline is gone.  Taken back, the same {f(W_ANILINE.organic, 0)} kg/h go to the product tank.  The raw materials for them are already paid.</Text>
    </Card>
  );
}

// ---- section 4 --------------------------------------------------------------------------------------------

const KINDS: readonly { value: AcidKind; label: string }[] = [{ value: "strong", label: "hydrochloric" }, { value: "mixed", label: "half acetic" }];

function DoseCard(): JSX.Element {
  const [kind, setKind] = useState<AcidKind>("strong"), [dose, setDose] = useState("0.99");
  const rows = NEUTRAL[kind], at = rows.find((r) => String(r.dose) === dose) ?? rows.find((r) => r.dose === 0.99)!;
  const at99 = doseRow("strong", 0.99), at999 = doseRow("strong", 0.999), state = at.pH < 6 ? "still too acid for the river" : at.pH > 9 ? "too basic for the river" : "inside the window";
  return (
    <Card id="dose" title="Example 4. How narrow is the target?"
      marks={<>{runMark(ACID, "1 kmol/h of acid in water, met by a stream of caustic soda, at 21 doses")}{declared("a discharge window from pH 6 to pH 9")}{pageMark("free acid over salt")}</>}>
      <Box style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
        <Box><Text size="xs">acid</Text><SegmentedControl size="xs" aria-label="acid in the water" value={kind} data={[...KINDS]} onChange={(v) => setKind(v as AcidKind)} /></Box>
        <Select size="xs" w={200} label="moles of base per mole of acid" aria-label="moles of base per mole of acid" allowDeselect={false} value={String(at.dose)} onChange={(v) => v && setDose(v)} data={rows.map((r) => String(r.dose))} />
      </Box>
      <PhFigure kind={kind} dose={at.dose} />
      <Text size="sm" data-reading="">With {at.dose} moles of base per mole of acid the water has pH {f(at.pH, 2)}: {state}.  The mixer gives off {f(-at.kW, 1)} kW.  Per kilogram of hydrochloric acid that dose is {f(at.dose * REAGENT, 2)} kg of caustic soda{kind === "mixed" ? ", counting the acetic acid mole for mole" : ""}.</Text>
      <Text size="sm">Now by hand.  The full dose leaves {f(SALT, 4)} mol of salt in each liter.  At pH 6 a strong acid still has 10⁻⁶ mol/L of free acid.  The part of the dose still to come is 10⁻⁶/{f(SALT, 4)} = {sci(doseGap(6), 2)}.  At pH 9 the free base is 10⁻⁵ mol/L, and the excess is {sci(doseGap(9), 2)}.  The whole window is {f(100 * (doseGap(6) + doseGap(9)), 3)} % of the dose.  A pump that is 1 % off lands at pH {f(at99.pH, 1)} or {f(doseRow("strong", 1.01).pH, 1)}.  One that is 0.1 % off lands at {f(at999.pH, 1)} or {f(doseRow("strong", 1.001).pH, 1)}.</Text>
      <Text size="sm">And the heat?  The run at the full dose gives off {f(HEAT, 1)} kJ per mole.  Spread over a liter that holds {f(SALT, 4)} mol, it warms the water by {f(HEAT, 1)} × {f(SALT, 4)}/4.18 = {f(WARMING, 2)} K.</Text>
      <Text size="sm">The half-acetic water behaves in another way.  From half the dose to nine tenths its pH climbs only from {f(doseRow("mixed", 0.5).pH, 1)} to {f(doseRow("mixed", 0.9).pH, 1)}.  It is easy to control there and still too acid.  At 0.99 it stands at {f(doseRow("mixed", 0.99).pH, 1)}, inside the window, where the strong acid stands at {f(at99.pH, 1)}.</Text>
    </Card>
  );
}

// ---- section 5 -----------------------------------------------------------------------------------------------

function AmmoniaCard(): JSX.Element {
  const a = strip(20, 6), tall = strip(20, 20), b = strip(100, 6);
  return (
    <Card id="ammonia" title="Example 5. The hand rule, the runs and the heat"
      marks={<>{runMark(STRIPPER, "100 kmol/h of water with 5 % of ammonia at 330 K, clean nitrogen at 330 K")}{pageMark("Kremser's equation, the heat balance and the evaporation that the unit leaves out")}</>}>
      <StripFigure />
      <Text size="sm">Take 20 kmol/h of gas first.  The stripping factor is {f(K_NH3, 3)} × 20/{LIQUID} = {f(factor(20), 3)}.  No tower removes more than {f(100 * factor(20), 1)} %.  With 6 stages the run removes {f(100 * removed(a), 1)} %, and with 20 stages {f(100 * removed(tall), 1)} %.  Fourteen more stages buy {f(100 * (removed(tall) - removed(a)), 1)} points.</Text>
      <Text size="sm">Now 100 kmol/h.  The factor is {f(factor(100), 2)}, and Kremser&apos;s equation leaves ({f(factor(100), 2)} − 1)/({f(factor(100), 2)}⁷ − 1) = {sci(kremserLeft(factor(100), 6), 1)} of the ammonia.  The run leaves {f(b.left, 4)} of {NH3_IN} kmol/h, or {sci(b.left / NH3_IN, 1)}: about {f(b.left / NH3_IN / kremserLeft(factor(100), 6), 0)} times more.  The reason is the temperature.  The water enters at 330 K and leaves at {f(b.tOut, 1)} K.</Text>
      <Text size="sm">Does the heat balance?  The water cools by {f(330 - b.tOut, 1)} K and gives {f(LIQUID * 75.3 * (330 - b.tOut) / 3600, 1)} kW.  The gas leaves at {f(b.tGas, 1)} K and gives {f(b.gas * 29.1 * (330 - b.tGas) / 3600, 1)} kW.  Together {f(heatOfDesorption(b), 1)} kW for {f(NH3_IN - b.left, 2)} kmol/h of ammonia, or {f(heatOfDesorption(b) * 3.6 / (NH3_IN - b.left), 0)} kJ for each mole that evaporates.  That is the size of a heat of vaporization.</Text>
      <Text size="sm" data-evaporation="">Something is still left out.  In these runs all the water stays liquid.  In a real tower the gas leaves almost saturated with water.  At {f(b.tGas, 0)} K a saturated gas holds {f(100 * STILL.kWaterGas, 1)} % of water vapor, which for this gas is about {f(EVAPORATION.water, 1)} kmol/h.  Evaporating that takes {f(EVAPORATION.kW, 0)} kW, {f(EVAPORATION.kW / heatOfDesorption(b), 1)} times the heat the ammonia took.  So the real water ends colder than {f(b.tOut, 0)} K, or it needs steam to stay warm.</Text>
      <Text size="sm">The gas now carries {f(NH3_CARRIED, 0)} kg/h of ammonia in {k(b.gasKg, 2)} kg/h of nitrogen, {f(100 * b.yOut, 1)} mol %.  It cannot be let out.</Text>
    </Card>
  );
}

function SteamCard(): JSX.Element {
  return (
    <Card id="steam" title="Example 6. Aniline: cold air or steam?"
      marks={<>{runMark(PLANT, "volatility of aniline in this water, a flash on the liquid model of the plant")}{declared(`a stripping factor of ${S_STEAM}, open steam, 1 atm`)}{pageMark("steam, stages and the condensate")}</>}>
      <Grid id="volatility" head={["temperature", "K of aniline", "gas for a stripping factor of 1.5"]} rows={[
        ["40 °C", f(STILL.kCold, 2), `${f(COLD_GAS, 1)} mol per mol of water`],
        [`boiling, ${f(STILL.tBoil, 1)} K`, f(STILL.kBoil, 2), `${f(S_STEAM / STILL.kBoil, 2)} mol per mol of water`],
      ]} />
      <Text size="sm">How much steam?  The plant sends {f(STEAM.feed, 0)} kmol/h of water with aniline.  The steam is condensed above the tower, and its water comes back to the top, so it counts as liquid too: S = K G/(F + G), with F the feed.  Solved for the steam, G = S F/(K − S) = {S_STEAM} × {f(STEAM.feed, 0)}/({f(STILL.kBoil, 2)} − {S_STEAM}) = {f(STEAM.V, 0)} kmol/h, or {f(STEAM.kg / 1000, 1)} t/h.</Text>
      <Text size="sm">How tall is the tower?  Turn Kremser&apos;s equation round.  To leave {f(100 * STRENGTH_LEFT, 0)} % of the strength takes {f(kremserStages(S_STEAM, STRENGTH_LEFT), 1)} ideal stages, so {STEAM.n1}.  To leave 0.1 %, enough for the limit without any further step, takes {f(kremserStages(S_STEAM, LIMITS.codHigh / W_ANILINE.cod), 1)}, so {STEAM.nLimit}.  The steam is the same.</Text>
      <Text size="sm">Why does the aniline come back?  The condensate holds {f(100 * STEAM.condensate, 0)} % of aniline, and water at 40 °C can keep only {f(100 * STEAM.sat, 0)} %.  So it parts into two layers.  The aniline layer goes to the product and the water layer to the top of the tower.</Text>
      <Text size="sm">What leaves at the bottom?  The feed and all the steam, now water: {f(STEAM.m3, 1)} m³/h in the place of {f(W_ANILINE.m3, 1)}.  At {f(100 * STRENGTH_LEFT, 0)} % of the old strength it still carries {f(STEAM.lost, 1)} kg/h of aniline.  The other {f(STEAM.back, 1)} are recovered, for {f(STEAM.perKg, 0)} kg of steam per kilogram.</Text>
    </Card>
  );
}

// ---- section 6 ------------------------------------------------------------------------------------------------------

function CalciumCard(): JSX.Element {
  return (
    <Card id="calcium" title="Example 7. Calcium in, calcium out"
      marks={<>{runMark(FLASH, "a hard water rich in carbon dioxide, let down to 1 bar at 40 °C")}{runMark(SETTLE, "a slurry of calcium carbonate: the strength of the mud")}{pageMark("the sum, the percentages and the volume of mud")}</>}>
      <CalciumFigure />
      <Text size="sm">The balance: {f(1000 * CALCITE.dissolved, 2)} mol/h stay dissolved and {f(1000 * CALCITE.solid, 2)} mol/h become solid.  The sum is {f(1000 * (CALCITE.dissolved + CALCITE.solid), 2)} mol/h, what came in.  In {f(CALCITE.waterKg / 1000, 2)} tonnes of water per hour this lowers the calcium from {f(CALCIUM.before, 0)} to {f(CALCIUM.after, 0)} mg/kg.  A little more than half is gone, and the rest is what the water can still dissolve.</Text>
      <Text size="sm">The solid weighs {f(1000 * CALCITE.solid, 2)} × {f(CALCITE.mw, 1)} g = {f(CALCIUM.calcite, 2)} kg/h.  A thickener that brings such a mud to {f(THICKENER.under, 0)} kg/m³ turns it into {f(SLUDGE_L, 1)} liters per hour.  Of each liter of mud, {f(1000 * (1 - THICKENER.under / THICKENER.rhoS), 0)} mL are still water.</Text>
    </Card>
  );
}

// ---- sections 7 and 8 ---------------------------------------------------------------------------------------------------

const AgeKnob = ({ age, setAge }: { age: number; setAge: (v: number) => void }): JSX.Element => (
  <Box><Text size="xs">sludge age, days</Text>
    <Box style={{ overflowX: "auto", maxWidth: "100%" }}><SegmentedControl size="xs" aria-label="sludge age, days" value={String(age)} data={BASIN.map((r) => String(r.age))} onChange={(v) => setAge(Number(v))} /></Box>
  </Box>
);

function AgeCard({ age, setAge }: { age: number; setAge: (v: number) => void }): JSX.Element {
  const r = basin(age), gone = r.X === 0, x5 = basin(5);
  return (
    <Card id="age" title="Example 8. The age of the sludge sets what is left"
      marks={<>{basinMark("nine sludge ages, each run until nothing changed, and three more feeds at 5 days")}{pageMark("washout and the outlet by hand")}</>}>
      <AgeKnob age={age} setAge={setAge} />
      <AgeFigure age={age} />
      <Text size="sm" data-reading="">{gone
        ? `At ${age} days the organisms are lost faster than they double.  The run ends with none of them, and the feed leaves with its ${FEED} mg/L.`
        : `At ${age} days the water leaves with ${g(r.S, 3)} mg/L, ${f(100 * (1 - r.S / FEED), 1)} % less than it brought, and the tank holds ${f(r.X, 0)} mg/L of organisms, counted as oxygen demand.  The tank has to be ${k(r.volume, 3)} m³.`}</Text>
      <Text size="sm">Find washout by hand.  With the full feed of {FEED} mg/L the organisms grow at {f(KIN.muMax, 1)} × {FEED}/({f(KIN.Ks, 1)} + {FEED}) − {g(KIN.decay, 2)} = {f(growth(FEED), 2)} per day.  They need 1/{f(growth(FEED), 2)} = {f(T_WASHOUT, 2)} days, or {f(24 * T_WASHOUT, 1)} hours.  The runs agree: none are left at 0.2 days, and they hold on at 0.3.</Text>
      <Text size="sm">Now an age of 5 days.  Above the line: {f(KIN.Ks, 1)} × (1 + {g(KIN.decay, 2)} × 5) = {f(KIN.Ks * (1 + 5 * KIN.decay), 1)}.  Below: 5 × ({f(KIN.muMax, 1)} − {g(KIN.decay, 2)}) − 1 = {f(5 * (KIN.muMax - KIN.decay) - 1, 1)}.  The quotient is {f(leftAt(5), 2)} mg/L, and the run gives {f(x5.S, 2)}.  The feed appears nowhere:</Text>
      <Grid id="strength" head={["feed, mg/L", "left, mg/L", "organisms, mg/L", "oxygen, kg/h"]} rows={STRENGTH.map((q) => [k(q.feed, 4), f(q.S, 2), k(q.X, 3), f(q.oxygen, 1)])} />
    </Card>
  );
}

function SettlerCard(): JSX.Element {
  const r = basin(5), s = settler(r);
  return (
    <Card id="settler" title="Example 9. What a settler saves"
      marks={<>{basinMark("the tank at 5 days")}{declared(`${k(X_HELD, 4)} mg/L of dry organisms held in the tank, inside the 1500 to 3000 of the same source; a settler that loses none`)}{pageMark("masses, volume and time")}</>}>
      <Text size="sm">The tank of 5 days holds {k(r.volume, 5)} m³ × {f(r.X / 1000, 4)} kg/m³ = {k(s.cod, 3)} kg of oxygen demand in its organisms.  Divide by {DECK.oxygenPerVss}, the grams of oxygen that burn a gram of dry organisms, and it is {k(s.vss, 3)} kg of dry mass.</Text>
      <Text size="sm">The kinetics asks for this mass and for its age of 5 days.  It does not ask for the water around it.  A settler sends the organisms back, and they can be held at {k(X_HELD, 4)} mg/L.  Then {k(s.vss, 3)}/{f(X_HELD / 1000, 1)} = {k(s.m3, 2)} m³ are enough.  The tank is {f(r.volume / s.m3, 0)} times smaller.  The water stays {f(s.hours, 1)} hours and the organisms 5 days.</Text>
      <Text size="sm">Where does the 1.42 come from?  Dry organisms are written C₅H₇NO₂.  C₅H₇NO₂ + 5 O₂ → 5 CO₂ + 2 H₂O + NH₃, and 5 × 32.00/113.1 gives {f(COD_CELLS, 2)}.  Rounding explains the difference.</Text>
      <Text size="sm">One more number tells an operator how hungry the sludge is: the daily food for each kilogram of organisms.  Here it is {k(24 * arrives(r), 4)}/{k(s.vss, 3)} = {f(loading(r), 2)} kg per kg and day.</Text>
    </Card>
  );
}

function SplitCard({ age, setAge }: { age: number; setAge: (v: number) => void }): JSX.Element {
  const r = basin(age), two = basin(2), old = basin(20);
  return (
    <Card id="split" title="Example 10. Fifty kilograms an hour, counted twice"
      marks={<>{basinMark("oxygen used and organisms that leave, at steady state")}{pageMark("the sums and the solids over the edge")}</>}>
      <AgeKnob age={age} setAge={setAge} />
      <BarsFigure age={age} />
      <Text size="sm" data-reading="">At {age} days: {f(r.S * FLOW / 1000, 2)} kg/h stay in the water, {f(r.sludge, 2)} leave as sludge and {f(r.oxygen, 2)} are burned.  The sum is {f(r.S * FLOW / 1000 + r.sludge + r.oxygen, 2)} kg/h, and {f(arrives(r), 0)} came in.</Text>
      <Text size="sm">Compare two plants.  At 2 days each kilogram removed takes {f(oxygenShare(two), 2)} kg of oxygen and leaves {f(1 - oxygenShare(two), 2)} kg of oxygen demand as sludge.  At 20 days it takes {f(oxygenShare(old), 2)} kg and leaves {f(1 - oxygenShare(old), 2)}.  In dry mass the sludge falls from {f(two.sludge / DECK.oxygenPerVss, 1)} to {f(old.sludge / DECK.oxygenPerVss, 1)} kg/h.</Text>
      <Text size="sm">Then the edge of the settler.  At the top of the allowed range, {LIMITS.tssHigh} mg/L of organisms escape.  They bring {LIMITS.tssHigh} × {DECK.oxygenPerVss} = {f(PATH.solids, 0)} mg/L of oxygen demand.  At 5 days only {f(basin(5).S, 1)} mg/L are dissolved.  A better settler now helps more than a larger basin.</Text>
    </Card>
  );
}

// ---- section 9 --------------------------------------------------------------------------------------------------------------

function DecisionCard(): JSX.Element {
  return (
    <Card id="decision" title="Example 11. The route, with its numbers"
      marks={<>{runMark(PLANT, "the water that leaves the plant, and its volatility at the boiling point")}{read(`a culture that degraded up to ${CULTURE} mg/L of aniline, Wang et al. (2003); growth values of sewage, Moore (2020)`)}{pageMark("the steam of Example 6, then a basin at 5 days")}</>}>
      <PathFigure />
      <Grid id="route" head={["step", "on the aniline water", "because"]} rows={[
        ["recover with steam", `yes: ${STEAM.n1} ideal stages, ${f(STEAM.kg / 1000, 1)} t/h of steam`, `${f(STEAM.back, 1)} kg/h of product come back`],
        ["neutralize", "no", "no strong acid or base in it"],
        ["take out solids", "no", "nothing in it precipitates"],
        ["biological basin", `yes: about ${f(PATH.m3, 0)} m³ and ${f(PATH.oxygen, 1)} kg/h of oxygen`, `${g(PATH.aniline, 2)} mg/L of aniline is within reach of an adapted sludge`],
        ["polish on carbon", "in reserve", "for days when the basin is ill"],
      ]} />
      <Text size="sm">Follow the numbers.  Of {k(W_ANILINE.cod, 2)} mg/L the steam leaves 1 %: {f(PATH.cod, 0)} mg/L of oxygen demand, or {g(PATH.aniline, 2)} mg/L of aniline.  That is just below the {CULTURE} mg/L of the published culture.  The volume of the basin comes from Example 9, with {f(PATH.load, 1)} kg/h in the place of 50.</Text>
      <Text size="sm">What does a kilogram of aniline cost to remove?  With steam, {f(STEAM.perKg, 0)} kg of steam, and the aniline is there to sell.  In a basin, {f(BURNED.oxygen, 1)} kg of oxygen blown in as air, and {f(BURNED.vss, 1)} kg of dry sludge to get rid of.</Text>
      <Text size="sm">Without the recovery, the same basin would have to take {k(RAW.aniline, 1)} mg/L of aniline, {f(RAW.aniline / CULTURE, 0)} times what the culture was shown to bear.  On paper it would need {k(RAW.m3, 2)} m³ and {f(RAW.oxygen, 0)} kg/h of oxygen.  In practice it would die.</Text>
      <Text size="sm">At the end the dissolved part is about {f(PATH.S, 0)} mg/L, and the escaping solids may add {f(PATH.solids, 0)}.  Together they stay below {LIMITS.codHigh}.  The first number is the size to expect if aniline were as easy to eat as sewage.</Text>
    </Card>
  );
}

// ---- problems --------------------------------------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const m99 = doseRow("mixed", 0.99), m1 = doseRow("mixed", 1), m101 = doseRow("mixed", 1.01), m9 = doseRow("mixed", 0.9), a = strip(20, 6), tall = strip(20, 20), more = strip(30, 6), one = basin(5), two = STRENGTH.find((r) => r.feed === 1000)!, half = leftAt(2.5);
  const low = 0.9 + 0.09 * (6 - m9.pH) / (m99.pH - m9.pH);
  const list: { id: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: `The acetone plant sends out ${f(W_ACETONE.kg, 0)} kg/h of water with ${f(W_ACETONE.organic, 1)} kg/h of isopropanol, C₃H₈O.  Find the oxygen demand per gram, the load, the concentration, the efficiency for ${LIMITS.codHigh} mg/L and the load per year.`,
      a: <>C₃H₈O + 4.5 O₂ → 3 CO₂ + 4 H₂O.  Per gram: 4.5 × 32.00/60.10 = {f(COD_PROPANOL, 2)} g.  The load is {f(W_ACETONE.organic, 1)} × {f(COD_PROPANOL, 2)} = {f(W_ACETONE.load, 1)} kg/h.  The water fills {f(W_ACETONE.m3, 3)} m³/h, so it holds {k(W_ACETONE.cod, 3)} mg/L.  The efficiency is 1 − {LIMITS.codHigh}/{k(W_ACETONE.cod, 3)} = {f(100 * needed(W_ACETONE.cod, LIMITS.codHigh), 1)} %.  In {HOURS} hours it is {f(perYear(W_ACETONE.load), 0)} tonnes, above the {LIMITS.codLoad} of the decision.  The flow is small and the water is as strong as the aniline water: recover first.  {runMark(ACETONE_PLANT, "flow and composition of its waste water")}</> },
    { id: "p2", q: `The half-acetic water of Example 4 has pH ${f(m9.pH, 1)} at a dose of 0.9, ${f(m99.pH, 1)} at 0.99, ${f(m1.pH, 1)} at the full dose and ${f(m101.pH, 1)} at 1.01.  Which doses keep it between pH 6 and 9?  Compare with the strong acid.`,
      a: <>The lower edge lies between 0.9 and 0.99.  A straight line between the two points gives {f(low, 2)}, and the true curve bends upward, so the edge is a little higher.  The upper edge is just past the full dose: at 1.01 the water already stands at {f(m101.pH, 1)}.  The window is several percent of the dose wide.  For the strong acid it was {f(100 * (doseGap(6) + doseGap(9)), 3)} %.  The acetic acid is a brake on the pH, and a permit for oxygen demand will still ask for its removal.</> },
    { id: "p3", q: `A stripper works with ${a.gas} kmol/h of gas and removes ${f(100 * removed(a), 0)} % of the ammonia.  The foreman wants 14 more stages.  What do they bring, and what would half as much gas again bring?`,
      a: <>The stripping factor is {f(factor(20), 2)}, below one.  With 20 stages the removal is {f(100 * removed(tall), 0)} %, against a ceiling of {f(100 * factor(20), 0)} %.  With {more.gas} kmol/h and the old 6 stages the factor is {f(factor(30), 2)} and the run removes {f(100 * removed(more), 0)} %.  The gas is worth more than the steel.  Warmer water would do the same, because K rises with temperature.</> },
    { id: "p4", q: `A basin runs at 5 days of sludge age.  First the feed doubles in strength, to ${k(two.feed, 4)} mg/L.  Then, back at ${FEED} mg/L, the flow doubles through the same tank without a settler.  Find the oxygen demand left in both cases, and the oxygen in the first.`,
      a: <>The strength does not appear in the formula, so {f(two.S, 1)} mg/L are left, as before.  The organisms and the oxygen follow the load: {f(one.oxygen, 1)} becomes {f(two.oxygen, 1)} kg/h.  Can the blowers do that?  Twice the flow halves the age to 2.5 days: {f(KIN.Ks, 1)} × (1 + {g(KIN.decay, 2)} × 2.5)/(2.5 × {f(KIN.muMax - KIN.decay, 2)} − 1) = {f(half, 1)} mg/L.  The outlet nearly doubles and is still low.  What moves the outlet is the flow, because it takes organisms away.</> },
  ];
  return (
    <Card id="problems" title="Four problems, each with its solution" marks={<>{runMark(ACID, "the mixed acid of Problem 2")}{runMark(STRIPPER, "Problem 3")}{basinMark("Problem 4")}{pageMark("each solution shows its working")}</>}>
      {list.map((p, i) => (
        <Box key={p.id} data-problem={p.id}>
          <Text size="sm"><b>{i + 1}.</b> {p.q}</Text>
          <details><summary style={{ cursor: "pointer" }}><Text span size="sm">Worked solution</Text></summary><Text component="div" size="sm" mt={4}>{p.a}</Text></details>
        </Box>
      ))}
    </Card>
  );
}

// ---- the chapter ----------------------------------------------------------------------------------------------

const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
  ({ id, title: EFFLUENT_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function EffluentTreatmentTool(): JSX.Element {
  const [age, setAge] = useState(5);
  const doc: LessonDoc = {
    form: "handbook",
    title: EFFLUENT_TITLE,
    question: EFFLUENT_OPENING,
    openingNumber: (
      <Text component="div" size="sm" data-opening-number="">
        The water holds {k(W_ANILINE.cod, 2)} mg/L of oxygen demand, and a European limit for a chemical plant is {LIMITS.codHigh}: {f(100 * needed(W_ANILINE.cod, LIMITS.codHigh), 1)} % has to go.  About {f(STEAM.kg / 1000, 1)} t/h of steam in a tower of {STEAM.n1} ideal stages bring {f(STEAM.back, 1)} of the {f(W_ANILINE.organic, 1)} kg/h of aniline back to the product.  A small biological basin deals with the last {f(STEAM.lost, 1)}. {runMark(PLANT, "flow, composition and volatility")}{read("the limit, Decision (EU) 2016/902")}{pageMark("oxygen demand, steam and stages")}
      </Text>
    ),
    steps: EFFLUENT_STEPS, quiz: EFFLUENT_QUIZ, limits: EFFLUENT_LIMITS, predictions: [],
    blocks: [
      section("what-leaves", 1, bench(<StreamsBench />)),
      section("limit-and-load", 2, bench(<DemandCard />), bench(<EfficiencyFigure />), bench(<LimitCard />)),
      section("first-step", 3, bench(<TrainFigure />), bench(<LossCard />)),
      section("neutralize", 4, bench(<DoseCard />)),
      section("strip", 5, bench(<AmmoniaCard />), bench(<SteamCard />)),
      section("solid", 6, bench(<CalciumCard />)),
      section("basin", 7, bench(<AgeCard age={age} setAge={setAge} />), bench(<SettlerCard />)),
      section("oxygen-or-sludge", 8, bench(<SplitCard age={age} setAge={setAge} />)),
      section("decision", 9, bench(<DecisionCard />)),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="effluent-treatment" doc={doc} />;
}

export default EffluentTreatmentTool;
