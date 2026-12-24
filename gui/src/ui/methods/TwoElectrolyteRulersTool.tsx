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
  TwoElectrolyteRulersTool -- the chapter "Choosing an electrolyte model: the
  two rulers" (tool id `two-electrolyte-rulers`; BACKLOG C1049; design
  docs/design/c1049-two-rulers.md), handbook form.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Every value of a model, every
  mean deviation and every quoted line is a native run stored in
  twoElectrolyteRulersTable.json.  Measured rows are quoted from the data files
  of the cases, with their source.  Deviations of a row, products and unit
  conversions are page arithmetic in twoElectrolyteRulersFacts.ts.
\*---------------------------------------------------------------------------*/

import { Fragment } from "react";
import { Box, Code, Stack, Table, Text, Title } from "@mantine/core";

import { MARK_NAME, REACH, REACH_MODELS, REACH_NAME } from "./electrolyteChoiceFacts.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import {
  AAD25, APART, BEYOND, CAUSTIC, CELLS, ESTESO, ETHANOL, EXITS, FITTED, FOUR, HEATER, HOT_NACL, KCL_80, KCL_T, LABEL, LIBR, LITHIUM, MIXING_SHARE, NACL_HEAT, NAOH, OLSSON, ONE_MOLAL, OSMOTIC, SETS, SHARED,
  SPREAD_2025, REFITTED, STOPS, THREE_SETS, cellsOf, countOf, SELF_PAIRS, f, kJ, naohAt, naohMolality, olssonAt, onProduct, perKg, signed,
} from "./twoElectrolyteRulersFacts.js";
import { CausticFigure, DeviationFigure, PathFigure, ReachFigure, SaltHeatFigure, TemperatureFigure, TriangleFigure } from "./twoElectrolyteRulersFigures.js";
import { TER_LIMITS, TER_OPENING, TER_STEPS, TER_TITLE } from "./twoElectrolyteRulersLesson.js";
import { TER_QUIZ } from "./twoElectrolyteRulersQuiz.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const RECORDER = "bin/curate/c1049_ruler_rows.py";
const recorded = (note: string, source = RECORDER): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: source, commit: "stored results" }} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const refMark = (note: string): JSX.Element => <OriginMark of="reference" note={note} />;
const table25 = refMark("measured table at 25 °C: Hamer and Wu (1972)");
const parker = refMark("measured heats of dilution at 25 °C: Parker (1965)");
const hotTables = refMark("measured: Archer (1992) for NaCl; Hamer and Wu (1972) at 25 °C and Snipes, Manly and Ensor (1975) above it for KCl");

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
        <Table.Thead><Table.Tr>{head.map((h, i) => <Table.Th key={i}>{h}</Table.Th>)}</Table.Tr></Table.Thead>
        <Table.Tbody>{rows.map((r, k) => <Table.Tr key={k} data-row={r[0]}>{r.map((c, i) => <Table.Td key={i}>{c}</Table.Td>)}</Table.Tr>)}</Table.Tbody>
      </Table>
    </Box>
  );
}
const Line = ({ id, children }: { id: string; children: string }): JSX.Element => <Code block data-engine-line={id} style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{children}</Code>;

// ---- the examples -------------------------------------------------------------------------------------------

function FineCard(): JSX.Element {
  const r = ONE_MOLAL, low = -onProduct(r.set.gamma);
  return (
    <Card id="fine" title="Example 1. One salt, one table, two models"
      marks={<>{recorded("ionActivity on NaCl at 298.15 K with pitzerHMW and with extendedUNIQUAC/Thomsen1996; the means are diagnostics of the runs")}{table25}{pageMark("deviation of each row; square of the activity coefficient")}</>}>
      <DeviationFigure />
      <Grid id="one-molal" head={["NaCl, 1 mol/kg, 25 °C", "γ±", "deviation, %", "φ", "deviation, %"]} rows={[
        ["measured", f(r.gamma, 3), "", f(r.phi!, 3), ""],
        ["Pitzer", f(r.pitzer.g, 3), signed(r.pitzer.gamma, 1), f(r.pitzer.p, 3), signed(r.pitzer.phi!, 1)],
        ["extended UNIQUAC", f(r.set.g, 3), signed(r.set.gamma, 1), f(r.set.p, 3), signed(r.set.phi!, 1)],
      ]} />
      <Text size="sm">What does a deviation of {f(-r.set.gamma, 1)} % cost?  Whether a salt crystallizes is decided by its activity product, (γ± m)², where the deviation counts twice.  The set makes the product {f(low, 0)} % too small, so the solution looks a little farther from its solid than it is.  In a scaling study of sea water
        that is worth avoiding.  In the energy balance of a heater nobody would notice.</Text>
    </Card>
  );
}

function SetCard(): JSX.Element {
  const [first] = SETS, salts = 2 * 4;
  return (
    <Card id="set" title="Example 2. The set of 1996, counted"
      marks={<>{recorded("the pairs of the record Thomsen1996, by kind; the last line is a run on LiCl")}{refMark("the set: Thomsen, Rasmussen and Gani (1996)")}{pageMark("counts of cells")}</>}>
      <TriangleFigure />
      <Text size="sm">Water and {first!.ions.length} ions make {CELLS.length} pairs.  The authors fixed {countOf("fixed")} of them, most of them those of H⁺, and fitted {FITTED}.  Of the fitted ones {countOf("opposite")} join a cation to an anion: two cations, Na⁺ and K⁺, times four anions give {salts} salts, and each needed its own data.  Then come {countOf("same")} pairs
        of equal sign.  {SELF_PAIRS} of them join an anion to itself, and a single salt already reads one.  The other {countOf("same") - SELF_PAIRS} join two different ions, and only mixtures can teach them.</Text>
      <Text size="sm">Sodium chloride reads {cellsOf(["Na", "Cl"]).length} cells.  Add potassium chloride to the same water and {cellsOf(["Na", "Cl", "K"]).length - cellsOf(["Na", "Cl"]).length} more are read.  Every one of them is already in the set.  Ask for lithium chloride, and the run ends with this line:</Text>
      <Line id="ion-outside">{STOPS.ionOutside}</Line>
    </Card>
  );
}

function ThreeSetsCard(): JSX.Element {
  const [a, b] = SHARED as [(typeof SHARED)[number], (typeof SHARED)[number]];
  return (
    <Card id="three-sets" title="Example 3. Three sets on one salt"
      marks={<>{recorded("ionActivity on NaCl at 298.15 K with each of the three sets; counts from the records")}{table25}{refMark("the sets: Thomsen, Rasmussen and Gani (1996); Thomsen and Rasmussen (1999); Leal and co-workers (2025)")}</>}>
      <Grid id="three-sets" head={["set", "ions and molecules besides water", "pairs", "γ± of NaCl at 1 mol/kg", "mean deviation of γ±, %"]}
        rows={SETS.map((s, i) => [s.name, s.ions.map((x) => LABEL[x]!).join(", "), String(s.pairs), f(THREE_SETS[i]!.gamma_pm_1m, 4), f(THREE_SETS[i]!.gamma_AAD_pct, 2)])} />
      <Text size="sm">The sets of 1996 and 1999 share {a.fitted} fitted pairs, and {a.moved === 0 ? "every one is the same" : `${a.moved} differ`}.  Those of 1999 and 2025 share {b.fitted}.  Of these {b.moved} differ by more than the rounding of the print, and {REFITTED.length} of the {b.moved} belong to dissolved CO₂.  Sodium chloride does not notice: its coefficient moves by less than {SPREAD_2025 < 0.01 ? "0.01" : f(SPREAD_2025, 2)} %.</Text>
      <Grid id="refitted" head={["CO₂ with", "u₀ and uₜ, set of 1999", "u₀ and uₜ, set of 2025"]}
        rows={REFITTED.map((r) => [r.with === "CO2aq" ? "itself" : LABEL[r.with]!, `${f(r.a[0]!, 1)}; ${f(r.a[1]!, 2)}`, `${f(r.b[0]!, 1)}; ${f(r.b[1]!, 2)}`])} />
      <Text size="sm">The energy of a pair is u₀ + uₜ (T − 298.15 K), in kelvin.  The number for carbon dioxide with water fell to a fifth, and the one with Na⁺ to a tenth.  Take one of the new numbers into the old set, and its partners still hold the old values.</Text>
    </Card>
  );
}

function WarmCard(): JSX.Element {
  const [, k40, k60, k80] = KCL_T as [(typeof KCL_T)[number], (typeof KCL_T)[number], (typeof KCL_T)[number], (typeof KCL_T)[number]], one = (v: number): string => f(v, 1);
  return (
    <Card id="warm" title="Example 4. Two salts, warmer and warmer"
      marks={<>{recorded("ionActivity with both models at each measured temperature, and at 393.15 K; the means are diagnostics of the runs")}{hotTables}{pageMark("deviation of each row; square of the activity coefficient; difference of the two models at 120 °C")}</>}>
      <TemperatureFigure />
      <Grid id="temperature" head={["salt", "temperature, °C", "rows", "Pitzer, mean deviation of γ±, %", "extended UNIQUAC, %"]}
        rows={[...HOT_NACL.map((p) => ["NaCl", f(p.t, 0), String(p.rows.length), one(p.pitzer), one(p.set)]), ...KCL_T.map((p) => ["KCl", f(p.t, 0), String(p.rows.length), one(p.pitzer), one(p.set)])]} />
      <Text size="sm">For sodium chloride Pitzer wins at every temperature.  For potassium chloride it wins at {f(k40.t, 0)} °C, {one(k40.pitzer)} against {one(k40.set)} %.  At {f(k60.t, 0)} °C it has fallen behind, {one(k60.pitzer)} against {one(k60.set)} %, and at {f(k80.t, 0)} °C it stands at {one(k80.pitzer)} against {one(k80.set)} %.  In an
        activity product {one(k80.pitzer)} % becomes {f(onProduct(k80.pitzer), 0)} %.</Text>
      <Text size="sm">Now leave the data.  At 120 °C and 3 mol/kg the two models differ by {f(Math.abs(APART.NaCl), 0)} % on sodium chloride and by {f(Math.abs(APART.KCl), 0)} % on potassium chloride, and no measured row here can judge them.  The set announces where it stands:</Text>
      <Line id="beyond">{BEYOND.KCl.set.said}</Line>
      <Text size="sm">The Pitzer record of potassium chloride declares no window, and its run ends without a word about the temperature.</Text>
    </Card>
  );
}

function CausticCard(): JSX.Element {
  const [low, mid, high] = NAOH.bands as readonly { aad: number; n: number }[], shown = [2, 5, 10, 15, 20];
  return (
    <Card id="caustic" title="Example 5. Caustic soda past the limit of the set"
      marks={<>{recorded("ionActivity on NaOH at 298.15 K, 0.0001 to 22.3 mol/kg, with the measured rows in three bands (the run of euniquac02_naoh_ions_thomsen1996)")}{recorded("the formulation of NaOH-water at 25 °C", "tutorials/props/electrolyte/olsson01_naoh_high_concentration")}{parker}{pageMark("4.184 J/cal; heat per kilogram from the molar mass of NaOH")}</>}>
      <CausticFigure />
      <Grid id="caustic" head={["NaOH, mol/kg", "measured, kJ/mol", "extended UNIQUAC, kJ/mol", "own formulation, kJ/mol"]}
        rows={shown.map((m) => { const r = naohAt(m); return [String(m), kJ(r.measured), kJ(r.model), OLSSON.some((o) => o.m === m) ? kJ(olssonAt(m)) : ""]; })} />
      <Text size="sm">Up to 6 mol/kg the set misses the measured heats by {f(low!.aad, 0)} J/mol on average below 1 mol/kg and by {f(mid!.aad, 0)} above it.  Past 6 mol/kg the mean miss is {f(high!.aad / 1000, 1)} kJ/mol, fifty times more.  Nothing in the numbers of the run marks the place: at {CAUSTIC.m} mol/kg it prints γ± = {f(CAUSTIC.gamma, 2)} as calmly as at 1.</Text>
      <Text size="sm">At 20 mol/kg the shortfall is {kJ(naohAt(20).measured - naohAt(20).model, 1)} kJ/mol, or {f(perKg(naohAt(20).measured - naohAt(20).model), 0)} kJ for each kilogram of caustic soda.  The formulation written for this liquid is within {f(100 * Math.abs(olssonAt(20) / naohAt(20).measured - 1), 0)} % there.  Its neighbor for lithium bromide shows the other
        habit of such formulations: of {LIBR.answered + LIBR.stopped} states asked in its case it answers {LIBR.answered} and declines the {LIBR.stopped} at which the salt would already have crystallized.</Text>
    </Card>
  );
}

function ReachCard(): JSX.Element {
  const wt = (w: number): number => ESTESO.byWeight.find((r) => r[0] === w)![1]!;
  return (
    <Card id="reach" title="Example 6. The map, and four runs that stop"
      marks={<>{recorded("the lines of the runs that stop")}{recorded("eNRTL for NaCl in water and ethanol", "tutorials/props/electrolyte/enrtl_mixed_nacl_ethanol_esteso")}{recorded("solubility of NaCl with ethanol, on both models", "tutorials/steady/crystallisation")}{refMark("activity of NaCl in water and ethanol: Esteso et al. (1989)")}</>}>
      <Text size="sm">First the second solvent.  A saturated brine meets ethanol, four molecules of it for six of water, at 25 °C.  With eNRTL the solubility of sodium chloride falls to {f(ETHANOL.eNRTL.mSat, 2)} mol/kg and salt comes out.  With Pitzer it stays at {f(ETHANOL.Pitzer.mSat, 2)} mol/kg, as if the ethanol were not there.  Against measured activities in water and ethanol,
        eNRTL stands {f(ESTESO.total, 1)} % off on average over {ESTESO.n} rows: {f(wt(0), 1)} % in water alone and {f(wt(80), 1)} % with 80 % of ethanol by mass.</Text>
      <Text size="sm">Then the salts and mixtures that a model does not hold.  A set with a solid declared, a set with a second solvent, and eNRTL on magnesium sulfate:</Text>
      <Line id="solid">{STOPS.solid}</Line>
      <Line id="solvent">{STOPS.solvent}</Line>
      <Line id="enrtl-pair">{STOPS.enrtlPair}</Line>
      <Text size="sm">Aluminum with sulfate has no Pitzer record in the catalogue, and the salt stops the run:</Text>
      <Line id="pitzer-pair">{STOPS.multiIonPair}</Line>
      <Text size="sm">In a water with many ions the model gives such a pair the value zero and continues.  Water with salt in it cannot be more active than pure water, whose activity is 1.  A water activity above 1 is the sign to look for.</Text>
      <ReachFigure />
      <Box style={{ overflowX: "auto", maxWidth: "100%" }}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="reach" style={{ minWidth: 720 }}>
          <Table.Thead><Table.Tr><Table.Th>task</Table.Th>{REACH_MODELS.map((m) => <Table.Th key={m}>{REACH_NAME[m]}</Table.Th>)}</Table.Tr></Table.Thead>
          <Table.Tbody>{REACH.map((r) => (
            <Table.Tr key={r.id} data-row={r.id}><Table.Td fw={600}>{r.task}</Table.Td>{REACH_MODELS.map((m) => {
              const c = r.cells[m];
              return <Table.Td key={m} style={{ verticalAlign: "top" }}><Text size="xs" fw={600}>{MARK_NAME[c.mark].split(":")[0]}</Text><Text size="xs">{c.text}</Text>{c.cases.map((k) => <Text key={k} size="xs" c="dimmed" ff="monospace" >{k.split("_").map((w, i) => <Fragment key={i}>{i ? <>_<wbr /></> : null}{w}</Fragment>)}</Text>)}</Table.Td>;
            })}</Table.Tr>
          ))}</Table.Tbody>
        </Table>
      </Box>
    </Card>
  );
}

function HeatCard(): JSX.Element {
  const at1 = NACL_HEAT.rows.find((r) => r.m === 1)!, at3 = NACL_HEAT.rows.find((r) => r.m === 3)!;
  return (
    <Card id="heat" title="Example 7. The heat, from the function of the activities"
      marks={<>{recorded("ionActivity on NaCl at 298.15 K against the measured heats (the run of euniquac01_nacl_thomsen1996)")}{recorded("the brine heater", "tutorials/steady/thermo/euniquac03_nacl_kcl_heater")}{parker}{pageMark("ratio of two heats")}</>}>
      <SaltHeatFigure />
      <Text size="sm">Over the {NACL_HEAT.rows.length} measured rows the mean miss is {f(NACL_HEAT.aad, 0)} J/mol.  At 1 mol/kg the table gives {f(at1.measured, 0)} J/mol and the set {f(at1.model, 0)}, twice as much; at 3 mol/kg they give {kJ(at3.measured)} and {kJ(at3.model)} kJ/mol.  What does such an error do to a heater?</Text>
      <Text size="sm">A brine with 2 mol of NaCl and 1 mol of KCl per kilogram of water enters a heater at {f(HEATER.Tin - 273.15, 0)} °C and receives {f(HEATER.Q, 1)} kW.  It leaves at {f(HEATER.Tout - 273.15, 0)} °C.  Of the duty, {f(HEATER.mixing, 2)} kW go into the change of the heat of mixing between the two temperatures: {f(100 * MIXING_SHARE, 1)} %.  Even an error of a tenth in
        that part would move the balance by half a per cent.  Leaving the part out moves it by all of the {f(100 * MIXING_SHARE, 0)} %.</Text>
    </Card>
  );
}

function ChoiceCard(): JSX.Element {
  return (
    <Card id="choice" title="Example 8. The four solutions of the opening"
      marks={<>{pageMark("the first question answered with yes, on the path shared with the selection of the chapter on the equations")}{refMark("the declarations are those of the cases named")}</>}>
      <PathFigure />
      <Grid id="four" head={["solution", "what decides", "model", "what the case writes", "a case"]}
        rows={FOUR.map((x) => { const e = EXITS[x.verdict.use]; return [x.name, x.why, e.model, e.word, e.case]; })} />
      <Text size="sm">Four liquids with ions, four models.  The caustic liquor is also inside a set and also warm, and still the earlier question decides: one mixture, very concentrated, with a formulation of its own.</Text>
    </Card>
  );
}

// ---- the problems ----------------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const o = OSMOTIC, margin = 2, [w1, w2] = [0.1, 0.5], m1 = naohMolality(w1), m2 = naohMolality(w2), dT = HEATER.Tout - HEATER.Tin;
  const list: { id: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: `A membrane concentrate at 25 °C is close to 1 mol/kg of sodium chloride, with calcium and sulfate beside it.  The water activity of the chloride alone is ${f(o.aw.pitzer, 5)} with Pitzer and ${f(o.aw.set, 5)} with extended UNIQUAC.  The feed pump has a margin of ${margin} bar.  Do the two models change the choice of the pump?  Which one belongs in this study?`,
      a: <>The osmotic pressure is Π = −(RT/V) ln a, with V the molar volume of water.  Pitzer gives {f(o.pitzer, 1)} bar and the set {f(o.set, 1)}; the measured osmotic coefficient gives {f(o.measured, 1)}.  The two models differ by less than 1 bar, inside the margin of {margin}, so the pump does not decide.  The solids do.
        The study must say when gypsum forms, and a package on a set takes no solid, while Pitzer comes with solubility constants of the same source.  The one set that carries gypsum, Leal2025, answers in a single operation, and in sodium chloride it puts the solubility about half above the measurements.  Pitzer belongs here.</> },
    { id: "p2", q: `The brine of Example 7 is heated by ${f(dT, 0)} °C with ${f(HEATER.Q, 1)} kW.  The energy balance of the plant must close within 2 %.  May the heat of mixing be left out?`,
      a: <>The change of the heat of mixing takes {f(HEATER.mixing, 2)} of {f(HEATER.Q, 1)} kW, or {f(100 * MIXING_SHARE, 1)} %.  That is more than the 2 % allowed, so it must be in the enthalpy.  With several salts the choice falls on a set that holds Na⁺, K⁺ and Cl⁻: extended UNIQUAC.  Pitzer on many ions prints the heat it leaves out, and that line is the place to check
        whether the omission matters in another brine.</> },
    { id: "p3", q: `An evaporator takes caustic soda from ${f(100 * w1, 0)} to ${f(100 * w2, 0)} % by mass.  Where do the two ends stand against the ${NAOH.limit} mol/kg of the set?  Which model serves, and what happens to the choice if the liquor also carries chloride?`,
      a: <>A solution with a mass fraction w of NaOH holds w/(1 − w)/0.040 mol for each kilogram of water.  The feed is {f(m1, 1)} mol/kg, inside the limit; the product is {f(m2, 0)} mol/kg, four times beyond it.  At 20 mol/kg the set already misses {f(100 * (1 - naohAt(20).model / naohAt(20).measured), 0)} % of the measured heat of dilution, and the formulation of NaOH-water {f(100 * Math.abs(olssonAt(20) / naohAt(20).measured - 1), 0)} %.  The
        formulation serves from end to end.  With chloride in the liquor there are three components, and it no longer applies.  Then a set may serve the dilute effects up to {NAOH.limit} mol/kg, and the concentrated ones need measurements of the liquor itself.</> },
    { id: "p4", q: `A brine from a salt lake holds ${LITHIUM.m} mol/kg of lithium chloride and is processed at 60 °C.  Which set of extended UNIQUAC serves?  The Pitzer pair of the catalogue gives γ± = ${f(LITHIUM.gamma, 2)}.  May it go into the design?`,
      a: <>None of the {SETS.length} sets holds Li⁺, so extended UNIQUAC stops.  The Pitzer run answers with this line:<Line id="lithium">{LITHIUM.said}</Line>The number is an extrapolation of 15 °C.  It may start a study and should not end one.  The next step is a measurement: osmotic coefficients of LiCl by weighing, at 60 °C and up to the highest molality of the process.  The operation electrolyteFit then fits
        the pair to those rows inside the case, and some rows are kept aside to test it.</> },
  ];
  return (
    <Card id="problems" title="Four problems, each with its solution" marks={<>{recorded("water activities at 1 mol/kg; LiCl at 333.15 K; the heater and the caustic rows of the examples")}{table25}{parker}{pageMark("each solution shows its working; the osmotic pressure is the function of the chapter on the equations")}</>}>
      {list.map((q, i) => (
        <Box key={q.id} data-problem={q.id}>
          <Text size="sm"><b>{i + 1}.</b> {q.q}</Text>
          <details><summary style={{ cursor: "pointer" }}><Text span size="sm">Worked solution</Text></summary><Text component="div" size="sm" mt={4}>{q.a}</Text></details>
        </Box>
      ))}
    </Card>
  );
}

// ---- the chapter ------------------------------------------------------------------------------------------------

const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
  ({ id, title: TER_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function TwoElectrolyteRulersTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: TER_TITLE,
    question: TER_OPENING,
    openingNumber: (
      <Text size="sm" data-opening-number="">
        On sodium chloride at 25 °C one model misses the measured activity coefficients by {f(AAD25.NaCl.pitzer.gamma, 2)} % on average and the other by {f(AAD25.NaCl.set.gamma, 2)} %.  On potassium chloride at {f(KCL_80.t, 0)} °C the same two miss by {f(KCL_80.pitzer, 1)} and {f(KCL_80.set, 1)} %, in the opposite order. {recorded("ionActivity with pitzerHMW and extendedUNIQUAC/Thomsen1996")}{hotTables}
      </Text>
    ),
    steps: TER_STEPS, quiz: TER_QUIZ, limits: TER_LIMITS, predictions: [],
    blocks: [
      section("fine", 1, bench(<FineCard />)),
      section("numbers", 2, bench(<SetCard />)),
      section("sets", 3, bench(<ThreeSetsCard />)),
      section("temperature", 4, bench(<WarmCard />)),
      section("concentration", 5, bench(<CausticCard />)),
      section("reach", 6, bench(<ReachCard />)),
      section("heat", 7, bench(<HeatCard />)),
      section("choice", 8, bench(<ChoiceCard />)),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="two-electrolyte-rulers" doc={doc} />;
}

export default TwoElectrolyteRulersTool;
