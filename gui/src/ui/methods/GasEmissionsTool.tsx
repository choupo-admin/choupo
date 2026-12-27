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
  GasEmissionsTool -- the chapter "Gas emissions" (tool id `gas-emissions`;
  BACKLOG C206), handbook form, sister of `effluent-treatment`.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Streams of plants, flames,
  heats, thermal oxides, the cooled gas, the packed bed, the filter and the
  adsorber are native runs, stored in gasEmissionsTable.json.  Concentrations,
  the reference oxygen, the destruction asked for, returned heat, ice and least
  work are page arithmetic (gasEmissionsFacts.ts).  DECLARED: the 99.99 %
  destruction of benzene, marked wherever a residue of benzene is shown.
\*---------------------------------------------------------------------------*/

import { Box, SegmentedControl, Stack, Table, Text, Title } from "@mantine/core";
import { useState } from "react";

import {
  AIR_PER_KG, BEST, BURN, CARBON_OF, CARBON_SHARE, CLOCK, CO2_KG, CO2_PER_KG, CP_MEAN, DESTROYED, DUST, DUST_NEEDED, EPA, FLASH, FLASH_ACETONE, FLASH_DRY, FLASH_MG, FREEZE, FUEL, FURNACE_AIR_PER_KG, G_NO, HEAT_OF, HOLD, HYDROGEN_MW, ICE, LEAN, LEL, LEL_G, LEVELS, LINE, M, METHANE_KW, MOLAR, NH3_WT, NO_AT, NO_BY_HAND, NOX_PPM, PURGE, PURGE_BENZENE, PURGE_DRY, PURGE_MG, QUARTER_G, SHARED, SLIP_PPM, STOICH_O2, V0, V_REF, VENT_NM3, VESSELS, WASH, WATER_KG, WATER_PER_KG,
  bought, burn, clock, cold, coldLine, corrected, f, fromPpm, g, handFlame, heat, heightFor, k, kelvin, leastWork, left, mustDestroy, nearIce, nh3Mg, noxMg, perMeter, reaches, recovered, sci, selfSustaining, unburned, vessel, wash,
} from "./gasEmissionsFacts.js";
import { ClockFigure, ColdFigure, FlameFigure, GasesFigure, LeanFigure, OxygenFigure, StackFigure, TrainsFigure, WashFigure, WindowFigure } from "./GasEmissionsFigures.js";
import { GAS_LIMITS, GAS_OPENING, EMISSION_QUIZ, EMISSION_STEPS, GAS_TITLE } from "./gasEmissionsLesson.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const HDA = "plant/hda", ACETONE = "plant/acetonePlant", AMMONIA = "plant/ammoniaPEQ_baseCase", FLAME = "steady/gibbs/gibbs05_adiabatic_flame", POST = "batch/combustion/nox01_zeldovich_postflame", DENOX = "batch/combustion/nox02_millerbowman_denox";
const TOWER = "steady/absorption/packedAbsorber02_NH3_air_water_adiabatic", CYCLONE = "steady/gas-solid/cyclone01_dust_removal", BAG = "steady/gas-solid/bagFilter01_dust", BED = "steady/separation/tsa01_co2_twin_bed";
const runMark = (of: string, note: string): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: of, commit: "stored results" }} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const declared = (note: string): JSX.Element => <OriginMark of="assumption" note={note} />;
const read = (note: string): JSX.Element => <OriginMark of="reference" note={note} />;
const DECISION = "Decision (EU) 2022/2427: daily average or average over the sampling period";
const gone = declared(`${f(100 * DESTROYED, 2)} % of the benzene destroyed: typed into the runs, not found by them`);

function Card({ id, title, marks, children }: { id: string; title: string; marks: React.ReactNode; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Title order={5}>{title}</Title>
      <Box>{marks}</Box>
      <Stack gap={8} mt={6}>{children}</Stack>
    </Box>
  );
}

/** The first column stays in view while a wide table slides. */
const FIRST = { position: "sticky", left: 0, background: "var(--mantine-color-body)", zIndex: 1 } as const;
function Grid({ id, head, rows, mark }: { id: string; head: readonly string[]; rows: readonly (readonly string[])[]; mark?: string }): JSX.Element {
  return (
    <Box style={{ overflowX: "auto", maxWidth: "100%" }}>
      <Table withTableBorder withColumnBorders fz="xs" data-table={id}>
        <Table.Thead><Table.Tr>{head.map((h, i) => <Table.Th key={h} style={i ? undefined : FIRST}>{h}</Table.Th>)}</Table.Tr></Table.Thead>
        <Table.Tbody>{rows.map((r) => <Table.Tr key={r[0]} data-row={r[0]} style={r[0] === mark ? { fontWeight: 700, background: "var(--mantine-color-default-hover)" } : undefined}>{r.map((c, i) => <Table.Td key={head[i]} style={i ? undefined : FIRST}>{c}</Table.Td>)}</Table.Tr>)}</Table.Tbody>
      </Table>
    </Box>
  );
}

/** Buttons and folds tall enough for a finger. */
const FINGER = { label: { minHeight: 40, display: "flex", alignItems: "center", justifyContent: "center" } } as const, FOLD = { cursor: "pointer", minHeight: 40, lineHeight: "40px" } as const;
const Knob = ({ name, value, data, set }: { name: string; value: number; data: readonly number[]; set: (v: number) => void }): JSX.Element => (
  <Box><Text size="xs">{name}</Text>
    <Box style={{ overflowX: "auto", maxWidth: "100%" }}><SegmentedControl size="xs" styles={FINGER} aria-label={name} value={String(value)} data={data.map(String)} onChange={(v) => set(Number(v))} /></Box>
  </Box>
);

// ---- section 1 -------------------------------------------------------------------------------------------

const GasesBench = (): JSX.Element => (
  <Box><Box>{runMark(HDA, "its purge")}{runMark(ACETONE, "the gas of its flash drum, before the absorber")}{runMark(AMMONIA, "its flash gas")}{pageMark("shares by mass")}</Box><GasesFigure /></Box>
);

function UnitsCard(): JSX.Element {
  return (
    <Card id="units" title="Example 1. From kilograms per hour to milligrams per normal cubic meter"
      marks={<>{runMark(HDA, "flow and composition of the purge")}{runMark(ACETONE, "flow and composition of the gas")}{pageMark("volumes and concentrations")}</>}>
      <Text size="sm">The purge is {f(PURGE_DRY, 2)} kmol/h of dry gas.  Each kilomole fills {MOLAR} normal cubic meters, so it is {f(PURGE_DRY, 2)} × {MOLAR} = {k(PURGE_DRY * MOLAR, 4)} Nm³/h.  It carries {f(PURGE.kmol.benzene, 3)} × {f(PURGE.mw.benzene, 1)} = {f(PURGE_BENZENE, 1)} kg/h of benzene.  Divide: {k(PURGE_MG, 3)} mg/Nm³.  The upper level is {LEVELS.benzene[1]}.</Text>
      <Text size="sm">The acetone gas is {f(FLASH_DRY + FLASH.kmol.water, 2)} kmol/h, and {f(FLASH.kmol.water, 2)} of them are water, which does not count.  The {f(FLASH_DRY, 2)} kmol/h left fill {k(FLASH_DRY * MOLAR, 3)} Nm³/h and carry {f(FLASH_ACETONE, 0)} kg/h of acetone: {k(FLASH_MG, 3)} mg/Nm³.</Text>
      <Text size="sm">Solvents share one level, counted as carbon.  Acetone is C₃H₆O.  Of its {f(M.acetone, 1)} g per mole, 3 × 12.01 = {f(3 * M.C, 1)} are carbon, a part of {f(CARBON_SHARE, 2)}.  The level of {LEVELS.tvoc[1]} mg of carbon is then {f(LEVELS.tvoc[1] / CARBON_SHARE, 0)} mg of acetone in each cubic meter.</Text>
      <Text size="sm">Count this gas in carbon too.  The acetone gives {k(CARBON_OF.acetone, 3)} mg/Nm³.  The gas also carries {f(FLASH.kmol.isopropanol, 3)} kmol/h of isopropanol, with three carbon atoms as well, and that adds {k(CARBON_OF.isopropanol, 3)}.  Together they are {k(CARBON_OF.acetone + CARBON_OF.isopropanol, 3)}, the number from which Example 8 starts.</Text>
      <Text size="sm">Both gases stand more than ten thousand times above their levels.  A step that removes 99 % leaves each of them hundreds of times too high.</Text>
    </Card>
  );
}

// ---- sections 2 and 3 ----------------------------------------------------------------------------------------

const RATIO_SET = [1.2, ...BURN.map((r) => r.ratio)];

function OxygenCard({ ratio, setRatio }: { ratio: number; setRatio: (v: number) => void }): JSX.Element {
  const a = left(1.2), r = left(ratio), c = left(4);
  return (
    <Card id="oxygen" title="Example 2. The same benzene at seven amounts of air"
      marks={<>{runMark(FLAME, "a reactor with four combustion reactions at 850 °C, fed with the purge and air")}{gone}{pageMark("concentrations and their correction")}</>}>
      <Knob name="air ratio" value={ratio} data={RATIO_SET} set={setRatio} />
      <OxygenFigure ratio={ratio} />
      <Text size="sm" data-reading="">With {ratio} times the air it needs the purge makes {k(r.dry * MOLAR, 4)} Nm³/h of dry gas with {f(r.o2, 2)} % of oxygen.  With 99.99 % destroyed, as declared, the benzene reads {f(r.mg, 4)} mg/Nm³.  Corrected: {f(r.mg, 4)} × (21 − 3)/(21 − {f(r.o2, 2)}) = {f(corrected(r.mg, r.o2), 3)}.</Text>
      <Text size="sm">Check the first and the last run by hand.  At 1.2: {f(a.mg, 4)} × 18/{f(21 - a.o2, 2)} = {f(corrected(a.mg, a.o2), 3)}.  At 4: {f(c.mg, 4)} × 18/{f(21 - c.o2, 2)} = {f(corrected(c.mg, c.o2), 3)}.  The reactor knows nothing of the formula, and the two agree.</Text>
      <Text size="sm">The volumes agree as well.  Just enough air makes {f(V0, 1)} kmol/h of dry gas: {f(BURN[2]!.co2, 1)} of carbon dioxide and {f(STOICH_O2 * 79 / 21, 1)} of nitrogen.  At 3 % of oxygen it is {f(V0, 1)} × 21/18 = {f(V_REF, 1)} kmol/h.</Text>
    </Card>
  );
}

function DestroyCard({ ratio, setRatio }: { ratio: number; setRatio: (v: number) => void }): JSX.Element {
  const rows = [["furnace, corrected to 3 % oxygen", V_REF], ["oxidizer, 2.5 times the air", burn(2.5).dry], ["oxidizer, 4 times the air", burn(4).dry]] as const, mg = V_REF * MOLAR / 1000;
  return (
    <Card id="destroy" title="Example 3. The destruction that the level asks for"
      marks={<>{runMark(FLAME, "gas of the burned purge")}{gone}{read(`${DECISION}; temperatures of the EPA manual`)}{pageMark("the efficiency")}</>}>
      <Knob name="air ratio" value={ratio} data={RATIO_SET} set={setRatio} />
      <StackFigure ratio={ratio} />
      <Grid id="destroy" head={["burned in", "dry gas that counts, Nm³/h", "benzene if none of it burned, mg/Nm³", `must be destroyed for ${LEVELS.benzene[1]} mg/Nm³`]} rows={rows.map(([n, d]) => [n, k(d * MOLAR, 4), k(unburned(d), 3), `${f(100 * mustDestroy(d), 3)} %`])} />
      <Text size="sm">In an oxidizer with 2.5 times the air: {f(PURGE_BENZENE, 1)} kg/h in {k(burn(2.5).dry * MOLAR, 4)} Nm³/h is {k(unburned(burn(2.5).dry), 4)} mg/Nm³.  Then 1 − {LEVELS.benzene[1]}/{k(unburned(burn(2.5).dry), 4)} = {f(mustDestroy(burn(2.5).dry), 5)}.</Text>
      <Text size="sm">In a furnace the gas is counted at 3 % of oxygen: {k(V_REF * MOLAR, 4)} Nm³/h, whatever the air.  Then {k(unburned(V_REF), 4)} mg/Nm³, and 1 − {LEVELS.benzene[1]}/{k(unburned(V_REF), 4)} = {f(mustDestroy(V_REF), 5)}.  Only {f(mg, 1)} g/h may leave.  A furnace that destroyed just {f(100 * mustDestroy(burn(2.5).dry), 3)} % would read {f(unburned(V_REF) * (1 - mustDestroy(burn(2.5).dry)), 1)} mg/Nm³.</Text>
      <Text size="sm">In the oxidizer, four times the air makes the demand look milder.  It is the dilution that pays: {f(burn(4).dry * MOLAR / 1000, 0)} g/h may leave in the place of {f(burn(2.5).dry * MOLAR / 1000, 0)}.  In the furnace, air buys nothing.</Text>
      <Text size="sm">Is the demand within reach?  The manual quotes {k(kelvin(EPA.benzeneF), 4)} K and one second for 99.99 % of benzene, by calculation.  For real units it gives {EPA.fieldPercent} % at {k(kelvin(EPA.fieldF), 4)} K and {EPA.fieldS} s.  Both demands lie between the two.  The {f(100 * DESTROYED, 2)} % typed into the runs would meet both, and the {EPA.fieldPercent} % would meet neither.  Time and mixing decide, and the stack is measured.</Text>
    </Card>
  );
}

function FlameCard({ ratio, setRatio }: { ratio: number; setRatio: (v: number) => void }): JSX.Element {
  const r3 = left(3), b3 = burn(3), at = burn(Math.max(2, ratio)), b = burn(2.5);
  return (
    <Card id="flame" title="Example 4. Air, carbon dioxide and the temperature by hand"
      marks={<>{runMark(FLAME, "the purge and air at 25 °C, adiabatic equilibrium, six air ratios; and cooled to 150 °C")}{pageMark("oxygen, carbon and a heat balance")}</>}>
      <Knob name="air ratio" value={at.ratio} data={BURN.map((q) => q.ratio)} set={setRatio} />
      {ratio !== at.ratio && <Text size="sm" data-no-run="">Examples 2 and 3 stand at an air ratio of {ratio}.  So hot a flame leaves the range of the heat capacities, and this example is not calculated there.  It shows its first recorded point, {at.ratio}.</Text>}
      <FlameFigure ratio={at.ratio} />
      <Text size="sm" data-reading="">At {at.ratio} times the air the gas reaches {k(at.t, 4)} K.  It is {k(at.dry * MOLAR, 4)} Nm³/h of dry gas with {f(at.o2, 1)} % of oxygen and {f(100 * at.co2 / at.dry, 1)} % of carbon dioxide.</Text>
      <Text size="sm">How much air?  Methane takes 2 moles of oxygen, benzene 7.5, toluene 9 and hydrogen half of one.  For the {k(PURGE.kg, 4)} kg/h of purge that is {f(STOICH_O2, 1)} kmol/h of oxygen, or {f(STOICH_O2 / 0.21, 0)} of air.  At 2.5 times it is {k(b.air, 4)} kmol/h, {f(AIR_PER_KG, 0)} kg for each kilogram of purge.</Text>
      <Text size="sm">How much carbon dioxide?  Count carbon atoms: {f(PURGE.kmol.CH4, 2)} + 6 × {f(PURGE.kmol.benzene, 3)} + 7 × {f(PURGE.kmol.toluene, 3)} = {f(b.co2, 2)} kmol/h, or {k(CO2_KG, 4)} kg/h, {f(CO2_PER_KG, 2)} kg for each kilogram of purge.  More air does not change it.</Text>
      <Text size="sm">How hot?  Think in two steps.  First the cold mixture is heated to 850 °C, and then it burns there.  At 2.5 times the air the first step takes {f(left(2.5).warm / 1000, 2)} MW for {k(left(2.5).feed, 4)} kmol/h, which is {f(CP_MEAN, 1)} J for each mole and kelvin.  The second gives {f(left(2.5).react / 1000, 2)} MW.  Now take three times the air, {k(r3.feed, 4)} kmol/h, with the same heat capacity: {f(r3.react / 1000, 2)} MW warm it by {f(handFlame(3) - 298.15, 0)} K, to {k(handFlame(3), 4)} K.  The run says {k(b3.t, 4)}.</Text>
      <Text size="sm">What is it worth?  Cooled to 150 °C, the gas gives {f(heat(2.5, 423.15) / 1000, 2)} MW at 2.5 times the air and {f(heat(1.15, 423.15) / 1000, 2)} MW in a furnace at 3 % oxygen.  The difference leaves through the stack with the extra air.</Text>
    </Card>
  );
}

// ---- section 4 -----------------------------------------------------------------------------------------------------

function LeanCard(): JSX.Element {
  return (
    <Card id="lean" title="Example 5. Who pays for warming the air?"
      marks={<>{runMark(FLAME, "air with 1 to 20 g/Nm³ of acetone, adiabatic and held at 800 °C; methane alone")}{runMark(BED, "the strength of the gas from an adsorber")}{read("the explosive limit of acetone (NIOSH) and the quarter of it (EPA manual)")}{pageMark("the line, the fuel and the returned heat")}</>}>
      <LeanFigure />
      <Grid id="lean" head={["acetone, g/Nm³", "burned without help, K", `heat to hold ${k(HOLD, 4)} K, kW`]} rows={LEAN.map((r) => [String(r.g), f(r.t, 0), k(r.kW, 4)])} />
      <Text size="sm">The last column is a straight line: {k(LINE.a, 4)} − {f(LINE.b, 1)} × g.  The first number warms {k(VENT_NM3, 5)} Nm³/h of air, and the second is what one gram per cubic meter pays.</Text>
      <Text size="sm">Fuel at 1 g/Nm³.  One kilomole of methane per hour gives {f(METHANE_KW, 1)} kW.  So {k(LEAN[0]!.kW, 4)}/{f(METHANE_KW, 1)} = {f(FUEL.kmol, 1)} kmol/h, or {f(FUEL.kg, 0)} kg/h, for {f(LEAN[0]!.kg, 1)} kg/h of acetone: {f(FUEL.perKg, 0)} kg for one.  The true number is a little higher, because the methane has to be warmed as well.</Text>
      <Text size="sm">Without an exchanger the vent carries itself at {k(LINE.a, 4)}/{f(LINE.b, 1)} = {f(selfSustaining(), 1)} g/Nm³.  With 95 % of the heat returned it is 0.05 × {f(selfSustaining(), 1)} = {f(selfSustaining(0.95), 1)}.  That is {f(100 * selfSustaining(0.95) / LEL_G, 0)} % of the explosive limit.  The manual reports units that run without fuel from about {f(100 * EPA.regenerative[0], 0)} %.</Text>
      <Text size="sm">The limit itself: {LEL} % by volume is {LEL / 100} × {f(M.acetone, 1)}/{MOLAR} × 1000 = {f(LEL_G, 1)} g/Nm³, and a quarter of it is {f(QUARTER_G, 1)}.  To burn without fuel below that, the exchanger has to return at least 1 − {f(QUARTER_G, 1)}/{f(selfSustaining(), 1)} = {f(100 * (1 - QUARTER_G / selfSustaining()), 0)} % of the heat.</Text>
    </Card>
  );
}

// ---- section 5 -------------------------------------------------------------------------------------------------------

function OxideCard(): JSX.Element {
  const h = NO_BY_HAND, two = burn(2.5);
  return (
    <Card id="oxide" title="Example 6. The ceiling by hand, and the clock"
      marks={<>{runMark(FLAME, "equilibrium of the burned purge held at 1000 K")}{runMark(POST, "burned hydrogen and air held at seven temperatures, no radicals at the start")}{read("Gibbs energy of nitrogen oxide at 1000 K, NIST-JANAF tables")}{pageMark("the equilibrium constant and milligrams")}</>}>
      <ClockFigure />
      <Text size="sm">Take the purge with 2.5 times its air, held at 1000 K.  The Gibbs energy of making one mole of oxide is {f(G_NO, 1)} kJ.  So K = exp(−{k(1000 * G_NO, 3)}/(8.314 × 1000)) = {sci(h.K, 2)}.  The wet gas holds {f(h.n2, 3)} of nitrogen and {f(h.o2, 3)} of oxygen.  Then y = {sci(h.K, 2)} × √({f(h.n2, 3)} × {f(h.o2, 3)}) = {sci(h.wet / 1e6, 2)}, or {f(h.wet, 0)} ppm.  In dry gas that is {f(h.dry, 0)}, and the run gives {f(NO_AT[0]!.noPpm, 0)}.</Text>
      <Text size="sm">Held at the temperature of its own burned gas, {k(two.t, 4)} K, the ceiling is {k(two.noPpm, 3)} ppm.  In milligrams, counted as NO₂: {k(two.noPpm, 3)} × 46.0/{MOLAR} = {k(two.nox, 3)} mg/Nm³, {f(two.nox / LEVELS.noxOxidizer[1], 0)} times the upper level of {LEVELS.noxOxidizer[1]}.  This is a reference and not the emission.</Text>
      <Grid id="clock" head={["temperature, K", "ceiling, ppm", "after 1 s, ppm", "half the ceiling after"]} rows={CLOCK.map((r) => [String(r.t), k(r.top, 3), r.s1 < 0.1 ? sci(r.s1, 2) : r.s1 > 100 ? k(r.s1, 3) : g(r.s1, 2), r.half === null ? "more than 10 min" : `${g(r.half, 2)} s`])} />
      <Text size="sm">Read the table from the bottom.  At {k(clock(2125).t, 4)} K half the ceiling is there in {g(clock(2125).half!, 2)} s.  At {k(clock(1800).t, 4)} K it takes {g(clock(1800).half!, 2)} s, against the second or so that a gas spends in an oxidizer.  At 1300 K ten minutes make {g(clock(1300).s600, 1)} ppm.  So an oxidizer at that temperature makes its oxides in the flame of its burner, or not at all.</Text>
    </Card>
  );
}

// ---- section 6 --------------------------------------------------------------------------------------------------------

function WindowCard(): JSX.Element {
  const [t, setT] = useState(1275), v = vessel(t), start = vessel(1100), a = vessel(1225), b = vessel(1275), slip = nh3Mg(v.nh3), removed = 1 - v.nox / start.nox;
  return (
    <Card id="window" title="Example 7. The best removal and the best stack"
      marks={<>{runMark(DENOX, "seventeen vessels of a published flow reactor, a tenth of a second; those from 1100 K up are drawn")}{read(DECISION)}{pageMark("milligrams from parts per million")}</>}>
      <Knob name="temperature, K" value={t} data={VESSELS.map((r) => r.t)} set={setT} />
      <WindowFigure t={t} />
      <Text size="sm" data-reading="">At {k(t, 4)} K {removed < -0.005 ? `the oxides have grown by ${f(-100 * removed, 0)} %` : removed < 0.005 ? "the oxides have not changed" : `${f(100 * removed, 0)} % of the oxides are gone`}: {f(v.nox, 1)} ppm, or {f(noxMg(v.nox), 1)} mg/Nm³.  Of the ammonia {f(v.nh3, v.nh3 < 1 ? 2 : 1)} ppm are left, or {f(slip, 1)} mg/Nm³.  The slip is {slip <= LEVELS.slip[1] ? "within" : "above"} the {LEVELS.slip[1]} mg/Nm³ allowed, and the oxides are {noxMg(v.nox) <= LEVELS.noxOxidizer[1] ? "within" : "above"} {LEVELS.noxOxidizer[1]}.</Text>
      <Text size="sm">From ppm to milligrams: one ppm of a gas of molar mass M is M/{MOLAR} mg/Nm³.  For oxides counted as NO₂ that is 46.0/{MOLAR} = {f(fromPpm(1, M.NO2), 2)}, and for ammonia 17.0/{MOLAR} = {f(fromPpm(1, M.NH3), 2)}.  The slip allowed is {LEVELS.slip[1]}/{f(fromPpm(1, M.NH3), 2)} = {f(SLIP_PPM, 1)} ppm, and the oxides allowed are {LEVELS.noxOxidizer[1]}/{f(fromPpm(1, M.NO2), 2)} = {f(NOX_PPM, 1)} ppm.  The gas of these vessels is practically dry.</Text>
      <Text size="sm">Now compare two vessels.  At {a.t} K {f(100 * (1 - a.nox / start.nox), 0)} % of the oxides are gone, and {f(nh3Mg(a.nh3), 0)} mg/Nm³ of ammonia leave, {f(nh3Mg(a.nh3) / LEVELS.slip[1], 0)} times the slip allowed.  At {b.t} K {f(100 * (1 - b.nox / start.nox), 0)} % are gone and the ammonia is {f(nh3Mg(b.nh3), 1)} mg/Nm³.  The second meets both limits.  Where between 1250 and {b.t} K the slip falls below its limit, the runs do not say.</Text>
      <Text size="sm">Look also at the thin line.  Some of the nitrogen leaves as nitrous oxide, N₂O, {f(b.n2o, 0)} ppm at {b.t} K.  It is a strong greenhouse gas, and the level for oxides does not count it.</Text>
    </Card>
  );
}

// ---- section 7 -----------------------------------------------------------------------------------------------------------

function ColdCard(): JSX.Element {
  const rows = coldLine(2.6345).slice().reverse(), c = cold(253), w = cold(293), last = cold(183);
  return (
    <Card id="cold" title="Example 8. How cold, for how much, and is there ice?"
      marks={<>{runMark(ACETONE, "its flash gas cooled in one equilibrium stage on the plant's own liquid model, three pressures")}{read("freezing point of acetone, NIOSH")}{pageMark("the last degrees, least work and the pressure of ice")}</>}>
      <ColdFigure />
      <Grid id="cold" head={["temperature, K", "acetone back, %", "carbon left, mg/Nm³", "cooling, kW", "least work, cold at that temperature, kW"]} rows={rows.map((r) => [String(r.t), f(100 * r.back, r.back > 0.99 ? 2 : 1), k(r.carbon, 3), f(r.kW, 1), r.kW < 1 ? "0" : f(leastWork(r), 0)])} />
      <Text size="sm">The first wall is the good bargain: {f(recovered(w), 0)} kg/h come back at 293 K for {f(w.kW, 1)} kW, or {f(recovered(w) / w.kW, 1)} kg for each kilowatt-hour of cooling.  From 253 to 213 K the next {f(cold(213).kW - c.kW, 0)} kW bring {f(recovered(cold(213)) - recovered(c), 0)} kg/h.</Text>
      <Text size="sm">Where is the level reached?  In a plot of the logarithm against 1/T the points form a straight line.  The two coldest give {f(cold(193).carbon, 0)} mg at 193 K and {f(last.carbon, 0)} at 183.  Carried on, the line meets {LEVELS.tvoc[1]} mg at {f(reaches(LEVELS.tvoc[1]), 0)} K.  Acetone freezes at {f(FREEZE, 0)} K.  At 10 bar the level is met at {f(reaches(LEVELS.tvoc[1], 10), 0)} K, still {f(reaches(LEVELS.tvoc[1], 10) - 273.15, 0).replace("−", "")} degrees below zero.</Text>
      <Text size="sm" data-ice="">And the ice?  Pure water freezes at 273 K.  Here the liquid of the run at 253 K holds {f(100 * c.xWater, 0)} % of water in {f(100 * c.xAcetone, 0)} % of acetone by moles.  Over it the water vapor has {f(nearIce(c) * ICE(253), 0)} Pa.  Ice at that temperature has {f(ICE(253), 0)} Pa.  The liquid holds its water more tightly than ice would, so it can stay liquid.  At 183 K the ratio has grown from {f(nearIce(c), 1)} to {f(nearIce(last), 2)}, and nothing is left of the margin.  The run made no such test.  Where a cold wall meets wet gas before the acetone has condensed, ice can form.</Text>
      <Text size="sm">Cold is bought with work.  With all the heat taken out at 213 K, it is at least {f(cold(213).kW, 1)} × (298/213 − 1) = {f(leastWork(cold(213)), 1)} kW.  A first wall at a higher temperature lowers it, and a real machine takes two or three times the least.</Text>
    </Card>
  );
}

// ---- section 8 -------------------------------------------------------------------------------------------------------------

function WashCard(): JSX.Element {
  const four = wash(4), [lo, hi] = LEVELS.nh3;
  return (
    <Card id="wash" title="Example 9. One more meter"
      marks={<>{runMark(TOWER, "gas with 5 % of ammonia, 0.6 m of diameter, 50 mm metal rings, six runs")}{read(DECISION)}{pageMark("the slope, the height and the water")}</>}>
      <WashFigure />
      <Grid id="wash" head={["bed, m", "water, kmol/h", "ammonia out, g/h", "mg/Nm³", "left, %"]} rows={WASH.map((r) => [`${r.height}${r.water === 120 ? "" : ", more water"}`, String(r.water), g(r.gh, 3), g(r.mg, 3), g(100 * r.gh / 1000 / r.inKg, 2)])} />
      <Text size="sm">From 4 to 5 m the outlet falls from {f(four.mg, 2)} to {f(wash(5).mg, 2)}: a factor of {f(perMeter(4), 1)}.  To reach {hi} mg/Nm³ the bed needs ln({f(four.mg, 2)}/{hi})/ln({f(perMeter(4), 1)}) = {f(heightFor(hi) - 4, 2)} m more, so {f(heightFor(hi), 1)} m.  To reach {lo} it needs {f(heightFor(lo) - 4, 2)} m more, so {f(heightFor(lo), 1)} m.  Between the two ends of the range lie {f(100 * (heightFor(lo) - heightFor(hi)), 0)} cm of rings.</Text>
      <Text size="sm">Then the water.  {k(WATER_KG, 4)} kg/h take up {f(four.nh3Kg, 1)} kg/h of ammonia, {f(WATER_PER_KG, 0)} kg for each kilogram, and leave with {f(100 * NH3_WT, 1)} % of it.  The water also warms from 298 to {f(four.tOut, 0)} K, because dissolving ammonia gives off heat.</Text>
    </Card>
  );
}

// ---- section 9 --------------------------------------------------------------------------------------------------------------

function DustCard(): JSX.Element {
  return (
    <Card id="dust" title="Example 10. A percentage without its inlet"
      marks={<>{runMark(CYCLONE, "50 kg/h of silica in nitrogen")}{runMark(BAG, "the same gas; the constants of the cloth are typical values")}{read(DECISION)}{pageMark("milligrams and the efficiency asked for")}</>}>
      <Grid id="dust" head={["device", "takes out, %", "leaves, kg/h", "leaves, mg/Nm³", "pressure drop, Pa"]} rows={[["cyclone", f(100 * DUST.cyclone.efficiency, 1), f(DUST.cyclone.outKg, 2), k(DUST.cyclone.out, 3), k(DUST.cyclone.dP, 3)], ["bag filter", f(100 * DUST.baghouse.efficiency, 4), f(DUST.baghouse.outKg, 4), f(DUST.baghouse.out, 1), k(DUST.baghouse.dP, 3)]]} />
      <Text size="sm">The gas brings {k(DUST.baghouse.in, 4)} mg/Nm³.  To leave {LEVELS.dust[1]}, a filter has to take 1 − {LEVELS.dust[1]}/{k(DUST.baghouse.in, 4)} = {f(100 * DUST_NEEDED, 3)} %.  This one takes {f(100 * DUST.baghouse.efficiency, 4)} % and lets twice too much through.  Slower gas through more cloth, or a cyclone in front, closes the gap.</Text>
    </Card>
  );
}

function DecisionCard(): JSX.Element {
  const c = cold(253);
  return (
    <Card id="decision" title="Example 11. The decision for each gas"
      marks={<>{runMark(HDA, "the purge")}{runMark(ACETONE, "the acetone gas")}{runMark(TOWER, "air with ammonia")}{read(DECISION)}{pageMark("costs per kilogram")}</>}>
      <TrainsFigure />
      <Grid id="decision" head={["gas", "step", "what it costs", "what it leaves", "still to be measured"]} rows={[
        ["purge of the benzene plant", "burn as fuel in a furnace at 3 % oxygen", `${f(FURNACE_AIR_PER_KG, 0)} kg of air per kg`, `${f(CO2_PER_KG, 2)} kg of carbon dioxide per kg; heat, ${f(heat(1.15, 423.15) / 1000, 1)} MW`, `destruction of benzene: ${f(100 * mustDestroy(V_REF), 3)} % needed, for the purge alone`],
        ["the same, nitrogen oxides", "a burner that stays cool", "none in this balance", "not known here: the front of the flame decides", "the oxides in the stack"],
        ["gas of the acetone plant", "condense at 253 K, then burn", `${f(c.kW, 0)} kW of cooling`, `${f(recovered(c), 0)} kg/h of acetone; hydrogen, ${f(HYDROGEN_MW, 1)} MW`, "ice on the tubes"],
        ["air with ammonia", "wash with water, 5 m of rings", `${f(WATER_PER_KG, 0)} kg of water per kg`, `water with ${f(100 * NH3_WT, 1)} % of ammonia`, "a use for that water"],
      ]} />
      <Text size="sm">What if no furnace needs the heat?  Then the purge burns in an oxidizer of its own.  Its reading is not corrected, and with 2.5 times the air {f(100 * mustDestroy(burn(2.5).dry), 3)} % is needed.</Text>
      <Text size="sm">Why is the acetone gas not burned at once?  It would burn well.  But {f(recovered(c), 0)} kg/h of a product would become carbon dioxide, {f(3 * M.CO2 / M.acetone, 2)} kg for each kilogram.  Recovery comes first, and the decision says so too.</Text>
      <Text size="sm">Why does the condenser stop at 253 K?  Colder, it brings little more, and the flame takes the rest anyway.  The last step decides what the stack holds, and the first decides what is wasted.</Text>
    </Card>
  );
}

// ---- problems --------------------------------------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const no = 60, o2 = 13.1, mgNo = fromPpm(no, M.NO2), at3 = corrected(mgNo, o2), five = bought(5, 0.8), c = cold(233), a = vessel(1250), b = vessel(1275);
  const list: { id: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: `A stack reads ${no} ppm of nitrogen oxide in dry gas with ${o2} % of oxygen.  Find mg/Nm³ as NO₂, as measured and at 3 % of oxygen.  Does it meet the decision if the unit is a thermal oxidizer?  And if it is a process furnace, with a level of ${LEVELS.noxFurnace[1]} mg/Nm³?`,
      a: <>{no} × 46.0/{MOLAR} = {f(mgNo, 1)} mg/Nm³.  At 3 %: {f(mgNo, 1)} × 18/(21 − {o2}) = {f(at3, 0)} mg/Nm³.  For the oxidizer the reading counts as it stands, and {f(mgNo, 0)} is below {LEVELS.noxOxidizer[1]}.  For the furnace the corrected number counts, and {f(at3, 0)} is above {LEVELS.noxFurnace[1]}.  The same gas passes in one stack and fails in the other.  {read(DECISION)}</> },
    { id: "p2", q: `The vent of Example 5 carries 5 g/Nm³ of acetone, and an exchanger returns 80 % of the heat.  How much heat has to be bought, and how much methane is that?`,
      a: <>Warming the gas takes 0.2 × {k(LINE.a, 4)} = {k(LINE.a * 0.2, 4)} kW.  The acetone pays 5 × {f(LINE.b, 1)} = {f(5 * LINE.b, 0)} kW.  The difference is {f(five, 0)} kW, or {f(five, 0)}/{f(METHANE_KW, 1)} = {f(five / METHANE_KW, 1)} kmol/h of methane, {f(five / METHANE_KW * PURGE.mw.CH4, 0)} kg/h.  Without the exchanger it would be {k(bought(5), 3)} kW.</> },
    { id: "p3", q: "The condenser of the acetone plant runs at 233 K and 2.63 bar.  Find the acetone that comes back, the carbon that is left, the least work for the cold, and the next step.",
      a: <>{f(recovered(c), 1)} kg/h come back, {f(100 * c.back, 1)} %.  The gas holds {k(c.carbon, 3)} mg of carbon per normal cubic meter, {f(c.carbon / LEVELS.tvoc[1], 0)} times the level.  The least work is {f(c.kW, 1)} × (298/233 − 1) = {f(leastWork(c), 0)} kW.  The next step is a flame: the gas is hydrogen, and its {f(HEAT_OF.H2, 0)} kJ per mole are a fuel.  Water has to be kept from freezing before that.</> },
    { id: "p4", q: "The ammonia of Example 7 is sprayed in at 1250 K instead of 1275 K.  Compare the oxides and the slip in mg/Nm³.  Which one meets both levels?",
      a: <>At 1250 K: {f(noxMg(a.nox), 1)} of oxides and {f(nh3Mg(a.nh3), 1)} of ammonia.  At 1275 K: {f(noxMg(b.nox), 1)} and {f(nh3Mg(b.nh3), 1)}.  Both are below {LEVELS.noxOxidizer[1]} for the oxides.  Only the hotter one is below {LEVELS.slip[1]} for the slip.  Twenty-five kelvin decide, and the gas in a real duct is seldom that even.</> },
    { id: "p5", q: "The gas that leaves the condenser at 253 K is burned in the same furnace as the purge.  Somebody says that the extra gas makes the level for benzene easy to meet.  How much does it help, and what must still be known before the furnace is accepted?",
      a: <>
        <Text size="sm"><b>What can be computed.</b>  The second gas is {f(SHARED.h2, 1)} kmol/h of hydrogen with {f(SHARED.acetone, 2)} of acetone, and no benzene.  Burned with just enough air it leaves {f(SHARED.n2, 1)} kmol/h of nitrogen and {f(SHARED.co2, 1)} of carbon dioxide; its water does not count.  With the {f(V0, 1)} of the purge that is {f(SHARED.v0, 1)} kmol/h, and at 3 % of oxygen {f(SHARED.dry, 0)} kmol/h or {k(SHARED.dry * MOLAR, 4)} Nm³/h.  So {f(SHARED.dry * MOLAR / 1000, 1)} g/h of benzene may leave in the place of {f(V_REF * MOLAR / 1000, 1)}.  The demand falls from {f(100 * mustDestroy(V_REF), 3)} to {f(100 * SHARED.need, 3)} %.  The help is almost nothing.</Text>
        <Text size="sm" mt={4}><b>What is assumed.</b>  Both gases burn completely, no other fuel is in the furnace, and the traces of isopropanol are left out.</Text>
        <Text size="sm" mt={4}><b>What must still be found.</b>  The temperature that the gas sees, for how long, and how well it is mixed: without them nobody can say that {f(100 * SHARED.need, 3)} % is reached.  The same holds for the oxides of nitrogen.  The benzene and the oxides are both measured in the stack.</Text>
      </> },
  ];
  return (
    <Card id="problems" title="Five problems, each with its solution" marks={<>{runMark(FLAME, "Problem 2")}{runMark(ACETONE, "Problems 3 and 5")}{runMark(HDA, "Problem 5")}{runMark(DENOX, "Problem 4")}{pageMark("each solution shows its working")}</>}>
      {list.map((p, i) => (
        <Box key={p.id} data-problem={p.id}>
          {p.id === "p5" && <Title order={6} mt="xs">A last problem, with no formula given</Title>}
          <Text size="sm"><b>{i + 1}.</b> {p.q}</Text>
          <details><summary style={FOLD}><Text span size="sm">Worked solution</Text></summary><Text component="div" size="sm" mt={4}>{p.a}</Text></details>
        </Box>
      ))}
    </Card>
  );
}

// ---- the chapter ----------------------------------------------------------------------------------------------

const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
  ({ id, title: EMISSION_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function GasEmissionsTool(): JSX.Element {
  const [ratio, setRatio] = useState(2.5);
  const doc: LessonDoc = {
    form: "handbook",
    title: GAS_TITLE,
    question: GAS_OPENING,
    openingNumber: (
      <Text component="div" size="sm" data-opening-number="">
        To reach {LEVELS.benzene[1]} mg in each normal cubic meter, a flame must destroy {f(100 * mustDestroy(V_REF), 3)} % of the benzene of the purge in a furnace, whose reading is corrected to 3 % of oxygen, and {f(100 * mustDestroy(burn(2.5).dry), 3)} % in an oxidizer with 2.5 times the air.  Cooled to 253 K, the acetone gas gives {f(recovered(cold(253)), 0)} of its {f(FLASH_ACETONE, 0)} kg/h back, and what is left is still {k(cold(253).carbon / LEVELS.tvoc[1], 1)} times above the level.  At {k(BEST.t, 4)} K ammonia removes {f(100 * (1 - BEST.nox / vessel(1100).nox), 0)} % of the nitrogen oxides, and too much of it leaves with the gas. {runMark(HDA, "the purge")}{runMark(ACETONE, "the acetone gas")}{runMark(DENOX, "ammonia in hot gas")}{read(DECISION)}{pageMark("the destruction and the ratios")}
      </Text>
    ),
    steps: EMISSION_STEPS, quiz: EMISSION_QUIZ, limits: GAS_LIMITS, predictions: [],
    blocks: [
      section("which-gas", 1, bench(<GasesBench />), bench(<UnitsCard />)),
      section("reference-oxygen", 2, bench(<OxygenCard ratio={ratio} setRatio={setRatio} />)),
      section("burn", 3, bench(<DestroyCard ratio={ratio} setRatio={setRatio} />), bench(<FlameCard ratio={ratio} setRatio={setRatio} />)),
      section("lean-vent", 4, bench(<LeanCard />)),
      section("oxides-made", 5, bench(<OxideCard />)),
      section("oxides-unmade", 6, bench(<WindowCard />)),
      section("condense", 7, bench(<ColdCard />)),
      section("wash", 8, bench(<WashCard />)),
      section("decision", 9, bench(<DustCard />), bench(<DecisionCard />)),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="gas-emissions" doc={doc} />;
}

export default GasEmissionsTool;
