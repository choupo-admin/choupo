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
  OperatingWindowTool -- the chapter "Operating windows: why each route runs
  where it runs" (tool id `operating-window`; BACKLOG C417 with C218), handbook
  form.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Every equilibrium, rate, bed,
  duty and concentration is a native run stored in operatingWindowTable.json.
  Conversions, crossings between two rows and sums of heats are page arithmetic
  in operatingWindowFacts.ts.  The published windows were read in the documents
  they name.  The two controls choose a stored row, never a value between rows.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, SegmentedControl, SimpleGrid, Stack, Table, Text, Title } from "@mantine/core";

import {
  BEDS, DIALKYL, EO, EO_ALL_600, GAUZE, GAUZE_ZERO, HILLS, KELVIN, LOCI, NH3_COLD, NOX, PATHWAYS, PUBLISHED, REACTIONS, RISE_PER_X, SO2_SOURCE, STAIRS, airNO, c, crossing, dialkyl, eoHeat, f, g, halfTime, heatOf, kFromFractions, kept, lastPpm,
  lnK, locus, methanol, nh3, no2At, pct, rateAt, rateOf, rateToKeep, sci, so2At, stairAt, time, type ReactionId,
} from "./operatingWindowFacts.js";
import { CARDS, equationOf, familyOf } from "./operatingWindowCards.js";
import { BedsFigure, HillFigure, LnKFigure, PressureFigure, RaceFigure, RivalFigure, SketchFigure } from "./OperatingWindowFigures.js";
import { WINDOW_LIMITS, WINDOW_OPENING, WINDOW_QUIZ, WINDOW_STEPS, WINDOW_TITLE } from "./operatingWindowLesson.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const GIBBS = "props/gibbs/reactionEnthalpy01_haber_kirchhoff", MAP = "props/gibbs/landscape01_ammonia_synthesis", REAL = "steady/gibbs/gibbs10_ammonia_fugacity", RATE = "props/kinetics/ammoniaRate01_dyson_simon", BURNER = "steady/reactors/equil03_ammonia_oxidation_declared_pathways", FLAME = "batch/combustion/nox01_zeldovich_postflame";
const runMark = (note: string, where: string): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: where, commit: "stored results" }} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const refMark = (note: string): JSX.Element => <OriginMark of="reference" note={note} />;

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
        <Table.Tbody>{rows.map((r) => <Table.Tr key={r[0]} data-row={r[0]} style={r[0] === mark ? { fontWeight: 700, background: "var(--mantine-color-default-hover)" } : undefined}>{r.map((x, i) => <Table.Td key={head[i]}>{x}</Table.Td>)}</Table.Tr>)}</Table.Tbody>
      </Table>
    </Box>
  );
}

function Choice({ label, value, options, onChange }: { label: string; value: string; options: readonly { value: string; label: string }[]; onChange: (v: string) => void }): JSX.Element {
  return (
    <Box data-control={label}>
      <Text size="xs" mb={4}>{label}</Text>
      <SegmentedControl size="xs" aria-label={label} value={value} data={[...options]} onChange={onChange} />
    </Box>
  );
}

// ---- section 1 ----------------------------------------------------------------------------------------

function HandCard(): JSX.Element {
  const K = [{ T: 500, k: 4 }, { T: 600, k: 1 }] as const, X = (k: number): number => k / (1 + k), times = 2 ** ((600 - 500) / 20);
  return (
    <Card id="by-hand" title="Example 1. Far and slow, or fast and not far" marks={pageMark("two made-up constants, 4 and 1, and a made-up rate that doubles every 20 K")}>
      <Text size="sm">Let the equilibrium constant be {K[0].k} at {K[0].T} K and {K[1].k} at {K[1].T} K.  At {K[0].T} K the conversion can reach {K[0].k}/(1 + {K[0].k}) = {f(X(K[0].k), 2)}.  At {K[1].T} K it can reach only {K[1].k}/(1 + {K[1].k}) = {f(X(K[1].k), 2)}.</Text>
      <Text size="sm">Now let the rate double every 20 K.  From {K[0].T} to {K[1].T} K there are five such steps, and 2⁵ = {times}.  The hot reactor works {times} times faster and stops at half.  The cold one can go to {f(100 * X(K[0].k), 0)} % and needs {times} times as long to do the same work.  Neither number alone says where to run.</Text>
      <SketchFigure />
      <Text size="sm">Look at the middle.  The window is what remains after four different reasons have each taken a piece away.  The figure carries no number, and the shape is different for every route.</Text>
    </Card>
  );
}

// ---- section 2 ----------------------------------------------------------------------------------------------

const EQUATION: Readonly<Record<ReactionId, string>> = {
  ammonia: "N₂ + 3 H₂ = 2 NH₃", so3: "SO₂ + ½ O₂ = SO₃", ammoniaToNO: "4 NH₃ + 5 O₂ = 4 NO + 6 H₂O", ammoniaToN2: "4 NH₃ + 3 O₂ = 2 N₂ + 6 H₂O", no2: "2 NO + O₂ = 2 NO₂", airNO: "N₂ + O₂ = 2 NO", methanol: "CO + 2 H₂ = CH₃OH",
  ethyleneOxide: "C₂H₄ + ½ O₂ = C₂H₄O", ethyleneBurnt: "C₂H₄ + 3 O₂ = 2 CO₂ + 2 H₂O", cumene: "C₆H₆ + C₃H₆ = C₉H₁₂", dipropylated: "C₉H₁₂ + C₃H₆ = C₁₂H₁₈",
};
export const EQUATIONS = EQUATION;

function FarCard(): JSX.Element {
  const z = crossing("ammonia")!, a = lnK("ammonia", z.cold), b = lnK("ammonia", z.hot);
  return (
    <Card id="far" title="Example 2. Where the constant is one" marks={<>{runMark("ln K and reaction enthalpy of eleven reactions, ideal gas (reactionGibbs)", GIBBS)}{pageMark("straight line in 1/T between the two rows where the sign changes")}</>}>
      <LnKFigure />
      <Text size="sm">For ammonia ln K is {g(a)} at {z.cold} K and {g(b)} at {z.hot} K.  Between them the line is almost straight in 1/T.  It crosses zero at 1/T = 1/{z.cold} + {g(a)}/({g(a)} + {g(-b)}) × (1/{z.hot} − 1/{z.cold}), which gives {f(z.T, 0)} K, or {f(c(z.T), 0)} °C.  The last column holds the same calculation for the others; none means no crossing from 298 to 1100 K.</Text>
      <Grid id="reactions" head={["reaction", "heat released at 25 °C, kJ", "ln K at 500 K", "ln K at 800 K", "ln K = 0 at, K"]}
        rows={REACTIONS.map((r) => { const q = crossing(r.id); return [EQUATION[r.id], f(heatOf(r.id)), f(lnK(r.id, 500)), f(lnK(r.id, 800)), q ? f(q.T, 0) : "none"]; })} />
      <Text size="sm">Compare the two rows of ammonia with oxygen.  Both products are allowed almost completely at every temperature, and nitrogen is allowed even more than NO.  Compare the two rows of ethylene in the same way.  The section on what else the feed can become starts from these pairs.</Text>
    </Card>
  );
}

// ---- section 3 ------------------------------------------------------------------------------------------------------

function PressureCard(): JSX.Element {
  const r = nh3(450, 200), k = kFromFractions(r.real, 200), ki = kFromFractions(r.ideal, 200);
  return (
    <Card id="pressure" title="Example 3. What pressure buys" marks={<>{runMark("equilibrium of ammonia and of methanol, real and ideal gas (gibbsReactor)", REAL)}{runMark("equilibrium maps of sulfur dioxide, ideal gas (gibbsMap)", MAP)}{pageMark("K from mole fractions and pressure; conversion of SO₂ from its mole fractions")}</>}>
      <PressureFigure />
      <Text size="sm">Follow the line of 450 °C in the first plot.  At 100 bar the gas can hold {pct(nh3(450, 100).real)} of ammonia, at 200 bar {pct(r.real)} and at 300 bar {pct(nh3(450, 300).real)}.  At 10 bar, below the frame, it is {pct(nh3(450, 10).real, 1)}.  Each step up in pressure buys less than the one before.</Text>
      <Text size="sm">How real is the gas?  At 450 °C and 200 bar the mole fraction is {f(r.real, 4)}, against {f(r.ideal, 4)} for an ideal gas.  Put each into the expression of K with mole fractions and pressure.  The first gives {sci(k, 3)} and the second {sci(ki, 3)}.  The ratio is {f(k / ki, 2)}.  An ideal calculation would call this gas beyond equilibrium.</Text>
      <Text size="sm">In the second plot, methanol at 250 °C goes from {pct(methanol(250, 50).real!)} at 50 bar to {pct(methanol(250, 100).real!)} at 100 bar.</Text>
      <Text size="sm">Sulfur dioxide is the opposite case.  A gas with 10 % of SO₂ and 11 % of O₂ can reach {pct(so2At(700, 1), 1)} at 700 K and 1 bar.  Ten times the pressure brings it to {pct(so2At(700, 10), 1)}.  Nobody builds a thick reactor for one point.</Text>
    </Card>
  );
}

// ---- section 4 --------------------------------------------------------------------------------------------------------

function HillCard(): JSX.Element {
  const [atm, setAtm] = useState("200"), P = Number(atm), a = locus(200, 0.15), b = locus(200, 0.3), here = LOCI.find((l) => l.atm === P)!.locus, first = here[0]!, end = here[here.length - 1]!, cold = rateAt(HILLS.low, 600);
  return (
    <Card id="hill" title="Example 4. Where 450 °C comes from" marks={<>{runMark("net rate and its maximum, law of Dyson and Simon, feed of three hydrogen to one nitrogen (rateLawBench)", RATE)}{pageMark("zero of the rate between two rows 10 K apart; ratios")}</>}>
      <Choice label="pressure of the second plot" value={atm} onChange={setAtm} options={LOCI.map((l) => ({ value: String(l.atm), label: `${l.atm} atm` }))} />
      <HillFigure atm={P} />
      <Text size="sm">Start with the first plot.  When 15 % of the nitrogen has reacted, the greatest rate is {f(a.r, 0)} kmol/(m³ h) at {a.T} K.  When 30 % has reacted, it is {f(b.r, 1)} at {b.T} K.  The top has moved down by {a.T - b.T} K and the rate has fallen {f(a.r / b.r, 0)} times.  At 600 K the first curve gives only {f(cold)}, which is {f(a.r / cold, 0)} times below its top.</Text>
      <Text size="sm">{b.T} K is {f(c(b.T), 0)} °C, close to the 450 °C so often quoted for ammonia.  It is the best temperature of a gas with a conversion of 0.30 at 200 atm.  At another conversion the best temperature is another.</Text>
      <Text size="sm">Now the second plot, at {P} atm.  The best temperature falls from {first.T} K at a conversion of {f(first.X, 2)} to {end.T} K at {f(end.X, 2)}.  A higher pressure moves equilibrium away, so the whole line lies higher.  The line shows where the rate is greatest and not whether the catalyst survives there.</Text>
    </Card>
  );
}

// ---- section 5 -------------------------------------------------------------------------------------------------------------

function RivalCard(): JSX.Element {
  const e = EO(600);
  return (
    <Card id="rival" title="Example 5. Three products that equilibrium rejects"
      marks={<>{runMark("ethylene and oxygen, 2 to 1, with and without combustion (gibbsMap)", MAP)}{runMark(`ammonia and air at ${f(GAUZE.T, 0)} K and ${GAUZE.bar} bar, two lists of reactions (equilibriumReactor)`, BURNER)}{runMark("methanol from synthesis gas, two lists of reactions (equilibriumReactor)", "steady/reactors/equil02_methanol_declared_pathways")}{pageMark("shares of the reactant fed")}</>}>
      <RivalFigure />
      <Text size="sm">Look at the first pair.  With the wanted reaction alone, {pct(e.alone, 1)} of the ethylene becomes ethylene oxide at 600 K.  When combustion may also run, it takes all the oxygen for CO₂ and water.  Most of the ethylene is left over, and the mole fraction of ethylene oxide is {sci(EO_ALL_600.ethyleneOxide)}.  The number is so small that it means none.</Text>
      <Text size="sm">Ammonia over the gauze gives the same picture: {pct(GAUZE.noAll / GAUZE.nh3All, 2)} of the nitrogen would end as NO.  Methanol falls from {pct(PATHWAYS.declared)} of the CO to nothing.  Yet all three are made in large plants every day.  The catalyst decides which bar is real.</Text>
    </Card>
  );
}

function FeedCard(): JSX.Element {
  const one = dialkyl(1), four = dialkyl(4);
  return (
    <Card id="feed" title="Example 6. Extra benzene as a tool" marks={<>{runMark("benzene and propylene with cumene and p-diisopropylbenzene, 500 K, 1 bar, ideal gas (gibbsMap)", MAP)}{pageMark("propylene in each product; two for each diisopropylbenzene")}{refMark(`ratio of the process: ${PUBLISHED.cumene.source}`)}</>}>
      <Grid id="feed" mark={String(PUBLISHED.cumene.ratio)} head={["benzene fed per propylene", "propylene in cumene, %", "propylene in diisopropylbenzene, %", "benzene left per propylene, mol"]}
        rows={DIALKYL.map((d) => [String(d.b), f(100 * d.cumene, 0), f(100 * d.twice, 0), f(d.benzeneLeft)])} />
      <Text size="sm">With equal moles, only {pct(one.cumene)} of the propylene stays in cumene.  With four moles of benzene it is {pct(four.cumene)}, and the document on this process asks for at least four.  With eight it is {pct(dialkyl(8).cumene)}.  The last column is the price: with four, {f(four.benzeneLeft)} moles of benzene leave unreacted for each mole of propylene.  They must be distilled and sent back.</Text>
    </Card>
  );
}

// ---- section 6 ----------------------------------------------------------------------------------------------------------------

function BedsCard(): JSX.Element {
  const s = BEDS.series, n = PUBLISHED.nitric;
  return (
    <Card id="beds" title="Example 7. Four beds and one absorber" marks={<>{runMark("adiabatic equilibrium of SO₂ in air, bed after bed (gibbsReactor on ideal gas)", REAL)}{pageMark("conversion counted on the SO₂ of the first feed; rise divided by conversion")}{refMark(`${PUBLISHED.sulfuric.source}`)}</>}>
      <BedsFigure />
      <Grid id="beds" head={["bed", "inlet, °C", "outlet, °C", "conversion after it"]} rows={s.map((b, i) => [i === 4 ? "4, after removing SO₃" : String(b.bed), f(b.tIn, 0), f(b.tOut), f(b.X, 4)])} />
      <Text size="sm">Bed 1 warms by {f(s[0]!.tOut - s[0]!.tIn)} K and converts {f(s[0]!.X, 3)}, so full conversion would mean {f(RISE_PER_X, 0)} K.  Every orange line has nearly this slope.  Bed 1 does most of the work.  Bed 4 adds {f(100 * (s[3]!.X - s[2]!.X))} points.</Text>
      <Text size="sm">Now take out the SO₃ made in beds 1 to 3, and feed the rest to the same last bed at the same {f(s[4]!.tIn, 0)} °C.  The conversion ends at {f(s[4]!.X, 4)} instead of {f(s[3]!.X, 4)}.  The SO₂ that escapes falls {f((1 - s[3]!.X) / (1 - s[4]!.X), 0)} times.  Plants with two absorbers report {PUBLISHED.sulfuric.dual} % and more.</Text>
      <Text size="sm">One check against a printed number.  For a gas with {PUBLISHED.sulfuric.so2} % of SO₂ at {PUBLISHED.sulfuric.t} °C the same document gives {PUBLISHED.sulfuric.X} %.  Equilibrium with 12 % of oxygen, an amount chosen here, gives {pct(SO2_SOURCE, 1)}.</Text>
      <Title order={6}>The gauze that heats itself</Title>
      <Grid id="gauze" head={["gauze, K", "gauze, °C", "heat to add, kW"]} rows={GAUZE.duty.map((d) => [f(d.T, 0), f(c(d.T), 0), f(d.Q, 2)])} />
      <Text size="sm">Air with {pct(GAUZE.yNH3)} of ammonia enters at {GAUZE.tFeed} °C.  A gauze kept colder than the balance point has heat to spare (negative numbers), and a hotter one would need heat.  The sign changes at {f(GAUZE_ZERO - KELVIN, 0)} °C, so an insulated gauze settles there.  Plants report {n.t[0]} to {n.t[1]} °C, and up to {n.tMax} °C.
        The amount of ammonia in the air sets the temperature of the gauze.</Text>
    </Card>
  );
}

function HeatCard(): JSX.Element {
  const w = 0.25, all = eoHeat(w), rival = w * heatOf("ethyleneBurnt");
  return (
    <Card id="heat" title="Example 8. The rival makes the heat" marks={<>{runMark("reaction enthalpies at 25 °C (reactionGibbs)", GIBBS)}{pageMark("weighted sum over the two reactions")}{refMark(`share of the ethylene that burns: ${PUBLISHED.ethyleneOxide.source}`)}</>}>
      <Text size="sm">In an ethylene oxide plant about {PUBLISHED.ethyleneOxide.lost[0]} to {PUBLISHED.ethyleneOxide.lost[1]} % of the ethylene burns.  Take 25 %.  One mole of ethylene that reacts then releases {f(1 - w, 2)} × {f(heatOf("ethyleneOxide"))} + {f(w, 2)} × {f(heatOf("ethyleneBurnt"))} = {f(all, 0)} kJ.  That is {f(all / heatOf("ethyleneOxide"))} times the heat of the wanted reaction alone.</Text>
      <Text size="sm">The quarter that burns gives {f(100 * rival / all, 0)} % of the heat.  If the catalyst gets a little hotter, more ethylene burns, and the catalyst gets hotter still.  Narrow tubes in a coolant, and little ethylene reacted per pass, break that circle.</Text>
    </Card>
  );
}

// ---- section 7 -------------------------------------------------------------------------------------------------------------------

const exponent = (dwell: number): string => String(Math.round(Math.log10(100 / dwell)));
const RATE_NAME: Readonly<Record<string, string>> = { 2: "100", 3: "1000", 4: "10⁴", 5: "10⁵", 6: "10⁶" };

function RaceCard(): JSX.Element {
  const [e, setE] = useState("4"), s = STAIRS.find((q) => exponent(q.dwell) === e)!, fast = STAIRS[0]!, at1800 = (q: typeof s): number => q.steps.find((x) => x.T === 1800)!.kept, low = [...NOX.formation].sort((a, b) => b.T - a.T);
  return (
    <Card id="race" title="Example 9. How fast must a gas be cooled?" marks={<>{runMark("NO in burnt gas of hydrogen and air at 1 atm, held at constant temperature or cooled in twelve steps (batchReactor)", FLAME)}{pageMark("share of the NO per atom of nitrogen; cooling rate = 100 K divided by the time of a step")}</>}>
      <Choice label="cooling rate, K/s" value={e} onChange={setE} options={[...STAIRS].reverse().map((q) => ({ value: exponent(q.dwell), label: RATE_NAME[exponent(q.dwell)]! }))} />
      <RaceFigure stair={s} />
      <Grid id="clocks" head={["temperature, K", "NO at the end, ppm", "time to form half of it"]} rows={low.map((q) => [f(q.T, 0), g(q.end, 4), time(q.half)])} />
      <Text size="sm">The table starts from a gas without NO.  At 2500 K half of the final amount is there after {time(halfTime(2500))}, and at 1700 K after {time(halfTime(1700))}.  Each 200 K less makes the chemistry between {f(halfTime(2300) / halfTime(2500), 0)} and {f(halfTime(1700) / halfTime(1900), 0)} times slower.</Text>
      <Text size="sm">Now the race.  At {RATE_NAME[e]} K/s each step of 100 K lasts {time(s.dwell)}.  Of the NO present at {NOX.hotT} K, {pct(kept(s), 1)} is still there at 1300 K.  At 1800 K it was already {pct(at1800(s), 1)}, so the last 500 K changed almost nothing.</Text>
      <Text size="sm">A detail of the fastest cooling: the mole fraction of NO ends at {g(lastPpm(fast), 4)} ppm, above the {g(NOX.hotPpm, 4)} ppm of the hot gas.  No NO was made.  Fragments of molecules join again as the gas cools, so there are fewer moles in all.  Counted per atom of nitrogen, {pct(kept(fast), 1)} of the NO is kept.</Text>
      <Text size="sm">How does NO₂ fit in?  At 1 bar equilibrium turns {pct(no2At(500, 1))} of the NO into NO₂ at 500 K and {pct(no2At(800, 1))} at 800 K.  In air the amount of NO at equilibrium is {g(airNO(1500), 2)} ppm at 1500 K and {g(airNO(2500) / 1e4, 2)} % at 2500 K.  One oxide belongs to cold gas and the other to hot gas.</Text>
    </Card>
  );
}

// ---- section 8 --------------------------------------------------------------------------------------------------------------------

function RouteCards(): JSX.Element {
  return (
    <Card id="routes" title="Example 10. Six routes, four questions each" marks={<>{runMark("ln K, equilibrium maps, real-gas equilibria", MAP)}{runMark("rate of ammonia", RATE)}{runMark("the ammonia loop", "steady/reactors/ammonia03_quench_converter")}{refMark("published windows, each from the document named on its card")}{pageMark("temperatures in °C, shares and ratios")}</>}>
      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="sm">
        {CARDS.map((r) => (
          <Box key={r.id} p="xs" style={CARD} data-route={r.id}>
            <Title order={5}>{r.title}</Title>
            <Text size="sm" fw={600}>{equationOf(r)}</Text>
            <Text size="xs" c="dimmed">family: {familyOf(r)}</Text>
            {([["How far", r.far], ["How fast", r.fast], ["What else", r.rival], ["Heat", r.heat], ["Published window", r.published], ["Left open", r.open]] as const).map(([k, v]) => <Text key={k} size="sm" mt={4} data-answer={k}><b>{k}.</b> {v}</Text>)}
            <Text size="xs" c="dimmed" mt={4}>Source of the window: {r.source}</Text>
          </Box>
        ))}
      </SimpleGrid>
    </Card>
  );
}

// ---- the problems ------------------------------------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const a = nh3(475, 150).real, b = nh3(500, 150).real, y480 = a + (b - a) * 5 / 25, y = 0.15, tEq = 475 + 25 * (a - y) / (a - b), s = BEDS.series, slow = stairAt(1e-2), quick = stairAt(1e-3), need = rateToKeep(0.9), six = dialkyl(6), eight = dialkyl(8), r90 = 6 + 2 * (0.9 - six.cumene) / (eight.cumene - six.cumene);
  const list: { id: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: `An ammonia converter works at 150 bar.  Its gas leaves at 480 °C with 15 % of ammonia.  Equilibrium at 150 bar is ${f(100 * a, 2)} % at 475 °C and ${f(100 * b, 2)} % at 500 °C.  How far from equilibrium is the gas?`,
      a: <>At 480 °C equilibrium is {f(100 * a, 2)} − ({f(100 * a, 2)} − {f(100 * b, 2)}) × 5/25 = {f(100 * y480)} %.  The gas is {f(100 * (y480 - y))} points short.  The same distance can be given in degrees: 15 % is the equilibrium of a gas at {f(tEq, 0)} °C, so the gas is {f(tEq - 480, 0)} K away.  Engineers call this the approach temperature.</> },
    { id: "p2", q: `A sulfur burner gives a gas with 10 % of SO₂ at ${f(s[0]!.tIn, 0)} °C, and it warms by ${f(RISE_PER_X, 0)} K for full conversion.  Equilibrium at 700 K is ${pct(so2At(700, 1), 1)} and at 900 K ${pct(so2At(900, 1))}.  Can one bed reach 98 %?  How many beds of Example 7 are needed?`,
      a: <>For 98 % the bed would leave at {f(s[0]!.tIn, 0)} + 0.98 × {f(RISE_PER_X, 0)} = {f(s[0]!.tIn + 0.98 * RISE_PER_X, 0)} °C, or {f(s[0]!.tIn + 0.98 * RISE_PER_X + KELVIN, 0)} K.  There equilibrium allows less than the {pct(so2At(900, 1))} of 900 K.  One bed cannot do it.  Example 7 gives {s.slice(0, 4).map((q) => f(q.X, 3)).join(", ")} after beds 1 to 4.  Three beds stop just short of 98 %, and four reach it.</> },
    { id: "p3", q: `A furnace gas at ${NOX.hotT} K with about 1 % of NO must keep 90 % of it.  Example 9 gives ${pct(kept(slow), 1)} at 10⁴ K/s and ${pct(kept(quick), 1)} at 10⁵ K/s.  Estimate the cooling rate.  Is the result good news for a boiler that wants no NO in its smoke?`,
      a: <>Between the two rows, on a logarithmic scale of the rate: log₁₀ of the rate = 4 + (90 − {f(100 * kept(slow))})/({f(100 * kept(quick))} − {f(100 * kept(slow))}) = {f(Math.log10(need), 2)}, or about {sci(need)} K/s.  For the boiler it is bad news.  Even at {f(rateOf(stairAt(1)), 0)} K/s, {pct(kept(stairAt(1)))} of the NO survives, and below 1800 K it no longer reacts.  NO must be avoided in the flame.  Slow cooling does not remove it.</> },
    { id: "p4", q: `At 500 K, choose the moles of benzene per mole of propylene so that 90 % of the propylene ends in cumene at equilibrium.  Use the rows for 6 and 8 in Example 6 (${f(100 * six.cumene)} and ${f(100 * eight.cumene)} %).  What does the choice cost?`,
      a: <>By a straight line: 6 + 2 × (90 − {f(100 * six.cumene)})/({f(100 * eight.cumene)} − {f(100 * six.cumene)}) = {f(r90)} moles.  Compared with four moles, the share in cumene rises from {pct(dialkyl(4).cumene)} to 90 %.  The benzene that must be recovered rises from {f(dialkyl(4).benzeneLeft)} to more than {f(six.benzeneLeft, 0)} moles per mole of propylene, so the column that returns it carries {f(six.benzeneLeft / dialkyl(4).benzeneLeft)} times as much.</> },
  ];
  return (
    <Card id="problems" title="Four problems, each with its solution" marks={<>{runMark("equilibria and cooling runs of the examples", MAP)}{pageMark("each solution shows its working")}</>}>
      {list.map((p, i) => (
        <Box key={p.id} data-problem={p.id}>
          <Text size="sm"><b>{i + 1}.</b> {p.q}</Text>
          <details><summary style={{ cursor: "pointer" }}><Text span size="sm">Worked solution</Text></summary><Text size="sm" mt={4}>{p.a}</Text></details>
        </Box>
      ))}
    </Card>
  );
}

// ---- the chapter ---------------------------------------------------------------------------------------------------------------------

const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
const section = (id: string, n: number, ...after: Piece[]): LessonBlock => ({ id, title: WINDOW_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function OperatingWindowTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: WINDOW_TITLE,
    question: WINDOW_OPENING,
    openingNumber: (
      <Text component="div" size="sm" data-opening-number="">
        At 25 °C and 1 atm equilibrium would turn nitrogen and hydrogen into a gas with {pct(NH3_COLD)} of ammonia.  At 450 °C and 10 bar it allows {pct(nh3(450, 10).real)}.  Yet ammonia plants run near the second temperature. {runMark("equilibrium of the stoichiometric mixture", MAP)}{runMark("real gas at 450 °C", REAL)}
      </Text>
    ),
    steps: WINDOW_STEPS, quiz: WINDOW_QUIZ, limits: WINDOW_LIMITS, predictions: [],
    blocks: [
      section("four-questions", 1, bench(<HandCard />)),
      section("how-far", 2, bench(<FarCard />)),
      section("pressure", 3, bench(<PressureCard />)),
      section("how-fast", 4, bench(<HillCard />)),
      section("what-else", 5, bench(<RivalCard />), bench(<FeedCard />)),
      section("how-much-heat", 6, bench(<BedsCard />), bench(<HeatCard />)),
      section("race", 7, bench(<RaceCard />)),
      section("cards", 8, bench(<RouteCards />)),
      section("not-priced", 9),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="operating-window" doc={doc} />;
}

export default OperatingWindowTool;
