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
  CalorimetryTool -- the chapter "Calorimetry: what measured heat says about
  molecules" (tool id `calorimetry`; BACKLOG C1040), handbook form.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Heat capacities, reaction
  enthalpies and entropies, heats of vaporization, activity coefficients and
  the heats of neutralization are native runs stored in calorimetryTable.json.
  Measured values are quoted with their source.  Sums, areas and ratios are page
  arithmetic in calorimetryFacts.ts.  The control chooses a stored row.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Stack, Table, Text, Title } from "@mantine/core";

import {
  AMMONIA_K_ERROR, AMMONIA_ROWS, BENZOIC, BENZOIC_TABLE, CO_DISORDER, CYCLOPROPANE, DGF_BENZOIC, DHF_CO2, DHF_FROM_BURN, DHF_WATER, DSF_BENZOIC, DS_FUSION, ENGINE_BURN, ENGINE_HYDRO, GASES,
  HYDROGENATION, ICE, ICE_MEASURED, ICE_U, MIXING, NEUTRAL, NEUTRAL_CASE, PARKER, PAULING, PLAIN_MEAN, PRODUCTS_FORMATION, R, RINGS, SOLVENT_ROWS, STABILITY, T_KNOB,
  ammoniaFraction, areaUnder, boil, f, g, idealSolubility, motions,
} from "./calorimetryFacts.js";
import {
  AmmoniaFigure, BenzeneFigure, CpFigure, CycleFigure, EntropyFigure, IceFigure, MixingFigure, MotionsFigure, NeutralFigure, SolubilityFigure, StrainFigure, VaporFigure,
} from "./calorimetryFigures.js";
import { CAL_LIMITS, CAL_OPENING, CAL_STEPS, CAL_TITLE } from "./calorimetryLesson.js";
import { CAL_QUIZ } from "./calorimetryQuiz.js";
import { KnobSlider } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const runMark = (note: string): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: "bin/curate/c1040_calorimetry_rows.py", commit: "stored results" }} note={note} />;
const caseMark = <OriginMark of="engine" run={{ mode: "recorded", case: NEUTRAL_CASE, commit: "stored results" }} note="the case as shipped; acetic acid in place of HCl; ammonia in place of NaOH" />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const refMark = (note: string): JSX.Element => <OriginMark of="reference" note={note} />;
const furukawa = "Furukawa, McCoskey and King (1951)";
const pc = (v: number, d = 1): string => `${f(100 * v, d)} %`;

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

function MotionsCard(): JSX.Element {
  const [raw, setT] = useState<number>(T_KNOB.def), temp = Math.round(Math.min(T_KNOB.max, Math.max(T_KNOB.min, raw)) / T_KNOB.step!) * T_KNOB.step!;
  const by = (id: string, T: number): ReturnType<typeof motions> => motions(GASES.find((s) => s.id === id)!, T);
  const n = by("N2", 300), c = by("CO2", 300), w = by("water", 300), m1 = by("CH4", 300), m2 = by("CH4", 1000);
  return (
    <Card id="motions" title="Example 1. Reading a molecule from its heat capacity"
      marks={<>{runMark("ideal-gas heat capacities of six records, 300 to 1000 K (propertyScan1D)")}{pageMark("Cp/R less 3/2, 1 and the rotation gives the share of the vibrations")}</>}>
      <Box w={320} maw="100%"><KnobSlider knob={T_KNOB} value={raw} used={temp} onChange={setT} showWhy /></Box>
      <MotionsFigure temp={temp} />
      <Text size="sm">At 300 K argon stands at {f(by("Ar", 300).cpR, 2)} R, the two terms of an atom.  Nitrogen stands at {f(n.cpR, 2)} R: one R more, a molecule that turns about two axes and hardly vibrates.  Water stands at {f(w.cpR, 2)} R,
        or 3R/2 more, a bent molecule with stiff bonds.  Carbon dioxide has three atoms too, and {f(c.cpR, 2)} R.  As a straight molecule it has {f(c.cpR - 3.5, 2)} R of vibration.  Cooled until
        its vibrations are still it would settle at 7R/2, and water at 4R.</Text>
      <CpFigure />
      <Text size="sm">Methane has {m1.modes} vibrations.  At 300 K they hold {f(m1.awake, 2)} R in all; at 1000 K they hold {f(m2.awake, 2)} R, about half of the {m1.modes} R they can reach.  Burning gases take up much heat for this reason: the hotter they are,
        the more places a molecule has to put energy.</Text>
    </Card>
  );
}

function EntropyCard(): JSX.Element {
  const area = areaUnder(BENZOIC.T), cold = areaUnder(50), row = (T: number): readonly [number, number, number] => BENZOIC_TABLE.find((r) => r[0] === T)!;
  return (
    <Card id="entropy" title="Example 2. The entropy of benzoic acid, from heat alone"
      marks={<>{refMark(`heat capacities, entropies, heat of fusion and triple point of benzoic acid: ${furukawa}, Table 1 and section 4`)}{pageMark("area under C/T by trapezia over the tabulated temperatures; C/3 below 2 K, where C grows as T³")}</>}>
      <EntropyFigure />
      <Text size="sm">Trapezia over the measured table from 0 to {BENZOIC.T} K give {f(area, 2)} J/(mol K); the authors give {BENZOIC.S} ± {BENZOIC.u_S}.  The first 50 K contribute {f(cold)}, {pc(cold / area, 0)} of the total: the heat capacity is small
        there, and each joule counts more because T is small.  Melting adds {BENZOIC.dHfus}/{BENZOIC.Tt} = {f(DS_FUSION, 2)} J/(mol K).  The liquid at 410 K holds {row(410)[2]} J/(mol K).</Text>
    </Card>
  );
}

function IceCard(): JSX.Element {
  return (
    <Card id="ice" title="Example 3. Counting the hydrogens of ice"
      marks={<>{refMark("residual entropy of ice: Giauque and Stout (1936), as quoted by Berg, Muguruma and Okamoto (2007), eq. 4; the count: Pauling (1935); carbon monoxide: Clayton and Giauque (1932)")}{pageMark("R ln W; 1 cal = 4.184 J")}</>}>
      <IceFigure />
      <Text size="sm">The count gives R ln(3/2) = {f(PAULING, 2)} J/(mol K).  The calorimeter left {ICE.residual} ± {ICE.u} cal/(mol K), or {f(ICE_MEASURED, 2)} ± {f(ICE_U, 2)} J/(mol K).  The difference, {f(ICE_MEASURED - PAULING, 2)}, is well inside the
        uncertainty.  For a crystal of carbon monoxide with each molecule turned at random the count gives R ln 2 = {f(CO_DISORDER, 2)} J/(mol K).</Text>
    </Card>
  );
}

// ---- sections 4 and 5 -----------------------------------------------------------------------------------

function CombustionCard(): JSX.Element {
  const c = CYCLOPROPANE, share = 0.001 * c.burn;
  return (
    <Card id="combustion" title="Example 4. Cyclopropane from its flame"
      marks={<>{runMark("enthalpy of combustion of cyclopropane to CO₂ and liquid water at 298.15 K (reactionGibbs)")}{refMark("heat of combustion: Knowlton and Rossini (1949)")}{pageMark("difference of the two roads")}</>}>
      <CycleFigure />
      <Text size="sm">One mole of cyclopropane gives off {c.burn} ± {c.u} kJ.  Its three CO₂ and three H₂O have together an enthalpy of formation of {f(PRODUCTS_FORMATION, 2)} kJ/mol on the engine's records.  The difference is {f(PRODUCTS_FORMATION, 2)} + {c.burn} = {f(DHF_FROM_BURN, 2)} kJ/mol; the
        authors obtained {f(c.dHf, 2)}.  Run on its records, the engine gives {f(ENGINE_BURN, 2)} kJ/mol for the combustion.</Text>
      <Text size="sm">An error of one part in a thousand in the heat would be {f(share)} kJ/mol, or {pc(share / c.dHf, 0)} of the enthalpy of formation.  The measurement reached {pc(c.u / c.burn, 3)}.</Text>
    </Card>
  );
}

function BondsCard(): JSX.Element {
  const q = HYDROGENATION, e = ENGINE_HYDRO;
  return (
    <Card id="bonds" title="Example 5. A strained ring and a stable one"
      marks={<>{runMark("enthalpies of the ring reactions at 298.15 K and of the hydrogenations at 355 K (reactionGibbs)")}{refMark("heats of hydrogenation at 355 K: Kistiakowsky, Ruhoff, Smith and Vaughan (1936), as listed in the NIST Chemistry WebBook")}{pageMark("strain = minus the enthalpy of the ring reaction; three times one double bond less benzene")}</>}>
      <StrainFigure />
      <Text size="sm">Cyclopropane holds {f(RINGS[0].strain)} kJ/mol of strain, {f(RINGS[0].strain / 3)} for each CH₂ group; cyclopentane holds {f(RINGS[2].strain)} in all.  Cyclohexane gives {f(RINGS[3].strain)}: zero within what a comparison with propane can tell.  A flat hexagon would have
        angles of 120°, too wide; the real ring folds and avoids them.</Text>
      <BenzeneFigure />
      <Grid id="hydrogenation" head={["heat given off at 355 K, kJ/mol", "measured", "engine"]}
        rows={[["cyclohexene + H₂", `${q.ene} ± ${q.u_ene}`, f(e.ene)], ["benzene + 3 H₂", `${q.benzene} ± ${q.u_benzene}`, f(e.benzene)], ["three times the first, less the second", f(STABILITY.measured), f(STABILITY.engine)]]} />
      <Text size="sm">1,3-Cyclohexadiene, with two double bonds, gives off {q.diene} kJ/mol, more than benzene with its three: the first H₂ that benzene takes costs {f(q.diene - q.benzene)} kJ/mol instead of giving heat.  The sharing of the electrons is worth about {f(STABILITY.measured, 0)} kJ/mol, more than the whole strain of a ring of three.</Text>
    </Card>
  );
}

// ---- sections 6 and 7 --------------------------------------------------------------------------------------

function SolubilityCard(): JSX.Element {
  const x = idealSolubility(298.15), far = SOLVENT_ROWS[0]!;
  return (
    <Card id="solubility" title="Example 6. Benzoic acid before any solvent is chosen"
      marks={<>{refMark(`heat of fusion and triple point: ${furukawa}; solubilities: Long et al. (2010), read from the data of the chapter on solid-liquid pairs`)}{pageMark("ideal solubility; activity coefficient as the ratio of ideal to measured")}</>}>
      <SolubilityFigure />
      <Text size="sm">With {BENZOIC.dHfus / 1000} kJ/mol and {BENZOIC.Tt} K the ideal solubility at 298.15 K is {f(x, 3)} in mole fraction.</Text>
      <Grid id="solvents" head={["solvent", "temperature, K", "measured mole fraction", "ideal", "activity coefficient"]}
        rows={SOLVENT_ROWS.map((s) => [s.label, String(s.T), String(s.x), f(idealSolubility(s.T), 3), g(s.gamma)])} />
      <Text size="sm">Three solvents that offer hydrogen bonds stay within {pc(Math.max(...SOLVENT_ROWS.slice(1).map((s) => Math.abs(s.gamma - 1))), 0)} of the ideal value.  Cyclohexane offers none and dissolves {g(far.gamma, 2)} times less.  The distance on the figure shrinks on heating, as the solution
        grows richer in acid and the acid finds partners of its own kind.</Text>
    </Card>
  );
}

function VaporCard(): JSX.Element {
  const w = boil("water"), e = boil("ethanol"), a = boil("aceticAcid"), b = boil("benzene");
  return (
    <Card id="vapor" title="Example 7. Three kinds of liquid"
      marks={<>{runMark("boiling points at 1 atm and heats of vaporization there of ten liquids (propertyPoint)")}{pageMark("heat divided by temperature; mean of the first five")}</>}>
      <VaporFigure />
      <Text size="sm">Benzene: {f(b.Hvap / 1000, 2)} kJ/mol over {f(b.Tb)} K, or {f(b.dS)} J/(mol K).  The five liquids without hydrogen bonds average {f(PLAIN_MEAN)}, though propane boils more than 150 K below toluene.  Water at {f(w.dS)} and ethanol at {f(e.dS)} lie {f(w.dS - PLAIN_MEAN, 0)} to {f(e.dS - PLAIN_MEAN, 0)} above: the order
        that boiling destroyed.</Text>
      <Text size="sm">Acetic acid gives {f(a.dS)}.  Its vapor at the boiling point is a mixture of single molecules and pairs, which the engine takes into account.  With all the vapor in pairs there would be half as many particles, and an entropy
        near half the usual one, about {f(PLAIN_MEAN / 2, 0)}; the value lies between.</Text>
    </Card>
  );
}

// ---- sections 8 to 10 ----------------------------------------------------------------------------------------

function MixingCard(): JSX.Element {
  const m = MIXING[0]!;
  return (
    <Card id="mixing" title="Example 8. Ethanol and water change sign"
      marks={<>{runMark("activity coefficients of the catalogue's NRTL pair (activityCoefficients), 1 K below and above each temperature")}{refMark("measured heats: Nagamachi and Francesconi (2006) at 298.15 and 323.15 K; Brandt et al. (2014) at the other three")}{pageMark("gᴱ/RT = Σ x ln γ; hᴱ from its difference over 2 K")}</>}>
      <MixingFigure />
      <Grid id="mixing" head={["temperature, K", "mole fraction of ethanol", "gᴱ/RT", "hᴱ from its slope, J/mol", "hᴱ measured, J/mol"]}
        rows={MIXING.map((r) => [f(r.T, 2), String(r.x), f(r.gE_RT, 4), f(r.hE, 0), `${f(r.measured, Math.abs(r.measured) < 10 ? 1 : 0)} ± ${f(r.u, 0)}`])} />
      <Text size="sm">At {m.T} K equal amounts give off about 0.4 kJ per mole of mixture; at 383 K they absorb about 0.6.  Between, near 330 K, mixing gives no heat although the solution is far from ideal: gᴱ/RT is then at its largest.  The model lies
        {" "}{f(Math.min(...MIXING.map((r) => Math.abs(r.hE - r.measured))), 0)} to {f(Math.max(...MIXING.map((r) => Math.abs(r.hE - r.measured))), 0)} J/mol from the calorimeter, several times the uncertainty of the measurements, and has the right sign except beside the zero.</Text>
    </Card>
  );
}

function NeutralCard(): JSX.Element {
  const [s, a, b] = NEUTRAL;
  return (
    <Card id="neutral" title="Example 9. Three neutralizations"
      marks={<>{caseMark}{refMark("heat of ionization of water, 13 345 cal/mol at 25 °C and infinite dilution: Parker (1965), p. 1")}{pageMark("cooling duty of the mixer divided by the moles neutralized")}</>}>
      <NeutralFigure />
      <Text size="sm">Each solution holds 1 mol of solute in 1000 mol of water, and the mixer is held at 298.15 K.  Hydrochloric acid with sodium hydroxide gives off {f(s!.heat, 2)} kJ/mol against {f(PARKER, 2)} measured, {pc(s!.heat / PARKER - 1, 2)} more; the engine takes the heat from
        the temperature dependence of the ionization constant of water.</Text>
      <Text size="sm">Ammonia in place of the hydroxide gives {f(b!.heat, 2)}, or {f(s!.heat - b!.heat, 2)} less: what its ionization costs.  Acetic acid gives {f(a!.heat, 2)}.  The acid is weak, as the pH of its feed shows, {f(a!.pH.acidFeed, 2)} against {f(s!.pH.acidFeed, 2)} for the same amount of
        hydrochloric acid, and still its heat is within {f(a!.heat - s!.heat, 1)} kJ/mol of the strong one.  Heat alone would have missed it.</Text>
    </Card>
  );
}

function AmmoniaCard(): JSX.Element {
  const err = AMMONIA_ROWS.map((r) => r.Kengine / r.K - 1), en = AMMONIA_ROWS.map((r) => r.error);
  return (
    <Card id="ammonia" title="Example 10. The ammonia synthesis, computed before it is run"
      marks={<>{runMark("enthalpy, entropy and ln K of the synthesis, 298 to 773 K (reactionGibbs)")}{refMark(`measured constants at 10 atm: Larson and Dodge (1923), Table II; benzoic acid: ${furukawa}, section 5`)}{pageMark("1/atm to 1/bar; difference of ln K times RT")}</>}>
      <AmmoniaFigure />
      <Grid id="ammonia" head={["temperature, °C", "K measured, 1/bar", "K from thermal data, 1/bar", "ratio", "ΔG thermal less measured, kJ/mol"]}
        rows={AMMONIA_ROWS.map((r) => [String(r.t), r.K.toFixed(5), r.Kengine.toFixed(5), f(r.Kengine / r.K, 3), f(-r.error, 2)])} />
      <Text size="sm">The constants from thermal data are {pc(Math.min(...err), 0)} to {pc(Math.max(...err), 0)} above the measured ones, whose authors allow an error of {pc(AMMONIA_K_ERROR, 0)}.  In energy the gap is {f(Math.min(...en), 1)} to {f(Math.max(...en), 1)} kJ/mol, about one
        hundredth of the reaction enthalpy.  An exponential stands between the two: a small error in a heat is a visible error in a constant.</Text>
      <Text size="sm">Benzoic acid goes the whole way on heat.  From its entropy and those of graphite, hydrogen and oxygen, ΔS = {BENZOIC.S} − 7 × {BENZOIC.sC.toFixed(3)} − 3 × {BENZOIC.sH2} − {BENZOIC.sO2} = {f(DSF_BENZOIC, 2)} J/(mol K); from its combustion,
        ΔH = {f(BENZOIC.dHf, 2)} kJ/mol.  The Gibbs energy of formation is then {f(DGF_BENZOIC, 2)} ± {BENZOIC.u_dGf} kJ/mol, for a reaction that no vessel has brought to equilibrium.</Text>
    </Card>
  );
}

// ---- the problems --------------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const a = BENZOIC_TABLE.find((r) => r[0] === 100)!, b = BENZOIC_TABLE.find((r) => r[0] === 105)!, heat = (a[1] + b[1]) / 2 * 5, dS = heat / 102.5;
  const far = SOLVENT_ROWS[0]!, dHf = 7 * DHF_CO2 + 3 * DHF_WATER - BENZOIC.dcH, r = AMMONIA_ROWS.find((q) => q.t === 400)!, P = 10.1325, x = ammoniaFraction(r.Kengine, P), xm = ammoniaFraction(r.K, P);
  const list: { id: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: `A calorimeter holds one mole of benzoic acid at 100 K.  Its heat capacity is ${a[1]} J/(mol K) there and ${b[1]} at 105 K.  Find the heat that takes it from 100 to 105 K and the entropy it gains.`,
      a: <>The mean heat capacity is {f((a[1] + b[1]) / 2, 2)} J/(mol K), so the heat is {f(heat)} J.  It enters at about 102.5 K, and ΔS = {f(heat)}/102.5 = {f(dS, 3)} J/(mol K).  The table of the authors gives {b[2]} − {a[2]} = {f(b[2] - a[2], 3)}.  Repeated from 0 K, this is the whole measurement of an entropy.</> },
    { id: "p2", q: `One mole of solid benzoic acid, C₇H₆O₂, gives off ${-BENZOIC.dcH} kJ when it burns to CO₂ and liquid water.  The enthalpies of formation are ${f(DHF_CO2, 2)} kJ/mol for CO₂ and ${f(DHF_WATER, 2)} for liquid water.  Find that of benzoic acid.`,
      a: <>The products are 7 CO₂ and 3 H₂O: 7 × ({f(DHF_CO2, 2)}) + 3 × ({f(DHF_WATER, 2)}) = {f(7 * DHF_CO2 + 3 * DHF_WATER, 2)} kJ/mol.  Adding the heat given off, {f(7 * DHF_CO2 + 3 * DHF_WATER, 2)} + {-BENZOIC.dcH} = {f(dHf, 1)} kJ/mol.  The authors give {f(BENZOIC.dHf, 2)} ± {BENZOIC.u_dHf}, with their own values for the two products.</> },
    { id: "p3", q: `At ${far.T} K a saturated solution of benzoic acid in cyclohexane has a mole fraction of ${far.x}.  How much Gibbs energy does a mole of the acid pay for being in cyclohexane instead of its own liquid?`,
      a: <>The ideal value at that temperature is {f(idealSolubility(far.T), 3)}, so γ = {g(far.gamma)}.  The price is RT ln γ = {R.toFixed(3)} × {far.T} × ln {g(far.gamma)} = {f(R * far.T * Math.log(far.gamma) / 1000, 1)} kJ/mol, about {f(Math.log(far.gamma), 1)} times RT: the hydrogen bonds that cyclohexane cannot offer.</> },
    { id: "p4", q: `Nitrogen and hydrogen, one to three, stand over a catalyst at 400 °C and 10 atm.  The thermal data give K = ${r.Kengine.toFixed(5)} per bar.  Find the mole fraction of ammonia at equilibrium.`,
      a: <>With x the mole fraction of ammonia, N₂ has (1 − x)/4 and H₂ has 3(1 − x)/4.  Then K P √(1/4) (3/4)^(3/2) = x/(1 − x)².  The left side is {r.Kengine.toFixed(5)} × {P} × 0.3248 = {g(r.Kengine * P * 0.5 * 0.75 ** 1.5)}, and x = {pc(x, 2)}.  The measured constant gives {pc(xm, 2)}, and the authors read 3.85 % at that temperature and pressure.  At 300 bar the same constant would
        give {pc(ammoniaFraction(r.Kengine, 300), 0)}, if the gases stayed ideal: pressure brings back what temperature took.</> },
  ];
  return (
    <Card id="problems" title="Four problems, each with its solution" marks={<>{runMark("constant of the ammonia synthesis; enthalpies of formation of CO₂ and water")}{refMark(`benzoic acid: ${furukawa}; its solubility: Long et al. (2010)`)}{pageMark("each solution shows its working")}</>}>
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
  ({ id, title: CAL_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function CalorimetryTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: CAL_TITLE,
    question: CAL_OPENING,
    openingNumber: (
      <Text size="sm" data-opening-number="">
        Counting the ways to place the hydrogen atoms of ice gives {f(PAULING, 2)} J/(mol K).  Heats measured from near 0 K upward left {f(ICE_MEASURED, 2)} ± {f(ICE_U, 2)} unaccounted for. {refMark("Giauque and Stout (1936), as quoted by Berg, Muguruma and Okamoto (2007); Pauling (1935)")}{pageMark("R ln(3/2)")}
      </Text>
    ),
    steps: CAL_STEPS, quiz: CAL_QUIZ, limits: CAL_LIMITS, predictions: [],
    blocks: [
      section("motions", 1, bench(<MotionsCard />)),
      section("entropy", 2, bench(<EntropyCard />)),
      section("residual", 3, bench(<IceCard />)),
      section("combustion", 4, bench(<CombustionCard />)),
      section("strain", 5, bench(<BondsCard />)),
      section("fusion", 6, bench(<SolubilityCard />)),
      section("vaporization", 7, bench(<VaporCard />)),
      section("mixing", 8, bench(<MixingCard />)),
      section("neutralization", 9, bench(<NeutralCard />)),
      section("equilibrium", 10, bench(<AmmoniaCard />)),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="calorimetry" doc={doc} />;
}

export default CalorimetryTool;
