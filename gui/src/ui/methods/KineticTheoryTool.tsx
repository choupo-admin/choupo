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
  KineticTheoryTool -- the chapter "Kinetic theory of gases" (tool id
  `kinetic-theory`; BACKLOG C1088), handbook form, with five moving drawings.

  FOUR SOURCES, KEPT APART.  Transport properties of real gases are native runs
  of the engine (kineticTheoryTable.json).  The values beside them are read from
  two papers.  Mean speeds, free paths and hand examples are page arithmetic.
  The moving drawings are recorded simulations of a model gas, checked against
  theory: they are not the engine, and their mark says so.
\*---------------------------------------------------------------------------*/

import { Box, Stack, Table, Text, Title } from "@mantine/core";

import {
  AT25, CHANNELS, COLL, D_SELF, EXPO, FRONT, GASES, MIX_HEAR, N2, NAME, NOBLE, P0, PEAK, PRESSURES, REC, REFERENCE_GASES, T0, chapmanEnskog, cpR, e, elementary, euckenK, f, g, kEucken, kModified,
  knudsen, length, mW, meanSpeed, mixed, modifiedK, monatomicK, mu, noble, omega, omegaTerms, pathN2, pct, prandtl, uPas, type GasId,
} from "./kineticTheoryFacts.js";
import { gasD } from "./diffusionFilmsFacts.js";
import { ConductivityFigure, GasSpeedFigure, KnudsenFigure, LayersFigure, MixtureFigure, OmegaFigure, TemperaturePressureFigure, TubeFigure } from "./KineticTheoryFigures.js";
import { CarryScheme, CollisionScheme, PathScheme, SpeedScheme, WallScheme } from "./KineticTheorySchemes.js";
import { KINETIC_LIMITS, KINETIC_OPENING, KINETIC_STEPS, KINETIC_TITLE } from "./kineticTheoryLesson.js";
import { KINETIC_QUIZ } from "./kineticTheoryQuiz.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const GAS_CASE = "props/transport/transport03_dilute_gases_25C";
const runMark = (note: string, id = GAS_CASE): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: id, commit: "stored results" }} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const refMark = (note: string): JSX.Element => <OriginMark of="reference" note={note} />;
const simMark = (note: string): JSX.Element => <OriginMark of="simulation" note={note} />;
const declared = (what: string): JSX.Element => <OriginMark of="assumption" assumed={what} />;
const KESTIN = "Kestin, Knierim, Mason, Najafi, Ro and Waldman (1984), the authors' correlation of measurements";
const BERG = "Berg and Moldover (2012), Table 1, at 25 °C and vanishing density";

function Card({ id, title, marks, children }: { id: string; title: string; marks: React.ReactNode; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Title order={5}>{title}</Title>
      <Box>{marks}</Box>
      <Stack gap={8} mt={6}>{children}</Stack>
    </Box>
  );
}

/** Boltzmann's constant with its index lowered, in a string of a table or a question. */
const low = (s: string): React.ReactNode => s.split("k_B").flatMap((p, i) => (i ? [<span key={i}>k<sub>B</sub></span>, p] : [p]));

function Grid({ id, head, rows }: { id: string; head: readonly string[]; rows: readonly (readonly string[])[] }): JSX.Element {
  return (
    <Box style={{ overflowX: "auto", maxWidth: "100%" }}>
      <Table withTableBorder withColumnBorders fz="xs" data-table={id}>
        <Table.Thead><Table.Tr>{head.map((h) => <Table.Th key={h}>{low(h)}</Table.Th>)}</Table.Tr></Table.Thead>
        <Table.Tbody>{rows.map((r) => <Table.Tr key={r[0]} data-row={r[0]}>{r.map((c, i) => <Table.Td key={head[i]}>{low(c)}</Table.Td>)}</Table.Tr>)}</Table.Tbody>
      </Table>
    </Box>
  );
}

/** A moving drawing with its mark. */
const Moving = ({ note, children }: { note: string; children: React.ReactNode }): JSX.Element => <Box>{simMark(note)}{children}</Box>;

// ---- sections 1 to 3 ------------------------------------------------------------------------------------------

function PressureCard(): JSX.Element {
  return (
    <Card id="pressure" title="Example 1. Nitrogen in a tank at 300 K and 1 bar" marks={pageMark(`n = P/(k_B T) = ${e(N2.n)} 1/m³; m = ${g(N2.M, 5)} × 10⁻³/N_A = ${e(N2.m)} kg; √(3 R T/M) = ${f(N2.rms, 0)} m/s`)}>
      <Text size="sm">A cubic meter holds P/(k<sub>B</sub> T) = {e(N2.n)} molecules of {e(N2.m)} kg each.  The root of the mean square speed is √(3 R T/M) = {f(N2.rms, 0)} m/s.  Then n m ⟨v²⟩/3 = {e(N2.n)} × {e(N2.m)} × {f(N2.rms, 0)}²/3 = {e((N2.n * N2.m * N2.rms ** 2) / 3)} Pa, which is the pressure again.</Text>
      <Grid id="plane-space" head={["what", "discs in a plane", "molecules in space"]} rows={[["pressure", "½ n m ⟨v²⟩, a force on each meter of wall", "⅓ n m ⟨v²⟩, a force on each square meter"], ["mean kinetic energy of the flight", "k_B T", "(3/2) k_B T"], ["pressure from the temperature", "n k_B T", "n k_B T"]]} />
    </Card>
  );
}

function SpeedCard(): JSX.Element {
  return (
    <Card id="speeds" title="Example 2. Six gases, one temperature" marks={pageMark("mean speed √(8 R T/(π M)) of each gas; impacts n v/4")}>
      <GasSpeedFigure />
      <Text size="sm">For nitrogen √(8 × 8.314 × 300/(π × 0.028013)) = {f(N2.v, 0)} m/s.  Helium is seven times lighter and √{f(N2.M / REC.He.M, 2)} = {f(Math.sqrt(N2.M / REC.He.M), 2)} times faster.  At 1 bar each square meter of wall takes n v/4 = {e(N2.wall)} impacts of nitrogen in a second.</Text>
    </Card>
  );
}

function FreePathCard(): JSX.Element {
  return (
    <Card id="free-path" title="Example 3. The free path of nitrogen" marks={<>{refMark("collision diameter of nitrogen from the record of Svehla (1962), fitted to measured viscosities")}{pageMark("free path, collisions per second and spacing from the diameter, the temperature and the pressure")}</>}>
      <TubeFigure />
      <Text size="sm">With d = {g(REC.N2.sigma_A, 4)} × 10⁻¹⁰ m and {e(N2.n)} molecules in a cubic meter, λ = 1/(√2 × π × ({g(REC.N2.sigma_A, 4)} × 10⁻¹⁰)² × {e(N2.n)}) = {e(N2.lambda)} m, or {length(N2.lambda)}.  A molecule at {f(N2.v, 0)} m/s then has {f(N2.v, 0)}/{e(N2.lambda)} = {e(N2.z)} collisions in a second.</Text>
      <Text size="sm">Three lengths to keep apart: the molecule is {f(N2.d * 1e9, 2)} nm wide, its neighbor is {f(N2.spacing * 1e9, 1)} nm away, and the next collision is {f(N2.lambda * 1e9, 0)} nm away.</Text>
    </Card>
  );
}

// ---- sections 4 to 6 --------------------------------------------------------------------------------------------

function ThreeFluxesCard(): JSX.Element {
  const row = (name: string, unit: string, simple: number, front: number, ref: string): string[] => [name, unit, e(simple), `× ${f(front, 2)}`, e(simple * front), ref];
  return (
    <Card id="three-fluxes" title="Example 4. Three coefficients of nitrogen from one product" marks={<>{runMark("viscosity and conductivity of nitrogen at 300 K")}{pageMark(`ρ = n m = ${f(N2.rho, 3)} kg/m³; v λ/3 = ${e(N2.D)} m²/s`)}</>}>
      <LayersFigure />
      <Text size="sm">The product of all three is v λ/3 = {f(N2.v, 0)} × {e(N2.lambda)}/3 = {e(N2.D)} m²/s.  That is the self-diffusivity.  Times the density, {f(N2.rho, 3)} kg/m³, it gives a viscosity of {e(N2.mu)} Pa s.  The engine gives {e(mu("N2"))}: the simple picture finds {f((100 * N2.mu) / mu("N2"), 0)} % of it.</Text>
      <Grid id="fronts" head={["coefficient", "unit", "simple picture", "number in front, hard spheres", "product", "from the engine's viscosity"]} rows={[
        row("viscosity", "Pa s", N2.mu, FRONT.mu, `${e(mu("N2"))}`), row("conductivity", "W/(m K)", N2.k, FRONT.k, `${e(kEucken("N2"))} to ${e(kModified("N2"))}`), row("self-diffusivity", "m²/s", N2.D, FRONT.D, `${e(D_SELF)}`)]} />
      <Text size="sm">The number in front of the conductivity is that of a molecule that only flies.  Nitrogen also turns, and that part of its energy travels more slowly, so the product is too high here.  The last entry of the self-diffusivity is 1.32 μ/ρ, the value inside the modified Eucken recipe of section 8.</Text>
    </Card>
  );
}

function SurprisesCard(): JSX.Element {
  const r = mu("N2", 600) / mu("N2", 300);
  return (
    <Card id="surprises" title="Example 5. Hotter and denser" marks={<>{runMark("viscosity of six gases at seven temperatures and of nitrogen at three pressures")}{refMark(`argon and helium against temperature: ${KESTIN}; coefficient of density: ${BERG}`)}{pageMark("ratios; the hollow point at 100 bar is the engine's value times 1.07")}</>}>
      <TemperaturePressureFigure />
      <Text size="sm">Nitrogen goes from {uPas(mu("N2", 300))} to {uPas(mu("N2", 600))} µPa s between 300 and 600 K, a factor of {f(r, 2)}.  Written as a power of the temperature, that is an exponent of ln {f(r, 3)}/ln 2 = {f(Math.log(r) / Math.LN2, 2)}, and not the 0.5 of hard spheres.</Text>
    </Card>
  );
}

function KnudsenCard(): JSX.Element {
  return (
    <Card id="knudsen-card" title="Example 6. A pore, a vacuum line and a column head" marks={<>{declared(CHANNELS.map((c) => `${c.name} at ${c.at}`).join("; "))}{pageMark("free path at each pressure over the width of the channel")}</>}>
      <KnudsenFigure />
      <Grid id="free-paths" head={["pressure of nitrogen at 300 K", "mean free path"]} rows={PRESSURES.map((p) => [p.name, length(pathN2(p.P))])} />
      <Text size="sm">The pore: {length(pathN2(1e5))}/10 nm = {f(knudsen(1e5, 1e-8), 1)}.  The vacuum line: {length(pathN2(0.1))}/50 mm = {f(knudsen(0.1, 0.05), 1)}.  The column head: {length(pathN2(1e4))}/25 mm = {e(knudsen(1e4, 0.025), 1)}.  The third is a gas like any other.</Text>
    </Card>
  );
}

// ---- sections 7 to 9 ----------------------------------------------------------------------------------------------

function ChapmanEnskogCard(): JSX.Element {
  const q = COLL.gases.N2, [a, b, c] = omegaTerms(q.Tstar), hand = chapmanEnskog(REC.N2.M, T0, REC.N2.sigma_A, omega(q.Tstar));
  const lit = { He: AT25.gases.He.exponent, H2: AT25.gases.H2.exponent, N2: AT25.gases.N2.exponent, Ar: AT25.gases.Ar.exponent, CH4: AT25.gases.CH4.exponent } as const;
  return (
    <Card id="chapman-enskog" title="Example 7. Nitrogen by hand, and six gases" marks={<>{runMark("viscosity of six gases at 300 K and its exponent between 273 and 323 K")}{refMark(`exponents: ${BERG}; size and depth of each molecule: Svehla (1962)`)}{pageMark(`Ω = ${f(a, 4)} + ${f(b, 4)} + ${f(c, 4)}, the three terms of the fit`)}</>}>
      <OmegaFigure />
      <Text size="sm">At T* = {f(q.Tstar, 3)} the three terms of the fit add to Ω = {f(a, 4)} + {f(b, 4)} + {f(c, 4)} = {f(a + b + c, 4)}.  Then μ = 2.6693 × 10⁻⁶ × √({REC.N2.M} × 300)/({REC.N2.sigma_A}² × {f(a + b + c, 4)}) = {e(hand, 3)} Pa s, and the engine gives {e(mu("N2"), 3)}.</Text>
      <Grid id="six-gases" head={["gas", "size σ, 10⁻¹⁰ m", "depth ε/k_B, K", "T* at 300 K", "Ω", "viscosity, µPa s", "exponent, engine", "exponent, reference value"]}
        rows={GASES.map((id) => [NAME[id]!, g(REC[id].sigma_A, 4), g(REC[id].epsOverK, 4), f(COLL.gases[id].Tstar, 2), f(COLL.gases[id].Omega, 3), uPas(mu(id)), f(EXPO[id].ChapmanEnskog, 2), id in lit ? f(lit[id as keyof typeof lit], 2) : "not read"])} />
      <Text size="sm">The exponent says how steeply the viscosity rises with temperature.  The engine's is the lower one for helium, nitrogen, argon and methane, and equal for hydrogen.  Small as the gap looks, it grows over hundreds of kelvin, as section 9 shows.</Text>
    </Card>
  );
}

function HeatCard(): JSX.Element {
  const he = monatomicK(mu("He"), REC.He.M), a = euckenK(mu("N2"), REC.N2.M, cpR("N2")), b = modifiedK(mu("N2"), REC.N2.M, cpR("N2")), wide_ = Math.max(...GASES.map((q: GasId) => Math.abs(kModified(q) / kEucken(q) - 1)));
  return (
    <Card id="heat" title="Example 8. Helium and nitrogen conduct" marks={<>{runMark("conductivity of six gases at 300 K by both recipes")}{refMark(`helium and argon: ${KESTIN}`)}{pageMark("conductivity from the engine's viscosity by hand")}</>}>
      <ConductivityFigure />
      <Text size="sm">Helium: (15/4) × 8.314/0.0040026 × {e(mu("He"))} = {f(he, 4)} W/(m K).  The engine gives {f(kEucken("He"), 4)}, and the reference value is {f(NOBLE.He[0]!.kappa.reference, 4)}.</Text>
      <Text size="sm">Nitrogen has C<sub>p</sub>/R = {f(cpR("N2"), 3)}.  Eucken: {e(mu("N2"))} × 8.314/0.028013 × ({f(cpR("N2"), 3)} + 1.25) = {mW(a)} mW/(m K).  Modified: the bracket is 3.75 + 1.32 × ({f(cpR("N2"), 3)} − 2.5) = {f(3.75 + 1.32 * (cpR("N2") - 2.5), 3)}, and the result is {mW(b)}.  The two differ by {f(100 * (b / a - 1), 1)} % for nitrogen and by up to {f(100 * wide_, 0)} % among the six gases.  The Prandtl numbers are {f(prandtl("N2", a), 3)} and {f(prandtl("N2", b), 3)}.</Text>
    </Card>
  );
}

function ReferenceCard(): JSX.Element {
  const rows = REFERENCE_GASES.map((id) => { const q = AT25.gases[id]; return [NAME[id]!, uPas(q.reference, 3), q.kind, uPas(q.ChapmanEnskog), pct(q.deviation_ChapmanEnskog, 2)]; });
  const hot = NOBLE.Ar.map((r, i) => [`${f(r.T, 0)} K`, uPas(r.mu.reference), pct(r.mu.deviation), pct(r.kappa.deviation.Eucken), uPas(NOBLE.He[i]!.mu.reference), pct(NOBLE.He[i]!.mu.deviation), pct(NOBLE.He[i]!.kappa.deviation.Eucken)]);
  const mix = [0.25, 0.5, 0.75].map((x) => { const r = mixed(T0, x); return [f(x, 2), uPas(r.mu.reference), uPas(r.mu.engine), pct(r.mu.deviation), mW(r.kappa.reference), mW(r.kappa.engine), pct(r.kappa.deviation)]; });
  return (
    <Card id="reference" title="Example 9. The engine beside the best values known" marks={<>{runMark("viscosity of eight gases at 25 °C; helium, argon and their mixtures at the temperatures of the reference")}{refMark(`${BERG}; ${KESTIN}`)}{pageMark("deviation in per cent of the reference value")}</>}>
      <Grid id="at-25" head={["gas at 25 °C", "reference value, µPa s", "where it comes from", "engine, µPa s", "deviation"]} rows={rows} />
      <Text size="sm">Why is helium off by {f(AT25.gases.He.deviation_ChapmanEnskog, 1)} %, more than most?  Its constants came from old measurements, and its reference value is the most exact of all.</Text>
      <Grid id="hot" head={["temperature", "argon, reference, µPa s", "viscosity of argon, engine", "conductivity of argon, engine", "helium, reference, µPa s", "viscosity of helium, engine", "conductivity of helium, engine"]} rows={hot} />
      <MixtureFigure />
      <Grid id="mixtures" head={["helium in argon, 300 K", "viscosity, reference, µPa s", "engine", "deviation", "conductivity, reference, mW/(m K)", "engine ", "deviation "]} rows={mix} />
      <Text size="sm">In the viscosity both show a maximum: the engine's is {uPas(MIX_HEAR.mu[PEAK]!)} µPa s, above the {uPas(noble("Ar", T0).mu.engine)} of pure argon and the {uPas(noble("He", T0).mu.engine)} of pure helium.  In the conductivity the engine is high at every composition read, by {f(mixed(T0, 0.25).kappa.deviation, 1)} to {f(mixed(T0, 0.5).kappa.deviation, 1)} %.</Text>
    </Card>
  );
}

// ---- the problems ---------------------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const o = elementary("O2"), Tar = 573.15, ar = noble("Ar", Tar), Ts = Tar / REC.Ar.epsOverK, om = omega(Ts), hand = chapmanEnskog(REC.Ar.M, Tar, REC.Ar.sigma_A, om);
  const kHe = monatomicK(mu("He"), REC.He.M), kAr = monatomicK(mu("Ar"), REC.Ar.M), D = gasD("H2-N2");
  const list: { id: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: `Oxygen (molar mass ${REC.O2.M} g/mol, collision diameter ${g(REC.O2.sigma_A, 4)} × 10⁻¹⁰ m) is at 300 K and 1 bar.  Find the mean speed, the mean free path and the number of collisions in a second.  Is the gas a continuum in a pore of 50 nm?`,
      a: <>Mean speed: √(8 × 8.314 × 300/(π × {f(REC.O2.M / 1000, 6)})) = {f(o.v, 1)} m/s.  There are {e(o.n)} molecules in a cubic meter, so λ = 1/(√2 × π × ({g(REC.O2.sigma_A, 4)} × 10⁻¹⁰)² × {e(o.n)}) = {f(o.lambda * 1e9, 1)} nm.  Collisions: {f(o.v, 1)}/{e(o.lambda)} = {e(o.z, 1)} in a second.  The Knudsen number is {f(o.lambda * 1e9, 1)}/50 = {f(o.lambda / 5e-8, 2)}.  That is the transition band: the walls count as much as the neighbors, and an ordinary diffusivity does not hold in this pore.</> },
    { id: "p2", q: `Find the viscosity of argon at ${f(Tar, 0)} K (300 °C) by Chapman and Enskog's formula, with σ = ${g(REC.Ar.sigma_A, 4)} × 10⁻¹⁰ m, ε/k_B = ${g(REC.Ar.epsOverK, 4)} K and Ω = ${f(om, 4)}.  Compare it with the reference value, ${uPas(ar.mu.reference)} µPa s.`,
      a: <>T* = {f(Tar, 2)}/{g(REC.Ar.epsOverK, 4)} = {f(Ts, 2)}, which is where that Ω belongs.  Then μ = 2.6693 × 10⁻⁶ × √({REC.Ar.M} × {f(Tar, 2)})/({g(REC.Ar.sigma_A, 4)}² × {f(om, 4)}) = {uPas(hand)} µPa s, and the engine gives {uPas(ar.mu.engine)}.  That is {f((100 * (ar.mu.reference - hand)) / ar.mu.reference, 1)} % below the reference value.  At 300 K the same constants are right within 0.1 %.  They were fitted near there, and a hot gas is a harder test.</> },
    { id: "p3", q: `The viscosities of helium and argon at 300 K are ${uPas(mu("He"))} and ${uPas(mu("Ar"))} µPa s.  Argon is the more viscous.  Which one conducts heat better, and by how much?`,
      a: <>For single atoms k = (15/4) (R/M) μ.  Helium: 3.75 × 8.314/{f(REC.He.M / 1000, 7)} × {e(mu("He"))} = {f(kHe, 4)} W/(m K).  Argon: 3.75 × 8.314/{f(REC.Ar.M / 1000, 6)} × {e(mu("Ar"))} = {f(kAr, 4)}.  Helium conducts {f(kHe / kAr, 1)} times better.  There are as many atoms in both gases and each carries the same heat.  The helium atom is lighter, so it flies faster, and smaller, so it flies farther.</> },
    { id: "p4", q: `Hydrogen diffuses in nitrogen with D = ${e(D, 3)} m²/s at 25 °C and 1 atm.  The pressure is halved at the same temperature.  What happens to D, to the viscosity of nitrogen and to the free path?`,
      a: <>The free path doubles, because half as many molecules are in the way.  D is speed times path, so it doubles too: {e(2 * D, 3)} m²/s.  The viscosity stays as it was, since half the carriers bring twice the difference.  Pressure has to fall until the path is no longer short beside the pipe before the viscosity changes.</> },
  ];
  return (
    <Card id="problems" title="Four problems, each with its solution" marks={<>{runMark("viscosities of helium and argon; diffusivity of hydrogen in nitrogen at 1 atm")}{refMark(`argon at ${f(Tar, 0)} K: ${KESTIN}`)}{pageMark("each solution shows its working")}</>}>
      {list.map((q, i) => (
        <Box key={q.id} data-problem={q.id}>
          <Text size="sm"><b>{i + 1}.</b> {low(q.q)}</Text>
          <details><summary style={{ cursor: "pointer" }}><Text span size="sm">Worked solution</Text></summary><Text size="sm" mt={4}>{q.a}</Text></details>
        </Box>
      ))}
    </Card>
  );
}

// ---- the chapter ---------------------------------------------------------------------------------------------------------

const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
const section = (id: string, n: number, ...after: Piece[]): LessonBlock => ({ id, title: KINETIC_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function KineticTheoryTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: KINETIC_TITLE,
    question: KINETIC_OPENING,
    openingNumber: (
      <Text component="div" size="sm" data-opening-number="">
        A molecule of nitrogen in this room flies at about {f(meanSpeed(T0, REC.N2.M), 0)} m/s, and hits another one every {length(pathN2(P0))}. {pageMark("mean speed √(8 R T/(π M)) and mean free path k_B T/(√2 π d² P) at 300 K and 1 bar")}
      </Text>
    ),
    steps: KINETIC_STEPS, quiz: KINETIC_QUIZ, limits: KINETIC_LIMITS, predictions: [],
    blocks: [
      section("impacts", 1, bench(<Moving note="hard discs in a box, one wall with a gauge"><WallScheme /></Moving>), bench(<PressureCard />)),
      section("speeds", 2, bench(<Moving note="hard spheres in a box; their speeds are counted"><SpeedScheme /></Moving>), bench(<SpeedCard />)),
      section("free-path", 3, bench(<Moving note="hard discs in a box, one of them marked"><PathScheme /></Moving>), bench(<FreePathCard />)),
      section("fluxes", 4, bench(<Moving note="hard discs between two walls"><CarryScheme /></Moving>), bench(<ThreeFluxesCard />)),
      section("surprises", 5, bench(<SurprisesCard />)),
      section("knudsen", 6, bench(<KnudsenCard />)),
      section("chapman-enskog", 7, bench(<Moving note="paths of one molecule past another, computed one by one"><CollisionScheme /></Moving>), bench(<ChapmanEnskogCard />)),
      section("heat", 8, bench(<HeatCard />)),
      section("reference", 9, bench(<ReferenceCard />)),
      section("limits-of-validity", 10),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="kinetic-theory" doc={doc} />;
}

export default KineticTheoryTool;
