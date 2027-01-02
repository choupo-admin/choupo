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
  ExtractorHardwareTool -- the chapter `extractor-hardware` (BACKLOG C218,
  C219): from ideal extraction stages to a column or a row of mixer-settlers.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The cascades, the densities and
  the viscosities are native runs.  The engine sizes no extractor: the drop, the
  slip relation, the flooding point, the diameter and the settler are worked in
  bin/curate/c218_extractor_rows.py, and every card that uses them says so.  The
  holdups, the interfacial tensions, the HETS and the stage efficiencies are read
  in four open works.  The two controls choose among recorded rows: the ratio of
  the flows in section 5, the part of flooding in section 6.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, SegmentedControl, Stack, Table, Text, Title } from "@mantine/core";

import {
  AT_180, BASE, CURVE_VK, DECLARED_HETS, DESIGN, DOUBLED, DROPS, EFFICIENCY, HEIGHT, HETS_RUN, MEAN_VK, NEAREST, OWN_HIGH, OWN_LOW, PAIR, PARTS, RISE, RUNS, RUN_SECTION, STOP, STREAMS, TENSION, TESTS, TEST_D_HIGH, TEST_D_LOW, TOLUENE, TOTAL_M3, VKS,
  areaOf, cascade, curve, design, drop, f, g, holdupOff, pct, pick, ratio, run, settler, slip, t, units, CASCADE, type CurveId,
} from "./extractorHardwareFacts.js";
import { ColumnsFigure, DesignFigure, DiameterFigure, DropFigure, FloodFigure, HetsFigure, HoldupFigure, IdealStageFigure, SettleFigure, StagesFigure, TradeFigure, type Known } from "./ExtractorHardwareFigures.js";
import { EXTRACTOR_LIMITS, EXTRACTOR_OPENING, EXTRACTOR_QUIZ, EXTRACTOR_STEPS, EXTRACTOR_TITLE } from "./extractorHardwareLesson.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const FINGER = { label: { minHeight: 40, display: "flex", alignItems: "center", justifyContent: "center" } } as const, FOLD = { cursor: "pointer", minHeight: 40, lineHeight: "40px" } as const;
const CASE = "steady/absorption/extract03_acetic_acid_mibk_perry";
const runMark = (note: string): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: CASE, commit: "stored results" }} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const declared = (note: string): JSX.Element => <OriginMark of="assumption" note={note} />;
const read = (note: string): JSX.Element => <OriginMark of="reference" note={note} />;
const LIQUIDS = "flows, densities and viscosities of the two liquids", NOT_ENGINE = "the vessel, which no unit of the engine sizes", RUN_NOTE = "ten runs of Torkaman and co-workers (2024), Table 1", VK_NOTE = "characteristic velocity";
const Vd = <>V<sub>d</sub></>, Vdf = <>V<sub>df</sub></>, VK = <>V<sub>K</sub></>, phi = <>φ</>, phif = <>φ<sub>f</sub></>;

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
const Choice = ({ label, value, data, onChange }: { label: string; value: string; data: { value: string; label: string }[]; onChange: (v: string) => void }): JSX.Element =>
  <Box style={{ overflowX: "auto", maxWidth: "100%" }}><SegmentedControl size="xs" styles={FINGER} aria-label={label} value={value} data={data} onChange={onChange} /></Box>;

// ---- section 1 ------------------------------------------------------------------------------------------

function StagesCard(): JSX.Element {
  const acid = STREAMS.feed.kg * STREAMS.feed.w.aceticAcid + STREAMS.solvent.kg * STREAMS.solvent.w.aceticAcid, left = (c: (typeof CASCADE)[number]): number => acid * (1 - c.recovery);
  const rows = [...CASCADE.map((c): [number, string[]] => [c.N, [String(c.N), pct(c.recovery, 2), f(left(c), 1)]]), [STOP.N, [String(STOP.N), "no result", "no result"]] as [number, string[]]].sort((a, b) => a[0] - b[0]).map((r) => r[1]);
  return (
    <Card id="stages" title="Example 1. What the fifth stage is worth"
      marks={<>{runMark("eight cascades with 2 to 10 ideal stages, and the one that stopped")}{pageMark("kilograms of acid from the recovery")}</>}>
      <Text size="sm">The unknown is the number of ideal stages.</Text>
      <StagesFigure />
      <Grid id="stages" head={["ideal stages", "acid recovered, %", "acid left in the water, kg/h"]} rows={rows} mark="5" />
      <Text size="sm">The feed brings 10 000 × 0.2 = 2000 kg of acid in an hour, and the solvent another {f(STREAMS.solvent.kg * STREAMS.solvent.w.aceticAcid, 0)} kg.  With four stages {f(left(cascade(4)), 0)} kg stay in the water, with five {f(left(cascade(5)), 0)} and with six {f(left(cascade(6)), 0)}.  The fifth stage saves {f(left(cascade(4)) - left(cascade(5)), 0)} kg/h.  The rest of the chapter works with five stages, because three more after the seventh save only {f(left(cascade(7)) - left(cascade(10)), 1)} kg/h together.</Text>
    </Card>
  );
}

// ---- section 2 ------------------------------------------------------------------------------------------

function ColumnsCard(): JSX.Element {
  const s = STREAMS, a = design("solvent", 50), b = design("water", 50);
  return (
    <Card id="columns" title="Example 2. From tonnes to cubic meters, and which liquid to disperse"
      marks={<>{runMark(LIQUIDS)}{declared("drops of 2 mm for both choices")}{pageMark(`volume flows, holdup and surface: ${NOT_ENGINE}`)}</>}>
      <Text size="sm">The unknown is the liquid that should form the drops.</Text>
      <ColumnsFigure />
      <Grid id="flows" head={["stream", "mass flow, t/h", "density, kg/m³", "volume flow, m³/h", "end of the column"]} rows={[
        ["feed", t(s.feed.kg), f(s.feed.rho, 0), f(s.feed.m3, 1), "feed end, enters"], ["extract", t(s.extract.kg), f(s.extract.rho, 0), f(s.extract.m3, 1), "feed end, leaves"],
        ["solvent", t(s.solvent.kg), f(s.solvent.rho, 0), f(s.solvent.m3, 1), "other end, enters"], ["raffinate", t(s.raffinate.kg), f(s.raffinate.rho, 0), f(s.raffinate.m3, 1), "other end, leaves"]]} />
      <Text size="sm">At the feed end {f(s.extract.m3, 1)} + {f(s.feed.m3, 1)} = {f(TOTAL_M3, 1)} m³/h pass each other, at the other end {f(s.solvent.m3 + s.raffinate.m3, 1)}.  The feed end is the busy one, so the column is sized there.</Text>
      <Text size="sm">Solvent as drops: the holdup is {f(a.phi, 3)}, so a = 6 × {f(a.phi, 3)}/0.002 = {f(areaOf(a.phi, 2), 0)} m²/m³.  Water as drops: 6 × {f(b.phi, 3)}/0.002 = {f(areaOf(b.phi, 2), 0)} m²/m³.  Section 6 shows where the two holdups come from.  The larger flow gives {f(a.phi / b.phi, 1)} times the surface.</Text>
    </Card>
  );
}

// ---- section 3 ------------------------------------------------------------------------------------------

function DropCard(): JSX.Element {
  const small = drop(0.1), two = drop(2), cd = (Re: number): number => (24 / Re) * (1 + 0.15 * Re ** 0.687), G = 9.80665;
  return (
    <Card id="drop" title="Example 3. A drop of 0.1 mm by hand, and one of 2 mm"
      marks={<>{runMark("densities and viscosity at the feed end")}{pageMark(`the balance of one drop: ${NOT_ENGINE}`)}</>}>
      <Text size="sm">The unknown is the speed of one drop alone.</Text>
      <DropFigure />
      <Text size="sm">At the feed end the water phase has {f(PAIR.rho, 0)} kg/m³ and {f(1000 * PAIR.mu, 3)} mPa s, and the solvent phase is {f(PAIR.drho, 0)} kg/m³ lighter.  For a drop of 0.1 mm Stokes' law gives {f(PAIR.drho, 0)} × 9.81 × (10⁻⁴)²/(18 × {f(1000 * PAIR.mu, 3)} × 10⁻³) = {g((PAIR.drho * G * 1e-8) / (18 * PAIR.mu) * 1e3, 2)} × 10⁻³ m/s.  Its Reynolds number is {g(small.Re, 1)}, so the law may be used.</Text>
      <Text size="sm">For 2 mm the same formula gives {f(two.stokes, 0)} mm/s.  With that speed the Reynolds number would be {f((PAIR.rho * two.stokes * 1e-3 * 2e-3) / PAIR.mu, 0)}, far outside Stokes' range.  So a speed is tried, Re and the drag coefficient follow, and the balance gives a better speed.  The trials end at {f(two.u, 1)} mm/s: Re = {f(two.Re, 0)}, C<sub>D</sub> = 24/{f(two.Re, 0)} × (1 + 0.15 × {f(two.Re, 0)}<sup>0.687</sup>) = {f(cd(two.Re), 2)}.</Text>
      <Grid id="drops" head={["diameter, mm", "Stokes' law, mm/s", "drag law, mm/s", "Reynolds number", "Stokes over drag law"]} rows={DROPS.map((r) => [String(r.d), g(r.stokes, 3), g(r.u, 3), g(r.Re, r.Re > 99 ? 3 : 2), f(r.stokes / r.u, 2)])} />
    </Card>
  );
}

// ---- section 4 ------------------------------------------------------------------------------------------

function HoldupCard(): JSX.Element {
  const r = run(3);
  return (
    <Card id="holdup" title="Example 4. One measured run by hand"
      marks={<>{read(RUN_NOTE)}{pageMark("slip, characteristic velocity and the holdup it gives back")}</>}>
      <Text size="sm">The unknown is the speed of the drops in a crowd, given by one number, the characteristic velocity.</Text>
      <HoldupFigure />
      <Text size="sm">Run 3 sends {r.Qc} L/h of each liquid through a column with a cross-section of {f(1e4 * RUN_SECTION, 1)} cm².  Each superficial velocity is {f(r.Vd, 3)} mm/s, about the speed of the tip of a wristwatch's second hand.  The drops fill {f(r.phi, 3)} of the volume.</Text>
      <Text size="sm">So the drops really move at {f(r.Vd, 3)}/{f(r.phi, 3)} = {f(r.Vd / r.phi, 2)} mm/s, and the water at {f(r.Vc, 3)}/{f(1 - r.phi, 3)} = {f(r.Vc / (1 - r.phi), 2)} mm/s the other way.  The slip is their sum, {f(slip(r.Vd, r.Vc, r.phi), 2)} mm/s.  Divided by the free share, {f(1 - r.phi, 3)}, it gives {VK} = {f(r.VK, 2)} mm/s.</Text>
      <Grid id="runs" head={["run", "water, L/h", "drops, L/h", "turns per minute", "drop size, mm", "holdup", "slip, mm/s", "characteristic velocity, mm/s", `holdup from ${f(MEAN_VK, 1)} mm/s`]}
        rows={RUNS.map((q) => [String(q.run), String(q.Qc), String(q.Qd), String(q.rpm), f(q.d32, 2), f(q.phi, 3), f(q.slip, 1), f(q.VK, 1), q.phiFromMean === undefined ? "–" : f(q.phiFromMean, 3)])} mark="3" />
      <Text size="sm">The seven runs at 180 turns per minute have characteristic velocities of {f(Math.min(...AT_180.map((q) => q.VK)), 1)} to {f(Math.max(...AT_180.map((q) => q.VK)), 1)} mm/s, {f(MEAN_VK, 1)} on average.  With the average alone the largest error of the holdup is {pct(holdupOff, 0)} %.</Text>
    </Card>
  );
}

// ---- section 5 ------------------------------------------------------------------------------------------

const FLOW_RATIOS: readonly { value: CurveId; label: string }[] = [{ value: "0.2", label: "0.2" }, { value: "solvent", label: f(curve("solvent").R, 2) }, { value: "1", label: "1" }, { value: "water", label: f(curve("water").R, 1) }, { value: "5", label: "5" }];
function FloodCard(): JSX.Element {
  const [id, setId] = useState<CurveId>("solvent"), c = curve(id), root = Math.sqrt(1 + 8 * c.R);
  const whose = id === "solvent" ? "This is the ratio of the example with solvent as drops." : id === "water" ? "This is the ratio of the example with water as drops." : "";
  return (
    <Card id="flood" title="Example 5. The top of the curve"
      marks={<>{runMark("the two volume flows of the example")}{declared(`${VK_NOTE}, ${CURVE_VK} mm/s`)}{pageMark("the slip relation and its top, derived in this section")}</>}>
      <Text size="sm">The unknown is the largest velocity of the drops that the column still passes.</Text>
      <Text size="sm">Flow of the continuous phase over flow of the drops:</Text>
      <Choice label="ratio of the flows" value={id} onChange={(v) => setId(v as CurveId)} data={FLOW_RATIOS.map((q) => ({ ...q }))} />
      <FloodFigure on={id} />
      <Text size="sm" data-flood="">{whose} {phif} = 2/(3 + √(1 + 8 × {g(c.R, 3)})) = 2/(3 + {f(root, 3)}) = {f(c.phif, 3)}.  The drops pass at most {Vdf} = 2 × {CURVE_VK} × {f(c.phif, 3)}² × {f(1 - c.phif, 3)} = {f(2 * CURVE_VK * c.phif ** 2 * (1 - c.phif), 2)} mm/s, while the other liquid runs at {g(c.R, 3)} × {f(c.Vdf, 2)} = {f(c.Vcf, 2)} mm/s.</Text>
      <Text size="sm">A look along the curve of the example confirms the top.  At a holdup of 0.3 the flow of drops is {f(curve("solvent").Vd[29]!, 2)} mm/s, at 0.4 it is {f(curve("solvent").Vd[39]!, 2)}, and at 0.5 it is down to {f(curve("solvent").Vd[49]!, 2)}.</Text>
    </Card>
  );
}

// ---- section 6 ------------------------------------------------------------------------------------------

function DiameterCard(): JSX.Element {
  const [part, setPart] = useState(0.5), d = design("solvent", 50, part), Q = DESIGN.solvent.Qd, both = STREAMS.feed.kg + STREAMS.solvent.kg;
  return (
    <Card id="diameter" title="Example 6. Three velocities, three diameters"
      marks={<>{runMark("volume flows at the feed end")}{declared(`${VK_NOTE} (three values) and the part of flooding`)}{read("Geier and Browne (1977), Table 42: loads of seven test columns")}{pageMark(NOT_ENGINE)}</>}>
      <Text size="sm">The unknown is the diameter.</Text>
      <Text size="sm">Part of the flooding flow:</Text>
      <Choice label="part of flooding" value={String(part)} onChange={(v) => setPart(Number(v))} data={PARTS.map((p) => ({ value: String(p), label: `${f(100 * p, 0)} %` }))} />
      <DiameterFigure part={part} />
      <Text size="sm" data-diameter="">For {VK} = 50 mm/s and solvent as drops the top was {f(d.Vdf, 2)} mm/s.  At {f(100 * part, 0)} % of it the cross-section is {f(Q, 2)}/3600/({f(part, 1)} × {f(d.Vdf, 2)} × 10⁻³) = {f(d.area, 2)} m², and the diameter √(4 × {f(d.area, 2)}/π) = {f(d.D, 2)} m.  The drops then fill {pct(d.phi, 1)} % of the column.</Text>
      <Grid id="diameters" head={["characteristic velocity, mm/s", "solvent as drops: cross-section, m²", "diameter, m", "water as drops: cross-section, m²", "its diameter, m"]}
        rows={VKS.map((v) => { const a = design("solvent", v, part), b = design("water", v, part); return [f(v, 0), f(a.area, 2), f(a.D, 2), f(b.area, 2), f(b.D, 2)]; })} />
      <Text size="sm">At half of flooding the range is {f(design("solvent", 100).D, 1)} to {f(design("solvent", 20).D, 1)} m with solvent as drops.  A test on a pilot column narrows it, and a finer calculation does not.</Text>
      <Text size="sm">Now the second route.  The table lists the best results of test columns with MIBK, water and acetic acid.  The load is the flow of both liquids over the cross-section.  The example has {t(both, 0)} t/h of them, so test 6 gives {t(both, 0)}/{t(TESTS[5]!.load, 1)} = {f(TESTS[5]!.area, 2)} m² and {f(TESTS[5]!.D, 2)} m.  All seven lie between {f(TEST_D_LOW, 1)} and {f(TEST_D_HIGH, 1)} m.</Text>
      <Grid id="tests" head={["test", "column", "width, mm", "acid in the water, %", "load, t/h on each m²", "diameter for the example, m"]} rows={TESTS.map((q, i) => [String(i + 1), q.kind, f(q.width, 0), f(q.acid, 0), t(q.load, 1), f(q.D, 2)])} mark="6" />
    </Card>
  );
}

// ---- section 7 ------------------------------------------------------------------------------------------

function TradeCard(): JSX.Element {
  const a = run(1), b = run(4), cap = b.VK / a.VK;
  return (
    <Card id="trade" title="Example 7. Where the surface comes from, and what it costs"
      marks={<>{read(RUN_NOTE)}{pageMark("surface, characteristic velocity and the two ratios")}</>}>
      <Text size="sm">The unknown is what stirring does to the diameter and to the surface.</Text>
      <TradeFigure />
      <Grid id="speeds" head={["turns per minute", "drop size, mm", "holdup", "surface, m²/m³", "characteristic velocity, mm/s", "metal extracted, %"]} rows={[1, 2, 3, 4].map((n) => { const r = run(n); return [String(r.rpm), f(r.d32, 2), f(r.phi, 3), f(r.area, 0), f(r.VK, 1), f(r.extracted, 0)]; })} />
      <Text size="sm">At 140 turns per minute a = 6 × {f(a.phi, 3)}/(2.44 × 10⁻³) = {f(a.area, 0)} m²/m³, at 200 it is {f(b.area, 0)}.  Smaller drops give a factor of {f(a.d32, 2)}/{f(b.d32, 2)} = {f(a.d32 / b.d32, 2)}, and the larger holdup gives {f(b.phi, 3)}/{f(a.phi, 3)} = {f(b.phi / a.phi, 2)}.  The product is {f((a.d32 / b.d32) * (b.phi / a.phi), 1)}.  Most of the new surface comes from drops that stay longer.</Text>
      <Text size="sm">The flow at flooding is proportional to the characteristic velocity, {f(b.VK, 1)}/{f(a.VK, 1)} = {f(cap, 2)}.  For the same flow the cross-section grows by 1/{f(cap, 2)}, and the diameter by √(1/{f(cap, 2)}) = {f(1 / Math.sqrt(cap), 2)}.</Text>
    </Card>
  );
}

// ---- section 8 ------------------------------------------------------------------------------------------

function HeightCard(): JSX.Element {
  const [lo, hi] = EFFICIENCY.mixerSettler as [number, number], [pl, ph] = EFFICIENCY.perforatedPlate as [number, number], w = TOLUENE.liquids.water.tension * 1e3, o = TOLUENE.liquids.toluene.tension * 1e3;
  return (
    <Card id="height" title="Example 8. Five stages in meters"
      marks={<>{read("Geier and Browne (1977): HETS, Table 42 for these liquids, and stage efficiencies; Ravandeh and Khooshechin (2025): interfacial tensions")}{declared("three values of HETS")}{runMark("one cascade with a declared HETS, and two surface tensions")}{pageMark("numbers of units, heights and lengths")}</>}>
      <Text size="sm">The unknown is the height.</Text>
      <HetsFigure own />
      <details data-fold="hets-other"><summary style={FOLD}><Text span size="sm">Three separations with other liquids</Text></summary><HetsFigure own={false} /></details>
      <Grid id="heights" head={["height of one stage", "five stages, m", "where the value comes from"]} rows={[
        ...DECLARED_HETS.map((h) => [`${f(h, 1)} m`, f(5 * h, 1), "declared here"]), [`${g(OWN_LOW, 2)} m`, g(5 * OWN_LOW, 2), "lowest value read for these liquids, column 25 mm wide"], [`${g(OWN_HIGH, 2)} m`, g(5 * OWN_HIGH, 2), "highest value read for these liquids, packed column 90 mm wide"]]} />
      <Text size="sm">One run of the simulator had a declared HETS of {f(HETS_RUN.value, 3)} m, the value of the widest test column.  It printed a height of {f(HETS_RUN.height, 2)} m, which is 5 × {f(HETS_RUN.value, 3)}, and nothing more is behind that number.</Text>
      <Text size="sm">Mixer-settlers: 5/{f(lo, 2)} = {f(5 / lo, 1)}, so {units(5, lo)} units, or {units(5, hi)} at {pct(hi)} %.  Plain perforated plates: 5/{f(ph, 2)} = {f(5 / ph, 1)}, so {units(5, ph)} plates at best, and {units(5, pl)} at {pct(pl)} %.</Text>
      <Grid id="tensions" head={["pair at 20 °C", "density difference, kg/m³", "interfacial tension, mN/m", "length L, mm"]} rows={TENSION.map((q) => [q.name, f(q.heavy - q.light, 0), f(q.sigma, 1), f(q.length, 1)])} />
      <Text size="sm">For toluene and water L = √({f(TENSION[0]!.sigma, 1)} × 10⁻³/({f(TENSION[0]!.heavy - TENSION[0]!.light, 0)} × 9.81)) = {f(TENSION[0]!.length, 1)} mm.  The surface tensions against vapor are {f(w, 2)} mN/m for water and {f(o, 2)} for toluene, and their difference is {f(w - o, 1)}, not {f(TENSION[0]!.sigma, 1)}.  MIBK and water are not in the table, because no value was read.</Text>
    </Card>
  );
}

// ---- section 9 ------------------------------------------------------------------------------------------

const RULES: readonly (readonly string[])[] = [
  ["few stages, large flows, or solids in the liquids", "mixer-settlers", "much solvent stands in the settlers; hard stirring makes a haze"],
  ["many stages on a small floor", "stirred or pulsed column", "low interfacial tension: the drops hardly settle"],
  ["liquids that separate easily, few stages", "column without moving parts", "little surface, so few stages in a meter"],
  ["almost equal densities, or a product that spoils quickly", "centrifugal machine", "one fast rotor, high cost, sensitive to solids"],
];
const PILOT: readonly (readonly string[])[] = [
  ["How fast are the drops, with the acid crossing?", "holdup at two or three flows, and the flow that floods", "the diameter"],
  ["What does a stage take?", "compositions along the height", "the height"],
  ["Which liquid stays in drops?", "a look through the glass with the real metal inside", "the phase to disperse"],
  ["How long do the liquids need to part?", "a shaken cylinder and a clock, with plant liquids", "the settler"],
  ["Does dirt collect at the interface?", "a run of days with the used solvent", "drains, filters, solvent cleaning"],
];
function ChoiceCard(): JSX.Element {
  const s = settler(0.1), n = units(5, 0.75), wide = design("solvent", 20), low = ratio(1), base = ratio(2);
  return (
    <Card id="choice" title="Example 9. A row of boxes beside a column"
      marks={<>{runMark("volume flows and densities")}{declared(`settlers for drops of 0.1 mm and ${f(RISE, 1)} m deep, HETS of 0.5 m, and the rules of the first table`)}{read("Burkhart (1979) and Geier and Browne (1977) for the exceptions")}{pageMark(NOT_ENGINE)}</>}>
      <Text size="sm">The unknown is the size of a row of mixer-settlers for the same five stages.</Text>
      <SettleFigure />
      <Text size="sm">A drop of 0.1 mm rises at {g(drop(0.1).u, 3)} mm/s and needs {f(1000 * RISE, 0)}/{g(drop(0.1).u, 3)} = {f(drop(0.1).seconds, 0)} s, or {f(s.minutes, 1)} minutes.  Both liquids wait that long, so a settler holds {f(TOTAL_M3, 1)} × {f(s.minutes, 1)}/60 = {f(s.volume, 1)} m³ on a floor of {f(s.floor, 0)} m².  The {n} settlers hold {f(n * s.volume, 0)} m³ on {f(n * s.floor, 0)} m², without the mixers.</Text>
      <Text size="sm">The stirred column has {f(wide.area, 2)} m² × 2.5 m = {f(wide.area * 2.5, 0)} m³ and stands on {f(wide.area, 0)} m² of floor.  If the settlers had to wait for drops of 0.05 mm, each would hold {f(settler(0.05).volume / s.volume, 1)} times more.</Text>
      <Grid id="rules" head={["when", "usual machine", "exception"]} rows={RULES} />
      <Text size="sm">The density difference changes with the solvent.  With equal masses of solvent and feed it is {f(low.rhoWater - low.rhoSolvent, 0)} kg/m³ in place of {f(base.difference, 0)}.  Small drops are then slower by {f(100 * (1 - low.difference / base.difference), 0)} %, before any change of the viscosity.</Text>
      <Grid id="pilot" head={["question for the pilot plant", "what is measured", "what it fixes"]} rows={PILOT} />
    </Card>
  );
}

// ---- the problems --------------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const three = ratio(3), a = pick(three.design.rows, 50), base = design("solvent", 50), r = run(7), wt = design("water", 50), tol = pick(TOLUENE.design.rows, 50), td = TOLUENE.drop;
  const ph = r.phiFromMean!, H = 5 * 0.5;
  const list: { id: string; q: React.ReactNode; a: React.ReactNode }[] = [
    { id: "p1", q: `The plant wants a cleaner raffinate and sends 30 t/h of solvent in place of 20.  The extract is then ${f(three.extractM3, 1)} m³/h, the feed stays at ${f(three.design.Qc, 1)} m³/h.  Find the diameter for solvent as drops, a characteristic velocity of 50 mm/s and half of flooding.  What did the cleaner water cost?`,
      a: <>R = {f(three.design.Qc, 2)}/{f(three.design.Qd, 2)} = {f(three.design.R, 3)}, so {phif} = 2/(3 + √(1 + 8 × {f(three.design.R, 3)})) = {f(three.design.phif, 3)} and {Vdf} = 2 × 50 × {f(three.design.phif, 3)}² × {f(1 - three.design.phif, 3)} = {f(a.Vdf, 1)} mm/s.  The cross-section is {f(three.design.Qd, 2)}/3600/(0.5 × {f(a.Vdf, 2)} × 10⁻³) = {f(a.area, 2)} m², the diameter {f(a.D, 2)} m in place of {f(base.D, 2)}.  The recovery rises from {pct(ratio(2).recovery, 2)} to {pct(three.recovery, 2)} %.  Half as much solvent again, and a cross-section {f(100 * (a.area / base.area - 1), 0)} % larger, buy {f(100 * (three.recovery - ratio(2).recovery), 1)} points.</> },
    { id: "p2", q: `Run 7 of Example 4 sends ${r.Qc} L/h of water and ${r.Qd} L/h of drops through the column, so the superficial velocities are ${f(r.Vc, 3)} and ${f(r.Vd, 2)} mm/s.  Predict the holdup from the average characteristic velocity of ${f(MEAN_VK, 2)} mm/s.  The measured holdup is ${f(r.phi, 3)}.`,
      a: <>Trials of {phi} make the two sides equal.  At {f(r.phi, 3)} the left side is {f(r.Vd, 2)}/{f(r.phi, 3)} + {f(r.Vc, 3)}/{f(1 - r.phi, 3)} = {f(slip(r.Vd, r.Vc, r.phi), 1)} and the right side {f(MEAN_VK, 2)} × {f(1 - r.phi, 3)} = {f(MEAN_VK * (1 - r.phi), 1)}, so more drops are needed.  At {f(ph, 4)} both sides are {f(slip(r.Vd, r.Vc, ph), 1)} mm/s.  The prediction is {f(100 * (ph / r.phi - 1), 0)} % above the measured holdup, the largest miss of the seven runs.</> },
    { id: "p3", q: "A colleague proposes water as drops, because that column is narrower.  Work both columns for a characteristic velocity of 50 mm/s and half of flooding, with drops of 2 mm.  Compare the surface in one meter of height.",
      a: <>Water as drops: R = {f(DESIGN.water.R, 3)}, {phif} = {f(DESIGN.water.phif, 3)}, {Vdf} = {f(wt.Vdf, 2)} mm/s, so the cross-section is {f(DESIGN.water.Qd, 2)}/3600/(0.5 × {f(wt.Vdf, 2)} × 10⁻³) = {f(wt.area, 2)} m² and the diameter {f(wt.D, 2)} m, against {f(base.D, 2)} m.  One meter of height holds {f(areaOf(wt.phi, 2), 0)} × {f(wt.area, 2)} = {f(areaOf(wt.phi, 2) * wt.area, 0)} m² of surface.  With solvent as drops it is {f(areaOf(base.phi, 2), 0)} × {f(base.area, 2)} = {f(areaOf(base.phi, 2) * base.area, 0)} m², {f((areaOf(base.phi, 2) * base.area) / (areaOf(wt.phi, 2) * wt.area), 1)} times more.  If one square meter of drop surface passed the same acid per second in both columns, the narrow one would have to be {f((areaOf(base.phi, 2) * base.area) / (areaOf(wt.phi, 2) * wt.area), 1)} times as tall.  That is an assumption: with the phases exchanged the resistance inside and outside the drops changes, and so does the mixing along the column.  Solvent as drops is the better start, unless it wets the plates.</> },
    { id: "p4", q: `Toluene takes acetone out of water at 20 °C: 10 t/h of water with 5 % of acetone, 10 t/h of toluene, five ideal stages, ${pct(TOLUENE.recovery["5"], 1)} % recovered.  At the feed end the toluene phase flows at ${f(TOLUENE.design.Qd, 1)} m³/h and the water at ${f(TOLUENE.design.Qc, 1)}.  The densities differ by ${f(TOLUENE.pair.drho, 0)} kg/m³ and the water phase has ${f(1000 * TOLUENE.pair.mu, 2)} mPa s.  How fast is a free drop of 2 mm?  Size a column with toluene as drops for 50 mm/s, half of flooding and a declared HETS of 0.5 m.`,
      a: <>The drag law gives {f(td.u, 0)} mm/s at Re = {f(td.Re, 0)}, where Stokes' law would say {f(td.stokes, 0)}.  R = {f(TOLUENE.design.R, 3)}, so {phif} = {f(TOLUENE.design.phif, 3)} and {Vdf} = {f(tol.Vdf, 2)} mm/s.  The cross-section is {f(TOLUENE.design.Qd, 2)}/3600/(0.5 × {f(tol.Vdf, 2)} × 10⁻³) = {f(tol.area, 2)} m², the diameter {f(tol.D, 2)} m and the height 5 × 0.5 = {f(H, 1)} m.  {Vd} at work is {f(0.5 * tol.Vdf, 1)} mm/s, and the declared 50 mm/s is close to a free drop.  A stirred column would be wider.</> },
    { id: "p5", q: `The plant doubles.  It now has to clean 20 t/h of the same water with 40 t/h of solvent.  The column of the chapter, ${f(base.D, 2)} m wide and ${f(HEIGHT, 1)} m high in its middle case, is to be replaced by one larger column.  What are its diameter and its height?`,
      a: <><b>What can be computed.</b>  The ratio of the two flows is the same, so the holdup at flooding is the same.  With the same drops and the same part of flooding the drops may move as fast as before, {f(base.part * base.Vdf, 2)} mm/s.  Twice the flow at the same velocity needs twice the cross-section, 2 × {f(base.area, 2)} = {f(DOUBLED.area, 2)} m², and √2 times the diameter: {f(base.D, 2)} × 1.414 = {f(DOUBLED.D, 2)} m.<br /><b>What needs assumptions.</b>  The first is that the larger machine makes the same drops with the same characteristic velocity, {BASE.VK} mm/s, which was declared and not measured.  The second is about the height.  The stages are still five, so the height stays {f(HEIGHT, 1)} m only if one stage still takes {f(BASE.HETS, 1)} m.  Nothing computed here says so, and the test columns suggest the opposite: one type took {f(OWN_LOW, 2)} m in a width of {f(TESTS.find((q) => q.hets === OWN_LOW)!.width, 0)} mm and {f(NEAREST.hets, 2)} m in {f(NEAREST.width, 0)} mm.  A wider column is likely to need more height.<br /><b>What is still needed.</b>  The characteristic velocity and the HETS of this pair of liquids at two widths, and the time that the drops need to join, for the settling zones.  Two columns of the old size, side by side, avoid the question of the width.</> },
  ];
  return (
    <Card id="problems" title="Five problems, each with its solution" marks={<>{runMark("cascades with acetic acid and with acetone, and their liquids")}{declared("characteristic velocity, part of flooding and HETS")}{read("the measured run of the second problem")}{pageMark("each solution shows its working")}</>}>
      {list.map((q, i) => (
        <Box key={q.id} data-problem={q.id}>
          {q.id === "p5" && <Title order={6} mt="xs">A last problem, with no formula given</Title>}
          <Text size="sm"><b>{i + 1}.</b> {q.q}</Text>
          <details><summary style={FOLD}><Text span size="sm">Worked solution</Text></summary><Text size="sm" mt={4}>{q.a}</Text></details>
        </Box>
      ))}
    </Card>
  );
}

// ---- the chapter ----------------------------------------------------------------------------------------------

const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
  ({ id, title: EXTRACTOR_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

const SO_FAR: Record<Known, string> = {
  1: "The design so far: the stages", 2: "The design so far: which liquid makes drops", 3: "The design so far: how fast the drops may move",
  4: "The design so far: the diameter", 5: "The design of the column",
};

/** The design so far, after a group of examples: the same drawing and table each time, filled as far as the chapter has come. */
const soFar = (known: Known): Piece => bench(
  <Box p="xs" style={CARD} data-design-stage={known}>
    <Title order={5}>{SO_FAR[known]}</Title>
    <DesignFigure known={known} mark={<Box>{runMark("five ideal stages and the recovery")}{known >= 3 && <>{declared(`half of flooding, three characteristic velocities${known >= 5 ? " and the HETS" : ""}`)}{pageMark(NOT_ENGINE)}</>}</Box>} />
  </Box>);

export function ExtractorHardwareTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: EXTRACTOR_TITLE,
    question: EXTRACTOR_OPENING,
    openingNumber: (
      <Text component="div" size="sm" data-opening-number="">
        Five ideal stages recover {pct(cascade(5).recovery, 1)} % of the acid.  The column for them is {f(design("solvent", 100).D, 1)} to {f(design("solvent", 20).D, 1)} m wide, depending on how fast its drops move, and that speed has to be measured.  The chapter explains the range and what narrows it. {runMark("the cascade and its liquids")}{declared(VK_NOTE)}{pageMark(NOT_ENGINE)}
      </Text>
    ),
    steps: EXTRACTOR_STEPS, quiz: EXTRACTOR_QUIZ, limits: EXTRACTOR_LIMITS, predictions: [],
    blocks: [
      { id: "stages", title: EXTRACTOR_STEPS[0]!.title, pieces: [bench(<IdealStageFigure />), { kind: "step", n: 1 }, bench(<StagesCard />), soFar(1)] },
      section("which-drops", 2, bench(<ColumnsCard />), soFar(2)),
      section("one-drop", 3, bench(<DropCard />)),
      section("many-drops", 4, bench(<HoldupCard />)),
      section("flooding", 5, bench(<FloodCard />), soFar(3)),
      section("diameter", 6, bench(<DiameterCard />)),
      section("stirring", 7, bench(<TradeCard />), soFar(4)),
      section("height", 8, bench(<HeightCard />)),
      section("choice", 9, bench(<ChoiceCard />), soFar(5)),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="extractor-hardware" doc={doc} />;
}

export default ExtractorHardwareTool;
