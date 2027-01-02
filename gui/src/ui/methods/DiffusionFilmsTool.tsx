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
  DiffusionFilmsTool -- the chapter `diffusion-and-films` (BACKLOG C1062): how
  far a molecule gets by diffusion, why its diffusivity has the size it has,
  what an estimate is worth, and what a film thickness is.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Diffusivities, viscosities,
  molar volumes and coefficients are native runs stored in
  diffusionFilmsTable.json; the recommended gas values are those of Marrero and
  Mason (1972).  Walks, distances, times, deviations, film thicknesses and
  exponents are page arithmetic in diffusionFilmsFacts.ts.  The two controls
  choose a time and a picture; no diffusivity is computed on the page.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, SegmentedControl, Stack, Table, Text, Title } from "@mantine/core";

import {
  CELL, CLOUD_STEPS, D_GAS, D_LIQUID, D_PORE, FILMS, HELD, IONS, ION_NAME, LIQ, MEASURED, MIX, NAME, PICTURES, RECOMMENDED, RECORDS, SOLUTES, THICKNESSES, TIMES, TORTUOSITY, YEAR,
  cellFilm, cloud, contactTime, density, deviation, duration, e, exponentOf, f, film, filmLength, freePathFromD, g, gasD, gasDp, heldAt, length, liqD, meanMass, meanSpeed, meanSquare, muWater, pairName, reach, sphereRadius, stagnantFactor, timeOver, walks, wallConcentration, type PictureId, type TimeId,
} from "./diffusionFilmsFacts.js";
import { CloudFigure, GasFigure, HeldFigure, LiquidFigure, MixtureFigure, PicturesFigure, PressureFigure, REACH_LINES, ReachFigure, ScaleFigure } from "./DiffusionFilmsFigures.js";
import { DIFFUSION_LIMITS, DIFFUSION_OPENING, DIFFUSION_QUIZ, DIFFUSION_STEPS, DIFFUSION_TITLE } from "./diffusionFilmsLesson.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const GAS_CASE = "props/heat/psychro02_air_water", LIQUID_CASE = "props/transport/headNumbers01_water_nitrogen_20C", MIX_CASE = "props/transport/liquidDiffusivity01_pelkonen_ternary", PACK_CASE = "props/transport/packingAnchor01_mellapak250Y_valenz", CELL_CASE = "props/membrane/polarisation01_geraldes_afonso_table1";
const runMark = (note: string, run: string): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: run, commit: "stored results" }} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const declared = (note: string): JSX.Element => <OriginMark of="assumption" note={note} />;
const read = (note: string): JSX.Element => <OriginMark of="reference" note={note} />;
const C25 = 298.15;
/** The first column stays in view when a wide table slides under the finger. */
const STAY = { position: "sticky", left: 0, background: "light-dark(var(--mantine-color-gray-0), var(--mantine-color-dark-7))" } as const;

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
        <Table.Thead><Table.Tr>{head.map((h, i) => <Table.Th key={h} style={i === 0 ? STAY : undefined}>{h}</Table.Th>)}</Table.Tr></Table.Thead>
        <Table.Tbody>{rows.map((r) => <Table.Tr key={r[0]} data-row={r[0]} style={r[0] === mark ? { fontWeight: 700, background: "var(--mantine-color-default-hover)" } : undefined}>{r.map((c, i) => <Table.Td key={head[i]} style={{ ...(i === 0 ? STAY : {}), ...(c.includes("× 10") ? { whiteSpace: "nowrap" } : {}) }}>{c}</Table.Td>)}</Table.Tr>)}</Table.Tbody>
      </Table>
    </Box>
  );
}
const Choice = ({ label, value, data, onChange }: { label: string; value: string; data: { value: string; label: string }[]; onChange: (v: string) => void }): JSX.Element =>
  <Box style={{ overflowX: "auto", maxWidth: "100%" }}><SegmentedControl size="xs" aria-label={label} value={value} data={data} onChange={onChange} styles={{ label: { minHeight: 40, display: "flex", alignItems: "center", justifyContent: "center" } }} /></Box>;

// ---- section 1 ------------------------------------------------------------------------------------------

function WalkCard(): JSX.Element {
  const [n, setN] = useState<number>(16), c = cloud(n);
  const ends = (n: number): string => walks(n).map(([x, c]) => `${f(x, 0)}${c > 1 ? ` (${c} walks)` : ""}`).join(", ");
  return (
    <Card id="walk" title="Example 1. The walker with the coin" marks={pageMark("every walk is listed and its end is squared")}>
      <Grid id="walk" head={["steps", "walks", "where they end", "mean of the squares", "its square root"]} rows={[1, 2, 3, 4].map((n) => [String(n), String(2 ** n), ends(n), g(meanSquare(n)), f(Math.sqrt(meanSquare(n)), 2)])} />
      <Text size="sm">After four steps there are 16 walks.  Two of them end at a distance of 4, eight at a distance of 2, and six are back at the start.  The mean of the squares is (2 × 16 + 8 × 4 + 6 × 0)/16 = {g(meanSquare(4))}.  The most likely place after an even number of steps is the start itself.  That is why the drop of dye keeps its dark center.</Text>
      <Choice label="steps" value={String(n)} onChange={(v) => setN(Number(v))} data={CLOUD_STEPS.map((q) => ({ value: String(q), label: `${q} ${q === 1 ? "step" : "steps"}` }))} />
      <CloudFigure n={n} />
      <Text size="sm" data-cloud="">After {n} {n === 1 ? "step" : "steps"} the mean of the positions is {f(c.mean, 0)}, and the root of the mean square is √{n} = {g(c.rms)}.  In one direction this root is √(2 D t).  The chapter drops the 2 and uses √(D t), here {g(c.rms / Math.SQRT2)} steps, as the distance.</Text>
    </Card>
  );
}

function ReachCard(): JSX.Element {
  const [id, setId] = useState<TimeId>("s"), time = TIMES.find((q) => q.id === id)!, spans = [[1e-5, "10 µm"], [1e-3, "1 mm"], [1e-2, "1 cm"], [1, "1 m"]] as const;
  return (
    <Card id="reach" title="Example 2. Choose a time, read the distance"
      marks={<>{runMark("water vapor in air at 1 atm, and ethanol in water, both at 25 °C", GAS_CASE)}{declared(`the pores of the solid are full of water and make the way ${TORTUOSITY} times slower (a tortuosity of ${TORTUOSITY})`)}{pageMark("L = √(D t) and t = L²/D")}</>}>
      <Choice label="time" value={id} onChange={(v) => setId(v as TimeId)} data={TIMES.map((q) => ({ value: q.id, label: q.label }))} />
      <ReachFigure t={time.t} />
      <Text size="sm" data-reach="">In {time.label} the vapor gets {length(reach(D_GAS, time.t))} far, the solute in water {length(reach(D_LIQUID, time.t))}, and in the wet pores {length(reach(D_PORE, time.t))}.</Text>
      <Grid id="times" head={["distance", ...REACH_LINES.map((q) => q.name)]} rows={spans.map(([L, name]) => [name, ...REACH_LINES.map((q) => duration(timeOver(L, q.D)))])} />
      <Text size="sm">The diffusivities are {e(D_GAS)} m²/s for the vapor and {e(D_LIQUID)} m²/s for the solute in water.  Over 1 mm the solute needs (10⁻³)²/({e(D_LIQUID)}) = {f(timeOver(1e-3, D_LIQUID), 0)} s, or {f(timeOver(1e-3, D_LIQUID) / 60, 0)} minutes.  Over 1 m it needs a million times longer.  The last row of the table is the reason for stirrers.</Text>
    </Card>
  );
}

// ---- section 2 ------------------------------------------------------------------------------------------

function GasCard(): JSX.Element {
  const N2 = RECORDS.N2.M, v = meanSpeed(C25, N2), D = gasD("O2-N2"), lambda = freePathFromD(D, v), a = RECORDS.water, b = RECORDS.air;
  const M = meanMass(a.M, b.M), sum = Math.cbrt(a.volume) + Math.cbrt(b.volume), power = C25 ** 1.75, byHand = (1.43e-7 * power) / (1.01325 * Math.sqrt(M) * sum ** 2);
  return (
    <Card id="gas" title="Example 3. Speed times path, and then the correlation"
      marks={<>{runMark("twelve pairs at 1 atm between 0 and 200 °C", GAS_CASE)}{pageMark("mean speed and free path; the correlation worked by hand for one pair")}</>}>
      <GasFigure />
      <Text size="sm">The mean speed of a nitrogen molecule at 25 °C is √(8 R T/(π M)) = {f(v, 0)} m/s.  Oxygen in nitrogen has D = {e(D)} m²/s.  The free path that this diffusivity implies is 3 D/v = {f(lambda * 1e6, 2)} µm.  In one second the molecule flies {f(v, 0)} m and gets √(D t) = {length(reach(D, 1))} away.</Text>
      <Text size="sm">Now water vapor in air by the correlation, at 25 °C and 1 atm = 1.013 bar.  The diffusion volumes are {g(a.volume)} for water and {g(b.volume)} for air, and their cube roots add to {f(sum, 3)}.  The mean molar mass is 2/(1/{f(a.M, 3)} + 1/{f(b.M, 3)}) = {f(M, 2)} g/mol.  T to the power 1.75 is {e(power, 3)}.  So D = 1.43 × 10⁻⁷ × {e(power, 3)}/(1.013 × √{f(M, 2)} × {f(sum, 3)}²) = {e(byHand)} m²/s.  The recorded run gives {e(D_GAS)}.</Text>
      <Text size="sm">From 0 to 200 °C every curve rises by the same factor, (473.15/273.15)<sup>1.75</sup> = {f((473.15 / 273.15) ** 1.75, 2)}.</Text>
    </Card>
  );
}

// ---- section 3 ------------------------------------------------------------------------------------------

function PressureCard(): JSX.Element {
  const delta = 1e-3, dy = 0.03, low = 1e4, one = 1e5, cD = (P: number): number => density(P) * gasDp("water-air", P), N = (P: number, y: number): number => (cD(P) * y) / delta;
  const row = (P: number, name: string): string[] => [name, f(density(P), P > one ? 0 : 2), e(gasDp("water-air", P)), e(cD(P), 3), e(N(P, dy))];
  return (
    <Card id="pressure" title="Example 4. Water vapor through a millimeter of air"
      marks={<>{runMark("water vapor in air at 25 °C and four pressures", GAS_CASE)}{declared("a layer of 1 mm and a difference of 0.03 in the mole fraction")}{pageMark("the product c D and the flux")}</>}>
      <PressureFigure />
      <Grid id="pressure" head={["pressure", "c, mol/m³", "D, m²/s", "c D, mol/(m s)", "flux, mol/(m² s)"]} rows={[row(low, "0.1 bar"), row(one, "1 bar"), row(1e6, "10 bar")]} />
      <Text size="sm">At 1 bar the flux is {e(cD(one), 3)} × 0.03/10⁻³ = {e(N(one, dy))} mol/(m² s).  At a tenth of the pressure the second column is ten times smaller, the third ten times larger, and the last one has not moved.</Text>
      <Text size="sm">Now hold the partial pressures.  A mole fraction difference of 0.03 at 1 bar is 0.03 bar of vapor.  At 0.1 bar the same 0.03 bar is a difference of 0.3, and the flux is {e(N(low, 0.3))} mol/(m² s), ten times larger.</Text>
      <Text size="sm">With so much vapor the dilute formula is no longer good.  Let the mole fraction be 0.3 at the wet side and 0 at the other, with air that stands still.  The logarithm of the chapter on mass-transfer coefficients then gives ({e(cD(low), 3)}/10⁻³) × ln(1/(1 − 0.3)) = {e(N(low, 0.3) * stagnantFactor(0.3))} mol/(m² s), {f(100 * (stagnantFactor(0.3) - 1), 0)} % more.</Text>
    </Card>
  );
}

// ---- section 4 ------------------------------------------------------------------------------------------

function LiquidCard(): JSX.Element {
  const cold = 278.15, hot = 353.15, mu = muWater(), radius = (s: "methanol" | "toluene"): string => f(1e9 * sphereRadius(liqD(s), C25, mu), 2);
  const volume = (s: "methanol" | "toluene"): number => ((7.4e-12 * Math.sqrt(2.6 * RECORDS.water.M) * C25) / (1e3 * mu * liqD(s))) ** (1 / 0.6);
  return (
    <Card id="liquid" title="Example 5. The spoon and the molecule"
      marks={<>{runMark("five solutes in water at eight temperatures", LIQUID_CASE)}{pageMark("radius of the sphere, and the molar volume read back from the correlation")}</>}>
      <LiquidFigure />
      <Text size="sm">At 25 °C water has a viscosity of {f(1e3 * mu, 3)} mPa s and methanol in it has D⁰ = {e(liqD("methanol"))} m²/s.  The sphere that would diffuse so fast has a radius of k<sub>B</sub> T/(6 π µ D⁰) = {radius("methanol")} nm.  For toluene the radius is {radius("toluene")} nm.  A methanol molecule is indeed a few tenths of a nanometer across, so a law made for spoons gives the right size for molecules.</Text>
      <Text size="sm">The correlation of Wilke and Chang gives the same two numbers with a molar volume of {f(volume("methanol"), 0)} cm³/mol for methanol and {f(volume("toluene"), 0)} cm³/mol for toluene.  The ratio of the volumes to the power 0.6 is {f((volume("toluene") / volume("methanol")) ** 0.6, 2)}, and that is the ratio of the two diffusivities.</Text>
      <Text size="sm">From 5 to 80 °C the viscosity falls from {f(1e3 * muWater(cold), 3)} to {f(1e3 * muWater(hot), 3)} mPa s, a factor of {f(muWater(cold) / muWater(hot), 2)}.  The temperature adds {f(hot / cold, 2)}.  Together they make {f(liqD("methanol", hot) / liqD("methanol", cold), 1)}, for each of the {SOLUTES.length} solutes alike.</Text>
    </Card>
  );
}

// ---- section 5 ------------------------------------------------------------------------------------------

function HeldCard(): JSX.Element {
  const room = RECOMMENDED["298.15"], hot = RECOMMENDED["448.15"], signed = (v: number): string => `${v > 0 ? "+" : ""}${f(v, 1)}`, inside = HELD.filter((p) => Math.abs(heldAt(p, C25)) <= room[p].band).length;
  return (
    <Card id="held" title="Example 6. Nine gases and three liquids"
      marks={<>{runMark("estimates by the correlations of Fuller and of Wilke and Chang", GAS_CASE)}{read("gas values from Tables 12 and 13 of Marrero and Mason (1972); liquid values from the handbook cited in the case of the ternary mixture")}{pageMark("deviations in percent")}</>}>
      <HeldFigure />
      <Grid id="held" head={["pair", "recommended at 25 °C, 10⁻⁵ m²/s", "uncertainty, % (group)", "estimate, 10⁻⁵ m²/s", "deviation, %", "deviation at 175 °C, %"]}
        rows={HELD.map((p) => [pairName(p), f(1e5 * room[p].D, 4), p === "water-air" ? "5 to 10 (its own)" : `${room[p].band} (${room[p].group})`, f(1e5 * gasD(p), 4), signed(heldAt(p, C25)), signed(heldAt(p, 448.15))])} />
      <Text size="sm">Marrero and Mason sort the pairs into groups by the quality of the data.  Near 27 °C a value of group I is good to 1 %, of group II to 2 % and of group III to 3 %.  Around 230 °C they add 1 % to each.  Water vapor in air stands apart, with 5 to 10 %.  At 25 °C {inside} of the {HELD.length} estimates lie inside these limits.</Text>
      <Text size="sm">Between 25 and 175 °C the recommended value for water in air grows from {f(1e5 * room["water-air"].D, 2)} to {f(1e5 * hot["water-air"].D, 2)}, a factor of {f(hot["water-air"].D / room["water-air"].D, 2)}.  The correlation gives (448.15/298.15)<sup>1.75</sup> = {f((448.15 / C25) ** 1.75, 2)}.  Hydrogen in nitrogen grows by {f(hot["H2-N2"].D / room["H2-N2"].D, 2)}, and there the correlation holds.</Text>
      <Grid id="held-liquids" head={["liquid pair", "measured, 10⁻⁹ m²/s", "estimate, 10⁻⁹ m²/s", "deviation, %"]} rows={MEASURED.map((m) => [`${NAME[m.solute]!} in ${NAME[m.solvent]!}, ${f(m.T - 273.15, 0)} °C`, f(1e9 * m.measured, 2), f(1e9 * m.estimate, 3), signed(deviation(m.estimate, m.measured))])} />
    </Card>
  );
}

// ---- section 6 ------------------------------------------------------------------------------------------

function MixtureCard(): JSX.Element {
  const i = MIX.x.indexOf(0.5), at = (r: keyof typeof MIX.rules): number => MIX.rules[r][i]! * 1e9, t = MIX.ternary, nine = (v: number): string => f(1e9 * v, 2), [a, b] = MIX.ends as [number, number];
  return (
    <Card id="mixture" title="Example 7. Halfway between two liquids"
      marks={<>{runMark("methanol and water at 55 °C by four rules; acetone, benzene and carbon tetrachloride", MIX_CASE)}{read("the measured ternary values, Cullinan and Toor (1965) as cited in the case")}{pageMark("the rule of Vignes at equal mole fractions")}</>}>
      <MixtureFigure />
      <Text size="sm">At equal mole fractions the rule of Vignes is the geometric mean of the ends: √({nine(a)} × {nine(b)}) = {nine(Math.sqrt(a * b))} × 10⁻⁹ m²/s.  The straight line of Caldwell and Babb gives {f(at("CaldwellBabb"), 2)}, which is {f(100 * (at("CaldwellBabb") / at("Vignes") - 1), 0)} % more.</Text>
      <Text size="sm">For {f(t.x[0]!, 2)} acetone, {f(t.x[1]!, 2)} benzene and {f(t.x[2]!, 2)} carbon tetrachloride the four measured numbers are {t.measured.map(nine).join(", ")} × 10⁻⁹ m²/s, and the simulator gives {t.engine.map(nine).join(", ")}.  The second number of each set couples the flux of acetone to the gradient of benzene.  It is negative: benzene that spreads one way pushes acetone the other way.</Text>
    </Card>
  );
}

// ---- section 7 ------------------------------------------------------------------------------------------

function FilmsCard(): JSX.Element {
  const M = FILMS.Mellapak, S = FILMS.SuperRing, dl = film(M.DL[1]!, M.kL[1]!), dg = film(M.DG[1]!, M.kG[1]!), across = (q: (typeof THICKNESSES)[number], D: number): string => duration(timeOver(q.d, D)), by = (id: string) => THICKNESSES.find((q) => q.id === id)!;
  const row = (id: string, D: number, k: number): string[] => { const q = by(id); return [q.name, e(D), e(k), filmLength(q.d), across(q, D)]; };
  return (
    <Card id="films" title="Example 8. Seven films"
      marks={<>{runMark("coefficients of two packings by the laws of Rocha, Bravo and Fair and of Billet and Schultes, and of a stirred membrane cell", PACK_CASE)}{pageMark("δ = D/k and δ²/D")}</>}>
      <ScaleFigure />
      <Grid id="films" head={["place", "D, m²/s", "k, m/s", "D/k", "time to diffuse across"]} rows={[
        row("ring-liquid", S.DL[1]!, S.kL[1]!), row("sheet-liquid", M.DL[1]!, M.kL[1]!), ...IONS.map((k) => row(k, CELL.ions[k].D, CELL.ions[k].k)), row("ring-gas", S.DG[1]!, S.kG[1]!), row("sheet-gas", M.DG[1]!, M.kG[1]!)]} />
      <Text size="sm">For the liquid on the sheet packing, D/k is {e(M.DL[1]!, 0)}/({e(M.kL[1]!)}) = {filmLength(dl)}, and diffusion crosses it in {duration(timeOver(dl, M.DL[1]!))}.  On the gas side the film is {g(dg / dl, 2)} times thicker, and the crossing takes {duration(timeOver(dg, M.DG[1]!))}.  Both sides are done in less than a tenth of a second.</Text>
      <Text size="sm">In the stirred cell the {ION_NAME.dye} has {filmLength(cellFilm("dye"))}, the {ION_NAME.Na} {filmLength(cellFilm("Na"))} and the {ION_NAME.Cl} {filmLength(cellFilm("Cl"))}.  From the dye to the chloride ion D grows {f(CELL.ions.Cl.D / CELL.ions.dye.D, 1)} times and k only {f(CELL.ions.Cl.k / CELL.ions.dye.k, 1)} times.</Text>
    </Card>
  );
}

// ---- section 8 ------------------------------------------------------------------------------------------

function PicturesCard(): JSX.Element {
  const [id, setId] = useState<PictureId>("penetration"), q = PICTURES.find((p) => p.id === id)!, M = FILMS.Mellapak, D = M.DL[1]!, k = M.kL[1]!, slow = liqD("toluene", 293.15), fast = LIQ.O2inWater293;
  const cell = exponentOf(IONS.map((i) => CELL.ions[i].D), IONS.map((i) => CELL.ions[i].k));
  return (
    <Card id="pictures" title="Example 9. Which picture is inside the law?"
      marks={<>{runMark("the packing with D four times larger in three steps, and three solutes of the stirred cell", PACK_CASE)}{pageMark("n = ln(k₂/k₁)/ln(D₂/D₁) and the contact time of the penetration picture")}</>}>
      <Choice label="picture" value={id} onChange={(v) => setId(v as PictureId)} data={PICTURES.map((p) => ({ value: p.id, label: p.name }))} />
      <PicturesFigure picture={id} />
      <Text size="sm" data-picture="">The picture chosen, {q.name}, lets k grow with D to the power {q.power}: with D four times larger, k grows {f(4 ** q.n, 2)} times.  {id === "film" ? "No law in the figure follows this line." : id === "penetration" ? "The liquid side of the packing lies on this line." : "The gas side of the packing and the stirred cell lie on this line."}</Text>
      <Grid id="exponents" head={["law", "D grows", "k grows", "exponent"]} rows={[
        ["packing, liquid side", "4 times", `${f(M.kL[2]! / M.kL[0]!, 2)} times`, f(exponentOf(M.DL, M.kL), 2)], ["packing, gas side", "4 times", `${f(M.kG[2]! / M.kG[0]!, 2)} times`, f(exponentOf(M.DG, M.kG), 2)],
        ["stirred cell", `${f(CELL.ions.Cl.D / CELL.ions.dye.D, 2)} times`, `${f(CELL.ions.Cl.k / CELL.ions.dye.k, 2)} times`, f(cell, 2)]]} />
      <Text size="sm">The penetration picture also gives a time.  For the liquid on the packing t = 4 D/(π k²) = 4 × {e(D, 0)}/(π × ({e(k)})²) = {f(contactTime(D, k), 3)} s.  The law assumes that the liquid meets fresh gas about {f(1 / contactTime(D, k), 0)} times in a second.</Text>
      <Text size="sm">What does the choice cost?  At 20 °C a coefficient measured with oxygen in water, D = {e(fast)} m²/s by the correlation, is needed for toluene with {e(slow)}.  The film picture multiplies k by {f(slow / fast, 2)}, the boundary layer by {f((slow / fast) ** (2 / 3), 2)} and penetration by {f(Math.sqrt(slow / fast), 2)}.  Between the first and the last lies a factor of {f(1 / Math.sqrt(slow / fast), 1)}.</Text>
    </Card>
  );
}

// ---- section 9 ------------------------------------------------------------------------------------------

function WallCard(): JSX.Element {
  const J = CELL.flux, k = CELL.ions.dye.k, plain = wallConcentration(CELL.bulkDye, CELL.permeateDye, J, k), engine = CELL.bulkDye * (1 + CELL.gammaDye);
  return (
    <Card id="wall" title="Example 10. The dye at the membrane"
      marks={<>{runMark("the stirred cell of Example 8 with its dye, sodium and chloride ions", CELL_CASE)}{pageMark("the exponential of the film picture")}</>}>
      <Text size="sm">The liquid crosses the membrane at {e(J)} m/s and the dye has k = {e(k)} m/s, so the ratio is {f(J / k, 3)} and its exponential {f(Math.exp(J / k), 2)}.  With {f(CELL.bulkDye, 0)} mol/m³ in the bulk and {f(CELL.permeateDye, 2)} in the liquid that passes, the film picture puts {f(CELL.permeateDye, 2)} + ({f(CELL.bulkDye, 0)} − {f(CELL.permeateDye, 2)}) × {f(Math.exp(J / k), 2)} = {f(plain, 1)} mol/m³ at the wall.  With nothing passing it would be {f(wallConcentration(CELL.bulkDye, 0, J, k), 1)}.  The simulator finds {f(engine, 1)}.  It adds two effects.  The flow through the wall draws the layer thinner, and the small ions pull on the charged dye.</Text>
    </Card>
  );
}

// ---- the problems --------------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const dye = CELL.ions.dye.D, air = gasD("water-air"), h2 = gasD("water-H2"), L = 5e-3, T1 = C25, T2 = 313.15, m1 = 1e3 * muWater(T1), m2 = 1e3 * muWater(T2), D1 = liqD("acetone"), D2 = (D1 * (T2 / T1) * m1) / m2, M = FILMS.Mellapak, D = M.DL[1]!, k = M.kL[1]!, half = 0.25, slow = half * D;
  const kL = <>k<sub>L</sub></>;
  const list: { id: string; q: React.ReactNode; a: React.ReactNode }[] = [
    { id: "p1", q: `A dye has a diffusivity of ${e(dye, 1)} m²/s in water.  How long does it take to diffuse over 1 cm, and how far does it get in one hour?`,
      a: <>The time is L²/D = (10⁻²)²/({e(dye, 1)}) = {e(timeOver(1e-2, dye), 2)} s, or {f(timeOver(1e-2, dye) / 86400, 1)} days.  In one hour it gets √({e(dye, 1)} × 3600) = {length(reach(dye, 3600))}.  The drop of the opening is still a drop.</> },
    { id: "p2", q: `Water vapor diffuses through 5 mm of still gas at 25 °C and 1 atm, once through air (D = ${e(air)} m²/s) and once through hydrogen (D = ${e(h2)} m²/s).  Compare the times.  What happens to both at 2 atm?`,
      a: <>In air (5 × 10⁻³)²/({e(air)}) = {f(timeOver(L, air), 1)} s, and in hydrogen {f(timeOver(L, h2), 2)} s, {f(h2 / air, 1)} times less.  At 2 atm both diffusivities are halved and both times double, to {f(2 * timeOver(L, air), 1)} and {f(2 * timeOver(L, h2), 2)} s.  The flux for the same mole fractions does not change, because there are twice as many molecules.</> },
    { id: "p3", q: `Acetone in water has D⁰ = ${e(D1, 3)} m²/s at 25 °C.  Water has a viscosity of ${f(m1, 3)} mPa s at 25 °C and ${f(m2, 3)} mPa s at 40 °C.  Find D⁰ at 40 °C.`,
      a: <>D⁰ goes with T/µ.  The temperature gives {f(T2, 2)}/{f(T1, 2)} = {f(T2 / T1, 3)} and the viscosity {f(m1, 3)}/{f(m2, 3)} = {f(m1 / m2, 3)}.  So D⁰ = {e(D1, 3)} × {f(T2 / T1, 3)} × {f(m1 / m2, 3)} = {e(D2)} m²/s.  The recorded run gives {e(liqD("acetone", T2))}.  Without the viscosity the answer would be {f(100 * (1 - m2 / m1), 0)} % too low.</> },
    { id: "p4", q: <>A packing has {kL} = {e(k, 3)} m/s for a solute of {e(D, 0)} m²/s.  Find the film thickness and the contact time.  Then predict {kL} for a solute of {e(slow, 0)} m²/s with each of the three pictures.</>,
      a: <>The film is {e(D, 0)}/({e(k, 3)}) = {filmLength(film(D, k))} and the contact time 4 D/(π k²) = {f(contactTime(D, k), 3)} s.  D falls to a quarter.  The still film gives {kL} × 0.25 = {e(k * half)} m/s, the boundary layer {kL} × 0.25<sup>2/3</sup> = {e(k * half ** (2 / 3))} m/s, and penetration {kL} × 0.5 = {e(k * Math.sqrt(half))} m/s.  The law of this packing uses the last one.</> },
    { id: "p5", q: `A last problem, with no formula given.  A glass tank holds water 20 cm deep, at rest and at 25 °C.  A dye with a diffusivity of ${e(dye, 1)} m²/s is laid at the bottom late in the evening.  Somebody will take a sample at the top twelve hours later and expects an even color.  What will the sample show?`,
      a: <><b>What can be computed.</b>  In twelve hours diffusion carries the dye √({e(dye, 1)} × 43 200) = {length(reach(dye, 43200))}.  To cross 20 cm it needs (0.2)²/({e(dye, 1)}) = {f(timeOver(0.2, dye) / YEAR, 1)} years.  <b>What was assumed.</b>  The water really stands still, and the dye does not make it lighter.  Then the sample is clear.  <b>What is not known.</b>  A tank that is a little warmer on one side starts to flow, and a flow of 1 mm/s crosses 20 cm in 200 s.  The temperatures of the walls and of the room would have to be known.  If the sample does show color, it was carried by a flow and not by diffusion.</> },
  ];
  return (
    <Card id="problems" title="Five problems, each with its solution" marks={<>{runMark("diffusivities, viscosities and coefficients of the recorded runs", GAS_CASE)}{pageMark("each solution shows its working")}</>}>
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
  ({ id, title: DIFFUSION_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function DiffusionFilmsTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: DIFFUSION_TITLE,
    question: DIFFUSION_OPENING,
    openingNumber: (
      <Text component="div" size="sm" data-opening-number="">
        In one second water vapor gets about {length(reach(D_GAS, 1))} through still air, and a solute about {length(reach(D_LIQUID, 1))} through still water.  The liquid film on the packing of an absorber is {filmLength(film(FILMS.Mellapak.DL[1]!, FILMS.Mellapak.kL[1]!))} thick.  The rest of the chapter connects these three numbers. {runMark("two diffusivities at 25 °C and one coefficient", GAS_CASE)}{pageMark("√(D t) and D/k")}
      </Text>
    ),
    steps: DIFFUSION_STEPS, quiz: DIFFUSION_QUIZ, limits: DIFFUSION_LIMITS, predictions: [],
    blocks: [
      section("distance", 1, bench(<WalkCard />), bench(<ReachCard />)),
      section("gases", 2, bench(<GasCard />)),
      section("pressure", 3, bench(<PressureCard />)),
      section("liquids", 4, bench(<LiquidCard />)),
      section("held", 5, bench(<HeldCard />)),
      section("mixture", 6, bench(<MixtureCard />)),
      section("films", 7, bench(<FilmsCard />)),
      section("pictures", 8, bench(<PicturesCard />)),
      section("wall", 9, bench(<WallCard />)),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="diffusion-and-films" doc={doc} />;
}

export default DiffusionFilmsTool;
