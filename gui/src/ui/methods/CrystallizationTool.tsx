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
  CrystallizationTool -- the chapter "Crystallization" (tool id
  `crystallization`; BACKLOG C1033, part 1), handbook form.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  One live run: the stirred
  crystallizer of crystalliser02_msmpr with the declared volume of the figure of
  section 10.  Everything else is a golden row or a recorded run of
  crystallizationTable.json.  The moments m1, m2 and m4, the ratios and the
  balances are page arithmetic, in crystallizationFacts.ts.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { Alert, Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun, type DictOverride } from "../../case/methodRun.js";
import { KnobSlider } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import {
  BATCH_CASE, CASES, NACL_CURVE, ORDERS, SUCROSE_CURVE, UM, VOLUME_KNOB, batchRows, celsius, classMoment, classes, coolingShare, feedLoad, exponentialMassBelow, finerThan,
  g, golden, goldenSource, halfTime, lineOf, linearGrowth, meanSizes, momentsOf, num, scaling, sci, soluteBalance, sourceOf, volumeRow, type CaseId,
} from "./crystallizationFacts.js";
import { BatchFigure, GrowthLawFigure, LINE_POINTS, LeverFigure, LineFigure, MomentsFigure, SolubilityFigure, VesselFigure } from "./crystallizationFigures.js";
import { CRYST_LIMITS, CRYST_OPENING, CRYST_STEPS, CRYST_TITLE } from "./crystallizationLesson.js";
import { CRYST_QUIZ } from "./crystallizationQuiz.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const recorded = (c: string): EngineRun => ({ mode: "recorded", case: c, commit: "stored results" });
const engineMark = (c: CaseId, note: string): JSX.Element => <OriginMark of="engine" run={recorded(CASES[c])} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const pc = (v: number, n = 3): string => `${g(100 * v, n)} %`;
const um = (v: number, n = 4): string => `${g(v * UM, n)} µm`;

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
    <Box style={SCROLL}>
      <Table withTableBorder withColumnBorders fz="xs" data-table={id}>
        <Table.Thead><Table.Tr>{head.map((h) => <Table.Th key={h}>{h}</Table.Th>)}</Table.Tr></Table.Thead>
        <Table.Tbody>{rows.map((r) => <Table.Tr key={r[0]} data-row={r[0]}>{r.map((c, i) => <Table.Td key={head[i]}>{c}</Table.Td>)}</Table.Tr>)}</Table.Tbody>
      </Table>
    </Box>
  );
}

// ---- sections 1 to 6 ---------------------------------------------------------------------------------

function VesselCard(): JSX.Element {
  return (
    <Box data-card="vessel">
      <VesselFigure />
      <Text size="xs" c="dimmed">The stirred continuous crystallizer followed in this chapter: a sucrose solution fed at 80 °C and cooled by a jacket.</Text>
      {engineMark("msmpr", "conditions and results of the vessel")}
    </Box>
  );
}

function RatioExample(): JSX.Element {
  const f = feedLoad("sugar"), S80 = f.load / SUCROSE_CURVE[SUCROSE_CURVE.length - 1]!.c;
  return (
    <Card id="ratio" title="Example 1. Supersaturation of a sugar solution on cooling" marks={<>{engineMark("sugar", "flows of solute and solubilities")}{pageMark("c = solute/solvent; S = c/c*")}</>}>
      <Text size="sm">The feed brings {g(golden("sugar", "solute_in"))} kg/s of sucrose in {g(f.solvent)} kg/s of water, so c = {g(f.load)} kg/kg.  At 80 °C
        the solubility is {g(SUCROSE_CURVE[SUCROSE_CURVE.length - 1]!.c)} kg/kg and S = {g(S80)}: the solution is clear.  At {g(celsius(golden("sugar", "T_op")))} °C the solubility
        is {g(golden("sugar", "c_sat"))} kg/kg and the same solution has S = {g(f.ratio)}.</Text>
    </Card>
  );
}

const YIELDS: readonly { id: "sugar" | "nacl" | "antisolvent" | "antisolventCooled"; what: string }[] = [
  { id: "sugar", what: "sucrose in water, cooled from 80 °C" }, { id: "nacl", what: "salt brine from an evaporator" },
  { id: "antisolvent", what: "salt brine with ethanol" }, { id: "antisolventCooled", what: "salt brine with ethanol, cooled" },
];

function YieldCard(): JSX.Element {
  const sugar = coolingShare(SUCROSE_CURVE, 80, 20), salt = coolingShare(NACL_CURVE, 80, 20);
  return (
    <Card id="yield" title="Example 2. One balance, three ways to form crystals"
      marks={<>{engineMark("sugar", "solubility of sucrose at eight temperatures")}{engineMark("nacl", "solubility of salt at eight temperatures")}{engineMark("antisolvent", "solubility of salt at nine ethanol flows")}{pageMark("solute per kilogram of solvent and shares, from the flows and solubilities")}</>}>
      <SolubilityFigure />
      <Text size="sm">Each path starts at the black point.  The orange part makes the solution supersaturated and the green part brings it back to the curve;
        the length of the green arrow is the mass of crystals per kilogram of solvent.  A saturated sucrose solution cooled from 80 to 20 °C gives up {pc(sugar.share)} of its
        solute, a saturated salt solution {pc(salt.share)}: sucrose is crystallized by cooling, salt by evaporation or with an antisolvent.</Text>
      <Grid id="yields" head={["feed", "outlet, °C", "c, kg/kg", "c*, kg/kg", "S at the start", "yield 1 − c*/c", "computed yield"]}
        rows={YIELDS.map(({ id, what }) => { const f = feedLoad(id); return [what, g(celsius(golden(id, "T_op"))), g(f.load), g(golden(id, "c_sat")), g(f.ratio), pc(1 - 1 / f.ratio), pc(golden(id, "yield"))]; })} />
      <Text size="sm">In the rows with ethanol the solvent is water and ethanol together.  Cooling the mixture from 25 to 5 °C as well raises the yield of salt from {pc(golden("antisolvent", "yield"))} to {pc(golden("antisolventCooled", "yield"))}.</Text>
    </Card>
  );
}

function RatesExample(): JSX.Element {
  const v = (k: string): number => golden("msmpr", k), s = v("supersaturation") - 1;
  return (
    <Card id="rates" title="Example 3. Rates in the sugar crystallizer" marks={<>{engineMark("msmpr", "supersaturation and both rates")}{pageMark("products of the rates with time and volume")}</>}>
      <Text size="sm">The vessel works at S − 1 = {g(s)}.  With g = {ORDERS.growth} and b = {ORDERS.nucleation} the rates are G = {sci(v("growthRate"))} m/s, or {g(v("growthRate") * UM * 3600)} µm per
        hour, and B₀ = {sci(v("nucleationRate"))} new crystals per m³ and second.  Doubling S − 1 would double the growth and multiply the nucleation
        by {2 ** ORDERS.nucleation}.</Text>
    </Card>
  );
}

function LineCard(): JSX.Element {
  const [i, k] = LINE_POINTS, d = classes("msmpr"), l = lineOf(d, i, k), tau = golden("msmpr", "residenceTime");
  return (
    <Card id="line" title="Example 4. Both rates read from one distribution" marks={<>{engineMark("msmpr", "population density of the product, by classes of size")}{pageMark("slope between two points; G = scale/τ; B₀ = n₀ G")}</>}>
      <LineFigure />
      <Text size="sm">Between {um(d[i]!.L)} and {um(d[k]!.L)} the logarithm falls by {g(Math.log(d[i]!.n / d[k]!.n))}, so Gτ = {um(l.scale)}.  With
        τ = {g(tau)} s the growth rate is G = {sci(l.scale / tau)} m/s.  The intercept gives n₀ = {sci(l.n0)} 1/m⁴, and
        B₀ = n₀G = {sci(l.n0 * l.scale / tau)} 1/(m³ s).  These are the rates of Example 3.  A measured product is treated in the same way, with a
        straight line through all its classes.</Text>
    </Card>
  );
}

const MEANING = ["number of crystals", "total length", "surface, with kₐ", "volume, with kᵥ", "used for the mass mean"] as const;
const UNITS = ["1/m³", "1/m²", "1/m", "–", "m"] as const;

function MomentsCard(): JSX.Element {
  const m = momentsOf(goldenSource("msmpr")), d = classes("msmpr"), end = d[d.length - 1]!.L;
  const n0 = golden("msmpr", "n0"), Gt = golden("msmpr", "growthRate") * golden("msmpr", "residenceTime"), fact = [1, 1, 2, 6, 24];
  return (
    <Card id="moments" title="Example 5. The moments of the product of the sugar crystallizer"
      marks={<>{engineMark("msmpr", "m₀, m₃, the mean sizes, the coefficient of variation and the distribution")}{pageMark("m₁, m₂ and m₄ from the mean sizes and the coefficient of variation; j! n₀ (Gτ)^(j+1); the share of mass below a size; sums over the classes")}</>}>
      <MomentsFigure />
      <Text size="sm">Each area is a moment.  Half of the area of the number curve lies below {um(Gt * Math.LN2)}, where the mass curve has {pc(exponentialMassBelow(Math.LN2), 2)} of
        its area: the small crystals are the many, the large ones are the product.  The highest point of the mass curve is at 3Gτ = {um(golden("msmpr", "L_dominant"))}.</Text>
      <Grid id="moments" head={["moment", "meaning", "value", "unit", "j! n₀ (Gτ)^(j+1)", `share of the classes up to ${g(end * UM, 3)} µm`]}
        rows={m.map((v, j) => [`m${"₀₁₂₃₄"[j]}`, MEANING[j]!, num(v), UNITS[j]!, num(fact[j]! * n0 * Gt ** (j + 1)), pc(classMoment(d, j) / v)])} />
      <Text size="sm">The last column adds up the {d.length} classes of the figure.  For m₀ and m₁ the difference from 100 % is the error of adding by classes. From m₂ on, the higher the moment, the more of it lies in the few largest crystals beyond the
        last class: a mean size by mass measured with too few coarse sieves comes out too small.</Text>
    </Card>
  );
}

const SPREAD: readonly { id: CaseId; what: string }[] = [
  { id: "msmpr", what: "sugar, exact moments" }, { id: "fvm", what: "sugar, solved by classes" },
  { id: "sizeDependent", what: "sugar, growth that rises with size" }, { id: "antisolventMsmpr", what: "salt with ethanol" },
];

function MeansCard(): JSX.Element {
  const m = momentsOf(goldenSource("msmpr")), kv = Math.PI / 6, rho = golden("msmpr", "magmaDensity") / (kv * m[3]), area = Math.PI * m[2];
  return (
    <Card id="means" title="Example 6. Mean sizes and spread of four products" marks={<>{engineMark("msmpr", "sugar, one mixed vessel")}{engineMark("fvm", "the same vessel, solved by classes")}{engineMark("sizeDependent", "growth rate that rises with size")}{engineMark("antisolventMsmpr", "salt, with an antisolvent")}{pageMark("L₃,₂ = m₃/m₂; 6/(ρ L₃,₂) for spheres")}</>}>
      <Grid id="means" head={["product", "L₁,₀, µm", "L₃,₂, µm", "L₄,₃, µm", "CV by number"]}
        rows={SPREAD.map(({ id, what }) => { const s = meanSizes(momentsOf(goldenSource(id))); return [what, g(s.L10 * UM), g(s.L32 * UM), g(s.L43 * UM), g(golden(id, "CV"))]; })} />
      <Text size="sm">The surface of the sugar crystals is π m₂ = {g(area)} m² per m³ of suspension for spheres.  Per kilogram of crystals it is {g(area / golden("msmpr", "magmaDensity"))} m²/kg,
        equal to 6/(ρc L₃,₂) with ρc = {g(rho)} kg/m³ and L₃,₂ = {um(meanSizes(m).L32)}.  The salt product is ten times finer: its case has a much larger nucleation
        constant, and its coefficient of variation is the same.</Text>
    </Card>
  );
}

// ---- sections 7 and 8 ---------------------------------------------------------------------------------

function BatchCard(): JSX.Element {
  const r = batchRows(), h = ([0, 1, 2, 3] as const).map(halfTime);
  return (
    <Card id="batch" title="Example 7. The moments of a batch, solved in time"
      marks={<><OriginMark of="engine" run={recorded(BATCH_CASE)} note="moments and mean sizes of a sugar batch against time" />{pageMark("m₁ and m₂ from the mean sizes; each moment divided by its last value")}</>}>
      <BatchFigure />
      <Text size="sm">A clear sugar solution at S = {g(r[0]!.S)} is left in a stirred vessel at 20 °C.  Nucleation makes the number at once; the length needs crystals to grow on, the surface needs length,
        the volume needs surface.  The moments reach half their last value after {g(h[0]!, 3)}, {g(h[1]!, 3)}, {g(h[2]!, 3)} and {g(h[3]!, 3)} h, in the order of the chain.  After
        three hours S = {g(r[r.length - 1]!.S)}, few new crystals form, and the solute left deposits on those that exist.</Text>
    </Card>
  );
}

function GrowthLawCard(): JSX.Element {
  const a = linearGrowth("fvm"), b = linearGrowth("sizeDependent");
  const row = (what: string, exact: number, id: CaseId, key: string, k: number): string[] => [what, g(exact * k), g(golden(id, key) * k), `${g(100 * (golden(id, key) / exact - 1), 2).replace("-", "−")} %`];
  const fines = 100 / UM;
  return (
    <Card id="growth-law" title="Example 8. Constant growth against growth that rises with size"
      marks={<>{engineMark("fvm", "constant growth, solved by classes")}{engineMark("sizeDependent", "growth rate that rises with size, solved by classes")}{pageMark("means of the linear law from the moment equations; shares summed over the classes")}</>}>
      <GrowthLawFigure />
      <Text size="sm">Both runs divide the sizes up to 1 mm into {g(golden("fvm", "bins"))} classes.  In the second, G = G₀(1 + aL) with a = {g(golden("sizeDependent", "sizeFactor"))} 1/m: a crystal
        of 1 mm grows {pc(golden("sizeDependent", "sizeFactor") / 1000)} faster than a nucleus.  The large crystals run ahead, the line bends up, and the mass mean goes
        from {um(golden("fvm", "L_meanMass"))} to {um(golden("sizeDependent", "L_meanMass"))}.</Text>
      <Grid id="growth-law" head={["quantity", "from the moment equations", "from the classes", "difference"]} rows={[
        row("constant growth: L₁,₀, µm", a.L10, "fvm", "L_meanNumber", UM), row("constant growth: L₄,₃, µm", a.L43, "fvm", "L_meanMass", UM), row("constant growth: CV", a.CV, "fvm", "CV", 1),
        row("rising growth: L₁,₀, µm", b.L10, "sizeDependent", "L_meanNumber", UM), row("rising growth: L₄,₃, µm", b.L43, "sizeDependent", "L_meanMass", UM), row("rising growth: CV", b.CV, "sizeDependent", "CV", 1)]} />
      <Text size="sm">The law is linear, so its moment equations close and give the first column, with aG₀τ = {g(b.a)}; the moments are finite up to order {g(b.highest)}.  The differences
        are comparable with those of the constant growth, whose exact answer is known: they are the error of the class width, of first order.</Text>
      <Text size="sm">The share of the mass finer than 100 µm is {pc(finerThan("fvm", 3, fines))} in the first product and {pc(finerThan("sizeDependent", 3, fines))} in the second.  It comes from the classes; the
        moments alone leave it open.</Text>
    </Card>
  );
}

// ---- sections 9 and 10 ----------------------------------------------------------------------------------

function BalanceExample(): JSX.Element {
  const b = soluteBalance(), v = (k: string): number => golden("msmpr", k);
  return (
    <Card id="balance" title="Example 9. The solute balance at the computed supersaturation" marks={<>{engineMark("msmpr", "supersaturation, magma density and flows")}{engineMark("sugar", "the same feed taken to equilibrium")}{pageMark("Q M_T against solute in minus solute left")}</>}>
      <Text size="sm">Crystals made: Q M<sub>T</sub> = {sci(v("throughput"))} m³/s × {g(v("magmaDensity"))} kg/m³ = {g(b.made)} kg/s.  Solute removed: {g(v("solute_in"))} − {g(v("supersaturation"), 5)} × {g(v("c_sat"))} × {g(b.solvent)} = {g(b.removed)} kg/s.
        The two agree after {g(v("newtonIters"))} iterations.  The yield is {pc(v("yield"))}, against {pc(golden("sugar", "yield"))} at equilibrium: the liquor leaves with S = {g(v("supersaturation"))}.</Text>
    </Card>
  );
}

const FLOWSHEET = "system/flowsheetDict";

function Readout({ id, label, value, unit }: { id: string; label: string; value: string; unit: string }): JSX.Element {
  return <Box px="sm" py={6} style={CARD} data-readout={id} miw={130}><Text size="xs" c="dimmed">{label}</Text><Text size="lg" fw={600}>{value} <Text span size="xs" c="dimmed">{unit}</Text></Text></Box>;
}

function LeverCard(): JSX.Element {
  const [V, setV] = useState<number>(VOLUME_KNOB.def);
  const overrides = useMemo((): DictOverride[] => [{ file: FLOWSHEET, key: "volume", value: V, unit: "m3" }], [V]);
  const run = useMethodRun(CASES.msmpr, overrides, String(V), "choupoSolve");
  const k = run.result?.kpis?.["cryst"] as Record<string, number> | undefined;
  const s = scaling(volumeRow(5), volumeRow(20)), size = k ? meanSizes(momentsOf(sourceOf(k))) : null;
  return (
    <Card id="lever" title="Example 10. A larger vessel for the same feed"
      marks={<><OriginMark of={["engine", "assumption"]} set={["the volume of the vessel"]} run={{ mode: "live", case: CASES.msmpr, busy: run.busy, responds: ["the volume of the vessel"], runKey: String(V) }} />{engineMark("msmpr", "the curves: eight runs at other volumes")}{pageMark("the powers of the residence time")}</>}>
      <Box w={320} maw="100%"><KnobSlider knob={VOLUME_KNOB} value={V} onChange={setV} showWhy /></Box>
      <Group gap="sm" wrap="wrap" data-readouts="" style={{ opacity: run.busy ? 0.5 : 1 }}>
        <Readout id="tau" label="residence time τ" value={g(k ? k["residenceTime"]! / 60 : null)} unit="min" />
        <Readout id="S" label="supersaturation S" value={g(k?.["supersaturation"])} unit="" />
        <Readout id="B0" label="nucleation rate B₀" value={k ? sci(k["nucleationRate"]!, 3) : "—"} unit="1/(m³ s)" />
        <Readout id="G" label="growth rate G" value={g(k ? k["growthRate"]! * 1e9 : null)} unit="nm/s" />
        <Readout id="L43" label="mass mean size L₄,₃" value={g(size ? size.L43 * UM : null)} unit="µm" />
        <Readout id="yield" label="yield" value={g(k ? 100 * k["yield"]! : null)} unit="%" />
        {run.busy && <Loader size="xs" />}
      </Group>
      {run.err && <Alert color="red" variant="light"><Text size="xs" ff="monospace">{run.err}</Text></Alert>}
      <LeverFigure now={k && size ? { hours: k["residenceTime"]! / 3600, L43: size.L43, yield: k["yield"]! } : null} />
      <Text size="sm">From 5 to 20 m³ the residence time is multiplied by {g(s.time)}.  The scaling law gives a mean size {g(s.atConstantMass)} times larger at constant mass of crystals
        and {g(s.withMass)} times with the change of m₃; the computed ratio is {g(s.engine)}.  In the same step the yield goes from {pc(volumeRow(5).yield)} to {pc(volumeRow(20).yield)}, and the
        nucleation rate falls to {pc(volumeRow(20).nucleationRate / volumeRow(5).nucleationRate)} of its value.</Text>
    </Card>
  );
}

// ---- the problems --------------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const m = momentsOf(goldenSource("fvm")), s = meanSizes(m), one = volumeRow(1), ten = volumeRow(10), f = feedLoad("antisolvent");
  const L = golden("msmpr", "L_meanNumber"), P: { id: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: `A brine with ${g(golden("antisolvent", "solute_in"))} kg/s of salt is mixed with ethanol, and the mixed solvent flows at ${g(f.solvent)} kg/s.  The solubility in the mixture is ${g(golden("antisolvent", "c_sat"))} kg/kg.  Find the crystals formed and the yield.`,
      a: <>Salt left in solution: {g(golden("antisolvent", "c_sat"))} × {g(f.solvent)} = {g(golden("antisolvent", "solute_dissolved"))} kg/s.  Crystals: {g(golden("antisolvent", "solute_in"))} − {g(golden("antisolvent", "solute_dissolved"))} = {g(golden("antisolvent", "crystal_flow"))} kg/s, a
        yield of {pc(golden("antisolvent", "yield"))}.  The same brine without ethanol is saturated and gives none.</> },
    { id: "p2", q: `A counter and a sieve analysis give, per m³ of suspension, m₀ = ${num(m[0])} 1/m³, m₁ = ${num(m[1])} 1/m², m₂ = ${num(m[2])} 1/m and m₃ = ${g(m[3])}.  Find the number mean, the surface mean and the coefficient of variation, and say whether the product can come from one stirred vessel with growth independent of size.`,
      a: <>L₁,₀ = m₁/m₀ = {um(s.L10)}; L₃,₂ = m₃/m₂ = {um(s.L32)}; CV = √(m₀m₂/m₁² − 1) = {g(golden("fvm", "CV"))}.  The ratio of the two means is {g(s.L32 / s.L10)}, against 3 for an exponential, and the coefficient is close to 1.
        Both agree with one stirred vessel within the accuracy of the classes.</> },
    { id: "p3", q: `A vessel with a residence time of ${g(one.residenceTime / 60)} min gives a mass mean size of ${um(one.L_meanMass)} at S = ${g(one.supersaturation)}.  With ten times the volume it gives ${um(ten.L_meanMass)} at S = ${g(ten.supersaturation)}.  Find the growth rate in both, and explain why ten times the time gives ${g(ten.L_meanMass / one.L_meanMass)} times the size.`,
      a: <>L₄,₃ = 4Gτ, so G = L₄,₃/(4τ): {sci(one.L_meanMass / 4 / one.residenceTime)} m/s in the small vessel and {sci(ten.L_meanMass / 4 / ten.residenceTime)} m/s in the large one.  S − 1 falls from {g(one.supersaturation - 1)} to {g(ten.supersaturation - 1)}, and
        the growth rate falls in the same proportion because g = {ORDERS.growth}.  The gain in time is almost cancelled by the loss of growth.</> },
    { id: "p4", q: "A batch is closed: its outflow is zero.  Nucleation and growth are held constant from a clear solution.  Write the first four moments against time and check the units of the last.",
      a: <>From dm₀/dt = B₀, m₀ = B₀t.  Each equation integrates the one before: m₁ = B₀Gt²/2, m₂ = 2G∫m₁dt = B₀G²t³/3, m₃ = 3G∫m₂dt = B₀G³t⁴/4.  Units of m₃: (1/(m³ s)) (m/s)³ s⁴ = 1, a volume of crystals per volume of suspension.  The mass grows
        with the fourth power of time, which is why the start of a batch seems idle.</> },
    { id: "p5", q: `Choose between a longer residence time and a different kinetics to raise the mean size of the sugar product, ${um(4 * L)} by mass, by one half.`,
      a: <>At constant mass the size varies with τ to the power {g((ORDERS.nucleation / ORDERS.growth - 1) / (ORDERS.nucleation / ORDERS.growth + 3))}, so a factor of 1.5 needs a residence time 1.5⁵ = {g(1.5 ** 5)} times longer.  With the residence time
        kept, m₃ = 6B₀G³τ⁴ constant asks for G 1.5 times larger and B₀ 1.5³ = {g(1.5 ** 3)} times smaller: dissolving the fines or stirring gently, which act on the number of nuclei, costs less than a vessel of that size.</> },
  ];
  return (
    <Card id="problems" title="Five problems, each with its solution" marks={<>{engineMark("antisolvent", "data of the first problem")}{engineMark("fvm", "data of the second")}{engineMark("msmpr", "data of the third and fifth")}{pageMark("each solution shows its working")}</>}>
      {P.map((p, i) => (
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
  ({ id, title: CRYST_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function CrystallizationTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: CRYST_TITLE,
    question: CRYST_OPENING,
    openingNumber: (
      <Text size="sm" data-opening-number="">
        The sugar crystallizer of this chapter recovers {pc(golden("msmpr", "yield"))} of its solute as crystals with a mass mean size of {um(golden("msmpr", "L_meanMass"))}.
        {" "}{engineMark("msmpr", "yield and mean size")}
      </Text>
    ),
    steps: CRYST_STEPS, quiz: CRYST_QUIZ, limits: CRYST_LIMITS, predictions: [],
    blocks: [
      { id: "supersaturation", title: CRYST_STEPS[0]!.title, pieces: [bench(<VesselCard />), { kind: "step", n: 1 }, bench(<RatioExample />)] },
      section("yield", 2, bench(<YieldCard />)),
      section("rates", 3, bench(<RatesExample />)),
      section("population-balance", 4, bench(<LineCard />)),
      section("moments", 5, bench(<MomentsCard />)),
      section("mean-sizes", 6, bench(<MeansCard />)),
      section("moment-equations", 7, bench(<BatchCard />)),
      section("size-dependent-growth", 8, bench(<GrowthLawCard />)),
      section("solute-balance", 9, bench(<BalanceExample />)),
      section("residence-time", 10, bench(<LeverCard />)),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="crystallization" doc={doc} />;
}

export default CrystallizationTool;
