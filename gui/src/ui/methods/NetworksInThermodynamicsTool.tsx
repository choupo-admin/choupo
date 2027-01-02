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
  NetworksInThermodynamicsTool -- the chapter "Networks inside thermodynamics"
  (tool id `networks-in-thermodynamics`; BACKLOG C1075), handbook form.

  WHAT IS THE ENGINE'S, THE LITERATURE'S AND THE PAGE'S.  The layers and the
  boiling of ethyl acetate + water (a typed pair, no pair, the ideal pair, two
  group-contribution models) and the four pairs of 1-butanol + water are native
  runs stored in networksInThermodynamicsTable.json.  The recommended
  solubilities and the figures of the three papers are literature rows, each
  with its page.  The miniature network (hinges, one function for the excess
  Gibbs energy, one step of training, one round on a graph) is declared page
  arithmetic in networksInThermodynamicsFacts.ts; it is mathematics, and no
  property of a real substance is computed in it.  The pair control chooses a
  stored row; the slider moves one number of the miniature.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Group, SegmentedControl, Stack, Table, Text, Title } from "@mantine/core";

import {
  BOIL_MEASURED, BUTANOL, DIRECT_BASE, DORTMUND_ROWS, ESTER, EX6, EXAMPLE_ROUTE, GRAPH, GRAPH_ONE, GRAPH_START, GRAPH_TWO, HAND_PRESSURE, HINGE_POINTS, LAST, LAST_RANGE, MINI, M, PAIR_NAME, PAIR_ROWS, PAPERS, PLACE, PREDICTED, PREDICTED_ROWS, P_ATM, ROUTE_NAME, RULER, RULER_AS, SLOPE, S_KNOB, TIE_298, TIE_LINES,
  TRAIN, TRAIN_BEST, TRAIN_LINKS, TRAIN_PATH, TRAIN_SLOPE, TRAIN_TOO_FAR, TWO_HINGES, UNIFAC_ROWS, X_MEASURED_298, X_RUN_298, area, areaBySum, at298, boilErrors, butanolPair, curvature, directLn1, f, fromGE, g, gEform, layerOf, layersAt, ln1Back,
  meets, meetsKelvin, neighbors, pairScore, pressureError, score, sg, sliderModels, sum, withUncertainty, type BoxId, type PairId, type Route, type Row,
} from "./networksInThermodynamicsFacts.js";
import { CeilingFigure, ChainMap, ConsistencyFigure, FirstPictureFigure, HingesFigure, MixingFigure, MoleculeFigure, MoreHingesFigure, OriginShape, RouteSquares, SmallMap, TrainingFigure, VerdictFigure } from "./NetworksInThermodynamicsFigures.js";
import { BACK_TO_DECANTER, NETWORKS_LIMITS, NETWORKS_OPENING, NETWORKS_QUIZ, NETWORKS_STEPS, NETWORKS_TITLE } from "./networksInThermodynamicsLesson.js";
import { KnobSlider } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { TexText } from "./lessonStep.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
/** The line that opens a fold: tall enough for a finger. */
const SUMMARY = { cursor: "pointer", padding: "10px 0" } as const;
const ESTER_CASE = "props/compare/aniline01_water_lle", BUTANOL_CASE = "props/curation/curate14_nrtl_butanol_water";
const runMark = (note: string, where = ESTER_CASE): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: where, commit: "stored results" }} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const refMark = (note: string): JSX.Element => <OriginMark of="reference" note={note} />;
const ESTER_RUN = "a copy of the case with ethyl acetate and water as its two components";
const SOLUBILITY = "recommended and tentative solubilities: IUPAC Solubility Data Series, volume 48, Tables 2 and 3, pages 63 to 67";
const MINIATURE = "the miniature network: mathematics on numbers chosen for the page";
const kPa = (p: number, d = 2): string => f(p / 1000, d);

/** The tag of a route, in words and in the colors of the map. */
function RouteTag({ route }: { route: Route }): JSX.Element {
  return <Group gap={5} wrap="nowrap" px={7} py={1} style={{ ...CARD, flex: "none" }} data-route-tag={route}><RouteSquares route={route} /><Text span size="xs" fw={700} style={{ whiteSpace: "nowrap" }}>{ROUTE_NAME[route]}</Text></Group>;
}

function Card({ id, title, marks, children }: { id: string; title: string; marks: React.ReactNode; children: React.ReactNode }): JSX.Element {
  const example = /^Example (\d+)\./.exec(title), route = example ? EXAMPLE_ROUTE[Number(example[1])] : undefined;
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Group justify="space-between" align="flex-start" gap={6}><Title order={5}>{title}</Title>{route && <RouteTag route={route} />}</Group>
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

const W = score(PAIR_ROWS.water), E = score(PAIR_ROWS.ester), W298 = at298(PAIR_ROWS.water), E298 = at298(PAIR_ROWS.ester);
const BOIL = boilErrors(ESTER.boil.tThree);
const measuredText = (r: Row): string => `${withUncertainty(r.measured, r.u)}${r.status === "recommended" ? "" : " (tentative)"}`;

// ---- the map, and the place of each section on it ------------------------------------------------------------

const BOX_SAYS: Record<BoxId, string> = {
  measured: `What an instrument reads: temperatures, pressures, compositions.  For this mixture they exist: ${withUncertainty(W298.measured, W298.u)} mass % of ester in the water layer at 298.15 K.`,
  molecules: "The structure of each molecule and the temperature.  A network asks for nothing else: no measurement on the mixture.",
  network: "A function with many adjustable numbers.  They are fitted once, to measurements on many pairs of liquids, and then serve for any pair.",
  routeA: "A few numbers for these two liquids, to be put in an equation whose form is known.  They can be fitted directly to measurements, given by a network, or rewritten from route B.",
  routeB: "The network gives the excess Gibbs energy at each composition, and no equation is chosen beforehand.  The network behind the decanter's numbers works this way.",
  gamma: "The slopes of the excess Gibbs energy with composition.  Both routes arrive here, and from here on the calculation is the same.",
  phases: "Equal activities say whether there is one liquid or two, what each layer holds, and at which temperature the layers boil.",
  decanter: `The mass per cent in each layer, which a measurement can judge.  The run says ${f(W298.run, 2)} mass % of ester in the water layer; ${withUncertainty(W298.measured, W298.u)} is measured.`,
};
const KINDS = [
  { kind: "measured", name: "Measured", says: `read on an instrument.  Example: ${withUncertainty(W298.measured, W298.u)} mass % of ester in water.` },
  { kind: "fitted", name: "Fitted", says: `chosen so that an equation passes close to measurements.  No instrument reads it.  Example: the ${butanolPair("record").numbers} numbers for butanol and water in section 3.` },
  { kind: "predicted", name: "Predicted", says: "given by a method made for any two liquids, and not fitted to these two alone.  Example: the six numbers of section 1." },
] as const;

function MapBlock(): JSX.Element {
  const [box, setBox] = useState<BoxId>("measured");
  return (
    <Stack gap="xs" data-chain-map="">
      <Text size="sm">Three kinds of number and one model take part in this chapter.  The map keeps them apart.  Two routes lead from a network to a decanter, and they meet at the activity coefficients.  The dashed arrow is the detour that the numbers of section 1 took.</Text>
      <Box style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 14, alignItems: "center" }}>
        <ChainMap chosen={box} onChoose={setBox} />
        <Stack gap="xs">
          <Box p="xs" style={CARD} mih={104} aria-live="polite" data-box-says={box}><Text size="sm">{BOX_SAYS[box]}</Text><Text size="xs" c="dimmed" mt={4}>Touch a box of the map to read about it.</Text></Box>
          {KINDS.map((k) => (
            <Group key={k.kind} gap={8} wrap="nowrap" align="flex-start" data-kind-row={k.kind}>
              <svg width={16} height={16} viewBox="0 0 16 16" aria-hidden="true" style={{ flex: "none", marginTop: 3 }}><OriginShape kind={k.kind} x={8} y={8} /></svg>
              <Text size="sm"><b>{k.name}</b>: {k.says}</Text>
            </Group>
          ))}
        </Stack>
      </Box>
      <Text size="sm">Sections 1 to 3 are about the numbers of the decanter and how good they must be.  Sections 4 to 7 open the box called network.  Sections 8 and 9 return to the decanter with the verdict.  A small copy of the map at the head of each section shows which boxes it is about.  Under it all runs one rule: the last box is never better than the numbers that entered. {pageMark("which box each section is about; no computation")}{refMark(SOLUBILITY)}{runMark(`the water layer at 298.15 K (${ESTER_RUN})`)}</Text>
    </Stack>
  );
}

function PlaceStrip({ n }: { n: number }): JSX.Element {
  const p = PLACE[n]!;
  return (
    <Group gap="sm" wrap="nowrap" align="center" data-place={n}>
      <SmallMap lit={p.lit} />
      <Stack gap={4}><Group gap={8}><Text span size="xs" fw={700}>Section {n}</Text><RouteTag route={p.route} /></Group><Text size="sm" c="dimmed">{p.says}</Text></Stack>
    </Group>
  );
}

function BackToDecanter({ n }: { n: number }): JSX.Element {
  return <Text size="sm" pl="sm" style={{ borderLeft: "3px solid var(--mantine-color-teal-6)" }} data-back-to-decanter={n}><b>For the decanter:</b> {BACK_TO_DECANTER[n]}</Text>;
}

// ---- section 1 --------------------------------------------------------------------------------------------

function DecanterCard(): JSX.Element {
  const b = ESTER.boil, h = HAND_PRESSURE, i = ESTER.ideal;
  return (
    <Card id="decanter" title="Example 1. Three ways out"
      marks={<>{runMark(`the two layers at nine temperatures and their boiling, with the pair typed in the case, without a pair and with predictions forbidden, and with the ideal pair authorized (${ESTER_RUN})`)}{refMark(`${SOLUBILITY}; boiling temperature of the two layers, pages 108 and 117`)}{pageMark("mass fractions from the mole fractions of the run and the molar masses of the records; relative errors; the sum x γ Psat over the two components")}</>}>
      <FirstPictureFigure />
      <Grid id="layers" mark="298" head={["temperature, K", "ester in the water layer: run, mass %", "evaluated, mass %", "error, %", "water in the ester layer: run, mass %", "evaluated, mass %", "error, %"]}
        rows={PAIR_ROWS.water.map((r, k) => { const e = PAIR_ROWS.ester[k]!; return [String(Math.round(r.T)), f(r.run, 2), measuredText(r), sg(r.error), f(e.run, 2), measuredText(e), sg(e.error)]; })} />
      <Text size="sm"><b>No pair, predictions forbidden.</b>  The run stops with exit code {ESTER.stopped.exit} and names the pair it could not find.  <b>No pair, as a case is written by default.</b>  The run takes the predicted pair of the engine's own table; Example 10 judges it.  <b>Ideal pair.</b>  The run finds {i.liquids === 1 ? "one liquid" : `${i.liquids} liquids`} at every temperature: no decanter.  That liquid would boil at {f(i.tBoil, 1)} K under one atmosphere, {f(i.tBoil - BOIL_MEASURED[0]!.T, 1)} K above the measured {f(BOIL_MEASURED[0]!.T, 2)} K.</Text>
      <Text size="sm"><b>Predicted pair.</b>  Two layers.  At 298.15 K the water layer holds {f(W298.run, 2)} mass % of ester where {withUncertainty(W298.measured, W298.u)} is recommended: {sg(W298.error)} %.  The ester layer holds {f(E298.run, 2)} mass % of water where {withUncertainty(E298.measured, E298.u)} is recommended: {sg(E298.error)} %.  Over the nine temperatures the error of the water layer runs from {sg(W.lowest)} to {sg(W.highest)} %, and that of the ester layer from {sg(E.highest)} to {sg(E.lowest)} %.</Text>
      <Text size="sm">Under one atmosphere the two layers of the run boil together at {f(b.tThree, 2)} K.  Two measurements give {BOIL_MEASURED.map((m) => f(m.T, 2)).join(" and ")} K.  The run is {f(Math.abs(BOIL[0]), 1)} and {f(Math.abs(BOIL[1]), 1)} K above them.</Text>
      <Text size="sm">A check by hand at {f(b.T, 2)} K, on the ester layer.  The pressure is the sum of x γ P<sup>sat</sup> over the two liquids: {f(b.xOrg, 4)} × {f(b.gammaEsterOrg, 3)} × {kPa(b.psatEster)} + {f(1 - b.xOrg, 4)} × {f(b.gammaWaterOrg, 3)} × {kPa(b.psatWater)} = {kPa(h.ester, 1)} + {kPa(h.water, 1)} = {kPa(h.sum, 1)} kPa.  The run prints {kPa(b.pOrg)} kPa for this layer and {kPa(b.pAq)} kPa for the water layer.  Two layers at equilibrium must boil at one pressure, and they do.</Text>
    </Card>
  );
}

// ---- section 2 --------------------------------------------------------------------------------------------

function TwoKelvinCard(): JSX.Element {
  const s = ESTER.slope, steam = 10, i = ESTER.ideal;
  return (
    <Card id="two-kelvin" title="Example 2. What 2 K cost"
      marks={<>{pageMark(`heat = coefficient × area × temperature difference, with a difference of ${steam} K chosen for the example; slope of ln P with T from two runs`)}{runMark(`boiling pressure of the ester layer of the run at ${f(s[0]!.T, 2)}, ${f(s[1]!.T, 2)} and ${f(s[2]!.T, 2)} K (${ESTER_RUN})`)}</>}>
      <Text size="sm">A reboiler is heated by steam that condenses {steam} K above the boiling liquid.  The heat that passes is proportional to the surface and to those {steam} K.  Suppose the liquid really boils {RULER.kelvin} K hotter than computed.  Only {steam - RULER.kelvin} K are left.  The same heat needs {steam}/{steam - RULER.kelvin} = {f(steam / (steam - RULER.kelvin), 2)} times the surface: a quarter more.</Text>
      <Text size="sm">The same {RULER.kelvin} K as a pressure.  The run gives {kPa(s[0]!.p)} kPa at {f(s[0]!.T, 2)} K and {kPa(s[2]!.p)} kPa at {f(s[2]!.T, 2)} K.  So ln P climbs by ln({kPa(s[2]!.p)}/{kPa(s[0]!.p)})/{f(s[2]!.T - s[0]!.T, 0)} = {f(SLOPE, 4)} per kelvin, and {RULER.kelvin} K are {f(100 * RULER_AS.pressure, 1)} % in pressure.  In a column under vacuum that is the reading of the pressure gauge.</Text>
      <Text size="sm">And as an activity coefficient.  The boiling pressure is a sum of terms x γ P<sup>sat</sup>.  If every γ is {f(100 * RULER_AS.pressure, 0)} % too large, the pressure is {f(100 * RULER_AS.pressure, 0)} % too large.  So {RULER.kelvin} K are about {f(RULER_AS.lnGammaFromKelvin, 2)} in ln γ.</Text>
      <Text size="sm">The ideal pair of Example 1 misses the boiling temperature by {f(i.tBoil - BOIL_MEASURED[0]!.T, 1)} K.  That is nearly the whole {steam} K of this reboiler.</Text>
    </Card>
  );
}

function FifteenPercentCard(): JSX.Element {
  const flow = 1000, real = flow * W298.measured / 100, run = flow * W298.run / 100;
  return (
    <Card id="fifteen-percent" title="Example 3. What 15 % cost"
      marks={<>{refMark(SOLUBILITY)}{runMark(`the water layer of the run at 298.15 K (${ESTER_RUN})`)}{pageMark(`a water layer of ${flow} kg/h chosen for the example; mass of ester = flow × mass fraction`)}</>}>
      <Text size="sm">A decanter sends {flow} kg/h of water layer to a stripper that recovers the ester.  With the recommended {W298.measured} mass % the layer carries {f(real, 0)} kg/h of ester.  {RULER.percent} % of that are {f(real * RULER.percent / 100, 0)} kg/h: product lost, or load on the stripper.</Text>
      <Text size="sm">The predicted pair says {f(W298.run, 2)} mass %, which is {f(run, 0)} kg/h.  The stripper that cleans this water would be designed for {f(100 * (run / real - 1), 0)} % more ester than arrives.  How much larger that makes the column is another calculation: its diameter follows the flows of vapor and water more than the ester.  Had the error gone the other way, the design would expect too little ester, and some would leave with the water.</Text>
      <Text size="sm">As an activity coefficient.  The content of a dilute layer is inversely proportional to the activity coefficient of the dilute liquid there.  So {RULER.percent} % in the content are ln {f(1 + RULER.percent / 100, 2)} = {f(RULER_AS.lnGammaFromPercent, 2)} in ln γ.  The two halves of the tolerance are not equally strict: {RULER.kelvin} K ask for {f(RULER_AS.lnGammaFromKelvin, 2)} in ln γ and {RULER.percent} % ask for {f(RULER_AS.lnGammaFromPercent, 2)}.</Text>
    </Card>
  );
}

// ---- section 3 --------------------------------------------------------------------------------------------

const PAIR_IDS: readonly PairId[] = ["A", "B", "C", "record"];
const FITTED_TO: Record<PairId, string> = { A: "the boiling series", B: "14 tie lines and the boiling of the two layers", C: "all of it", record: "14 tie lines and the boiling of the two layers" };
const verdict = (ok: boolean): string => (ok ? "inside" : "outside");

function CeilingCard(): JSX.Element {
  const [pair, setPair] = useState<PairId>("A"), p = butanolPair(pair), s = pairScore(p), at = layersAt(p, 298.15);
  const three = [...new Set(BUTANOL.hetero.map((h) => h.T))].sort();
  return (
    <Card id="ceiling" title="Example 4. Four pairs for one mixture"
      marks={<>{runMark(`three fits of two numbers made by the run on the measured files of the case, and the catalogue's record; then the layers of each pair at ${p.layers.length} measured temperatures and its boiling temperatures`, BUTANOL_CASE)}{pageMark("mass fractions from mole fractions; mean and largest error of each list")}</>}>
      <Box><SegmentedControl size="xs" value={pair} onChange={(v) => setPair(v as PairId)} aria-label="Pair of 1-butanol and water" data-control="pair"
        data={PAIR_IDS.map((id) => ({ value: id, label: id === "record" ? "record (5 numbers)" : `pair ${id} (2 numbers)` }))} /></Box>
      <CeilingFigure pair={pair} />
      <Text size="sm" data-readout="pair">With {PAIR_NAME[pair]}, fitted to {FITTED_TO[pair]}: the {BUTANOL.series.length} boiling points are met within {f(s.seriesMean, 2)} K on average and {f(s.seriesMax, 2)} K at worst.  The two layers boil together at {f(p.tThree, 2)} K, where two measurements give {three.map((t) => f(t, 2)).join(" and ")} K.
        At 298.15 K the water layer holds {f(at.aq, 2)} mass % of butanol.  Over the {s.lines} tie lines the butanol in the water layer is off by {f(s.aq.mean, 0)} % on average and {f(s.aq.max, 0)} % at worst, and the water in the butanol layer by {f(s.org.mean, 0)} % and {f(s.org.max, 0)} %.</Text>
      <Grid id="pairs" mark={PAIR_NAME[pair]} head={["pair", "adjustable numbers", "fitted to", "boiling series: mean / largest, K", "two layers boil at, K", "butanol in the water layer: mean / largest, %", "water in the butanol layer: mean / largest, %", "against the tolerance"]}
        rows={PAIR_IDS.map((id) => {
          const q = butanolPair(id), r = pairScore(q), ok = [meetsKelvin(r.seriesMean, r.seriesMax), meets(r.aq), meets(r.org)];
          return [PAIR_NAME[id], String(q.numbers), FITTED_TO[id], `${f(r.seriesMean, 2)} / ${f(r.seriesMax, 2)}`, f(q.tThree, 2), `${f(r.aq.mean, 0)} / ${f(r.aq.max, 0)}`, `${f(r.org.mean, 0)} / ${f(r.org.max, 0)}`, `boiling ${verdict(ok[0]!)}, water layer ${verdict(ok[1]!)}, butanol layer ${verdict(ok[2]!)}`];
        })} />
      <Text size="sm">The measured water layer holds {f(Math.min(...TIE_LINES.map((m) => m.aq)), 1)} to {f(Math.max(...TIE_LINES.map((m) => m.aq)), 1)} mass % of butanol over all {TIE_LINES.length} lines.  At 298 K, {TIE_298.length} measurements give {f(Math.min(...TIE_298.map((m) => m.aq)), 1)} to {f(Math.max(...TIE_298.map((m) => m.aq)), 1)}: the laboratories do not agree better than that.  No pair of two numbers keeps the water layer inside the tolerance.  The record with five numbers keeps all three columns inside, the boiling series only just.</Text>
    </Card>
  );
}

// ---- section 4 --------------------------------------------------------------------------------------------

function HingesCard(): JSX.Element {
  const [c1, c2] = TWO_HINGES.c, [w1, w2] = TWO_HINGES.w, p = HINGE_POINTS[4]!;
  return (
    <Card id="hinges" title="Example 5. Two hinges, by hand"
      marks={<>{pageMark(`${MINIATURE}; a hinge is max(0, x − c)`)}</>}>
      <Text size="sm">The function is f(x) = {TWO_HINGES.bias} + {w1.toFixed(1)} × max(0, x − {c1}) − {Math.abs(w2).toFixed(1)} × max(0, x − {c2}).  It has five adjustable numbers: {TWO_HINGES.bias}, {w1.toFixed(1)}, {c1}, {f(w2, 1)} and {c2}.</Text>
      <Grid id="hinges" mark={p.x.toFixed(1)} head={["x", `first hinge, max(0, x − ${c1})`, `second hinge, max(0, x − ${c2})`, "sum", "f(x)"]}
        rows={HINGE_POINTS.map((q) => [q.x.toFixed(1), f(q.h1, 1), f(q.h2, 1), `${TWO_HINGES.bias} + ${f(w1 * q.h1, 1)} − ${f(Math.abs(w2) * q.h2, 1)}`, f(q.y, 1)])} />
      <Text size="sm">One row in words, x = {p.x.toFixed(1)}.  The first hinge started at {c1}, so it has reached {p.x.toFixed(1)} − {c1} = {f(p.h1, 1)}.  The second started at {c2} and has reached {f(p.h2, 1)}.  Then {TWO_HINGES.bias} + {w1.toFixed(1)} × {f(p.h1, 1)} − {Math.abs(w2).toFixed(1)} × {f(p.h2, 1)} = {f(p.y, 1)}.</Text>
      <HingesFigure />
      <Text size="sm">Up to {c1} nothing happens and the line is level at {TWO_HINGES.bias}.  From {c1} to {c2} only the first hinge is at work and the line climbs with slope {w1.toFixed(1)}.  After {c2} both are at work and the slope is {w1.toFixed(1)} − {Math.abs(w2).toFixed(1)} = {f(w1 + w2, 1)}: the line comes down.</Text>
      <MoreHingesFigure />
    </Card>
  );
}

// ---- section 5 --------------------------------------------------------------------------------------------

function InsideCard(): JSX.Element {
  const [raw, setS] = useState<number>(S_KNOB.def), s = Math.min(S_KNOB.max, Math.max(S_KNOB.min, Math.round(raw * 5) / 5));
  const { a, b, x1 } = MINI, x2 = 1 - x1, e = EX6, m = sliderModels(s), aIn = area(m.inside), aOut = area(m.direct), d = DIRECT_BASE;
  const direct = directLn1(x1, m.direct), back = ln1Back(x1, m.direct), same = Math.abs(aOut) < 5e-4;
  return (
    <Card id="inside" title="Example 6. Two activity coefficients from one line"
      marks={<>{pageMark(`${MINIATURE}; the two logarithms by the rule of the tangent, their slopes, and the area in closed form, checked by a sum over 2000 strips`)}</>}>
      <Text size="sm">Take N = a + b x₁ with a = {a} and b = {b}, at x₁ = {x1}, so x₂ = {f(x2, 1)}.  Then N = {a} + {b} × {x1} = {f(e.N, 2)}, and its slope N′ is {b}.  The excess Gibbs energy over RT is {x1} × {f(x2, 1)} × {f(e.N, 2)} = {f(gEform(x1, a, b), 4)}.</Text>
      <Text size="sm">ln γ₁ = x₂² (N + x₁ N′) = {f(x2 * x2, 2)} × ({f(e.N, 2)} + {f(x1 * b, 2)}) = {f(x2 * x2, 2)} × {f(e.N + x1 * b, 2)} = {f(e.ln1, 4)}.<br />
        ln γ₂ = x₁² (N − x₂ N′) = {f(x1 * x1, 2)} × ({f(e.N, 2)} − {f(x2 * b, 2)}) = {f(x1 * x1, 2)} × {f(e.N - x2 * b, 2)} = {f(e.ln2, 4)}.</Text>
      <Text size="sm">A first check.  The two must give the excess Gibbs energy back: {x1} × {f(e.ln1, 4)} + {f(x2, 1)} × {f(e.ln2, 4)} = {f(x1 * e.ln1 + x2 * e.ln2, 4)}.  They do.</Text>
      <Text size="sm">The slopes with x₁, from the fifth line of the derivation with N″ = 0:<br />
        (ln γ₁)′ = −2 × {f(x2, 1)} × {f(e.N + x1 * b, 2)} + {f(x2 * x2, 2)} × {f(2 * b, 1)} = {f(-2 * x2 * (e.N + x1 * b), 3)} + {f(x2 * x2 * 2 * b, 3)} = {f(e.slope1, 3)}.<br />
        (ln γ₂)′ = 2 × {x1} × {f(e.N - x2 * b, 2)} + {f(x1 * x1, 2)} × {f(2 * b, 1)} = {f(2 * x1 * (e.N - x2 * b), 3)} + {f(x1 * x1 * 2 * b, 3)} = {f(e.slope2, 3)}.</Text>
      <Text size="sm">The Gibbs-Duhem sum: {x1} × ({f(e.slope1, 3)}) + {f(x2, 1)} × {f(e.slope2, 3)} = {f(x1 * e.slope1, 4)} + {f(x2 * e.slope2, 4)} = {f(e.duhem, 4)}.  The first activity coefficient falls, the second climbs, and the weights x₁ and x₂ make the two changes cancel.</Text>
      <Text size="sm">Now the other way.  Two separate formulas, ln γ₁ = x₂² (p + q x₁) and ln γ₂ = x₁² (r + s x₁), have four free numbers.  The line above is the case p = a = {f(d.p, 1)}, q = 2b = {f(d.q, 1)}, r = a − b = {f(d.r, 1)} and s = 2b = {f(d.s, 1)}.  The area of the test is p/3 + q/12 − r/3 − s/4, which is {f(d.p / 3, 4)} + {f(d.q / 12, 4)} − {f(d.r / 3, 4)} − {f(d.s / 4, 4)} = {f(area(d), 4)} for these four.</Text>
      <Box w={320} maw="100%"><KnobSlider knob={S_KNOB} value={raw} used={s} onChange={setS} showWhy /></Box>
      <ConsistencyFigure s={s} />
      <Text size="sm" data-readout="areas">Slider at {f(s, 1)}.  Left: N = {a} + {f(s / 2, 1)} x₁, and the two areas add up to {f(aIn, 3)}.  Right: p, q and r stay, s = {f(s, 1)}, and the two areas add up to {sg(aOut, 3)}; the sum over 2000 strips gives {sg(areaBySum(m.direct), 3)}.
        {same ? "  Here the two models are the same, and the dashed line lies on the full one." : `  At x₁ = ${x1} the formula of the right model says ln γ₁ = ${f(direct, 4)}, and its own excess Gibbs energy gives back ${f(back, 4)}: two answers for one liquid.`}</Text>
      <Text size="sm" data-readout="areas-not-enough">Equal areas do not prove a model right.  Take ln γ₁ = x₂² and ln γ₂ = (4/3) x₁³.  Each area is 1/3, so the two cancel.  At x₁ = 0.25 the Gibbs-Duhem sum is 0.25 × (−1.5) + 0.75 × 0.25 = −0.1875, and it should be 0.  The area adds up errors of both signs; the sum has to vanish at every composition.</Text>
    </Card>
  );
}

// ---- section 6 --------------------------------------------------------------------------------------------

function TrainingCard(): JSX.Element {
  const [s0, s1, s2] = TRAIN_PATH, x2 = 1 - TRAIN.x1;
  return (
    <Card id="training" title="Example 7. One step of training"
      marks={<>{pageMark(`${MINIATURE}; one synthetic point, squared error, its slope by the chain rule, one step`)}</>}>
      <Text size="sm">The model is gᴱ/RT = a x₁ x₂, with one adjustable number a.  By section 5 it gives ln γ₁ = a x₂².  The measured point, made up for the example, is ln γ₁ = {TRAIN.target.toFixed(2)} at x₁ = {TRAIN.x1}.  Start with a = {s0!.a.toFixed(1)}.</Text>
      <Text size="sm"><b>Where the model stands.</b>  ln γ₁ = {s0!.a.toFixed(1)} × {f(x2, 1)}² = {f(s0!.model, 2)}.  The error is {f(s0!.model, 2)} − {TRAIN.target.toFixed(2)} = {f(s0!.error, 2)}.  The loss is its square, {f(s0!.loss, 4)}.</Text>
      <Text size="sm"><b>Which way to move a.</b>  The chain rule has two links.  First link: the loss changes with ln γ₁ at the rate 2 × error = {f(2 * s0!.error, 2)}.  Second link: ln γ₁ changes with a.  By the rule of the tangent, ln γ₁ is gᴱ/RT plus x₂ times its slope.  The first part changes with a at the rate x₁ x₂ = {f(TRAIN_LINKS.g, 2)}.
        The second at the rate x₂ (1 − 2 x₁) = {f(x2, 1)} × {f(1 - 2 * TRAIN.x1, 1)} = {f(TRAIN_LINKS.tangent, 2)}.  Together {f(TRAIN_SLOPE, 2)}, which is x₂², as it must be.  The slope of the loss with a is {f(2 * s0!.error, 2)} × {f(TRAIN_SLOPE, 2)} = {f(s0!.gradient, 4)}.  It is negative: the loss falls when a grows.</Text>
      <Text size="sm"><b>The step.</b>  With a learning rate of {TRAIN.step}: a = {s0!.a.toFixed(1)} − {TRAIN.step} × ({f(s0!.gradient, 4)}) = {f(s1!.a, 4)}.</Text>
      <Text size="sm"><b>Where the model stands now.</b>  ln γ₁ = {f(s1!.a, 4)} × {f(x2 * x2, 2)} = {f(s1!.model, 4)}.  The error is {f(s1!.error, 4)} and the loss {f(s1!.loss, 6)}.  One step has removed {f(100 * (1 - s1!.loss / s0!.loss), 1)} % of the loss.  The bottom of the bowl is at a = {TRAIN.target.toFixed(2)}/{f(TRAIN_SLOPE, 2)} = {f(TRAIN_BEST, 4)}.</Text>
      <TrainingFigure />
      <Grid id="training" head={["step", "a", "ln γ₁ of the model", "error", "loss", "slope of the loss with a"]}
        rows={[s0!, s1!, s2!].map((q, k) => [String(k), f(q.a, 4), f(q.model, 4), f(q.error, Math.abs(q.error) < 1e-3 ? 6 : 4), f(q.loss, q.loss < 5e-7 ? 8 : 6), f(q.gradient, Math.abs(q.gradient) < 1e-3 ? 6 : 4)])} />
    </Card>
  );
}

// ---- section 7 --------------------------------------------------------------------------------------------

function GraphCard(): JSX.Element {
  const name = (k: number): string => `${GRAPH.atoms[k]!.el}${["", "H", "H₂", "H₃"][GRAPH.atoms[k]!.h]}`, label = (k: number): string => `${k + 1}: ${name(k)}`;
  return (
    <Card id="graph" title="Example 8. One round on ethyl acetate"
      marks={<>{pageMark(`${MINIATURE}: one number per atom, its count of hydrogens; each atom adds the mean of its neighbors`)}{refMark("the groups of ethyl acetate: the component record of the engine, one CH₃, one CH₂ and one CH₃COO")}</>}>
      <MoleculeFigure />
      <Text size="sm">Ethyl acetate is CH₃–CH₂–O–C(=O)–CH₃.  The atoms that are not hydrogen are numbered along the chain, with the double-bonded oxygen as number 5.  Each starts with its count of hydrogens.</Text>
      <Grid id="graph" head={["atom", "neighbors", "start", "mean of the neighbors", "after one round", "after two rounds"]}
        rows={GRAPH.atoms.map((_, k) => { const n = neighbors(k); return [label(k), n.map((j) => String(j + 1)).join(", "), String(GRAPH_START[k]), n.length === 1 ? g(GRAPH_START[n[0]!]!) : `(${n.map((j) => GRAPH_START[j]).join(" + ")})/${n.length} = ${g(n.reduce((s, j) => s + GRAPH_START[j]!, 0) / n.length)}`, g(GRAPH_ONE[k]!, 4), g(GRAPH_TWO[k]!, 4)]; })} />
      <Text size="sm">Atom 1 has a single neighbor, atom 2, which carries {GRAPH_START[1]}: {GRAPH_START[0]} + {GRAPH_START[1]} = {g(GRAPH_ONE[0]!)}.  Atom 6 has a single neighbor, atom 4, which carries {GRAPH_START[3]}: {GRAPH_START[5]} + {GRAPH_START[3]} = {g(GRAPH_ONE[5]!)}.  Both are CH₃ groups, and they now carry {g(GRAPH_ONE[0]!)} and {g(GRAPH_ONE[5]!)}.</Text>
      <Text size="sm">The numbers of the molecule add up to {g(sum(GRAPH_START))} at the start, which is its count of hydrogens, and to {g(sum(GRAPH_ONE))} after the round.  That one sum stands for the whole molecule.  After a second round atom 1 carries {g(GRAPH_TWO[0]!)}: it has now heard of the oxygen two bonds away.</Text>
      <details data-further-reading=""><summary style={SUMMARY}><Text span size="sm">Further reading: how two published methods write a molecule</Text></summary>
        <Text size="sm" mt={4}><TexText text={`One published method takes the graph, to predict the {@vapour-pressure|vapor pressure} of a pure liquid.  It starts with ${PAPERS.vapor.perAtom} numbers for each atom and ${PAPERS.vapor.perBond} for each bond (page ${PAPERS.vapor.pages.numbers} of its preprint), and its last step returns the three constants of the {@antoine-equation|Antoine equation}.  That is route A for a pure liquid: numbers for a known equation.`} /></Text>
        <Text size="sm" mt={8}>The network for activity coefficients of section 8 takes another way, a line of text.  Chemists can spell a structure as a string of characters: ethyl acetate is CCOC(C)=O.  A function that was trained beforehand on {g(PAPERS.first.strings / 1e6, 2)} million such strings reads the string and returns {PAPERS.first.inputNumbers} numbers (page {PAPERS.first.pages.input} of the preprint).  A list of numbers that stands for a molecule is called an embedding.</Text>
      </details>
    </Card>
  );
}

// ---- section 8 --------------------------------------------------------------------------------------------

function PublishedCard(): JSX.Element {
  const a = PAPERS.first, b = PAPERS.general, c = PAPERS.vapor, n = (v: number): string => v.toLocaleString("en-US");
  const rows = [
    { name: "predicted pair, converted form", rows: PAIR_ROWS, boil: ESTER.boil },
    { name: "group contributions, original table", rows: UNIFAC_ROWS, boil: ESTER.unifac.boil },
    { name: "group contributions, modified table", rows: DORTMUND_ROWS, boil: ESTER.dortmund.boil },
  ];
  return (
    <Card id="published" title="Example 9. The papers' numbers, and the pair against the tolerance"
      marks={<>{refMark("figures of the three papers, each with the page of its open preprint")}{runMark(`the same case with the typed pair and with the two group-contribution models of the engine (${ESTER_RUN})`)}{refMark(SOLUBILITY)}{pageMark("errors of each run; the papers' errors turned into the units of the tolerance")}</>}>
      <Grid id="papers" head={["method", "what it returns", "trained on", "what enters for a molecule", "its own score", "pages"]}
        rows={[
          ["HANNA, 2024", "activity coefficients of a binary liquid", `${n(a.points)} points, ${n(a.systems)} pairs of liquids, ${n(a.components)} components`, `${a.inputNumbers} numbers read from a line of text`, `all ${n(a.testSystems)} pairs kept aside are predicted; the group method reaches ${n(a.groupReach)} of them`, `${a.pages.form}, ${a.pages.split}, ${a.pages.test}, ${a.pages.data}, ${a.pages.size}`],
          ["HANNA, 2026", "excess Gibbs energy of a liquid of any number of components", `${n(b.points)} points, ${n(b.systems)} mixtures, ${n(b.components)} components`, "the same", `liquid layers: mean error ${b.lleMean} in mole fraction, median ${b.lleMedian}; ln γ at infinite dilution: mean ${b.dilutionMean}, median ${b.dilutionMedian}`, `${b.pages.data}, ${b.pages.scores}`],
          ["GRAPPA, 2025", "the three Antoine constants of a pure liquid", `${n(c.points)} points, ${n(c.components)} components`, `the graph: ${c.perAtom} numbers per atom, ${c.perBond} per bond`, `normal boiling point: mean error ${c.boilingError_K} K, against ${c.groupError_K} K for a group method`, `${c.pages.data}, ${c.pages.numbers}, ${c.pages.boiling}`],
        ]} />
      <Text size="sm">The names are those of the authors.  The papers' errors, turned into the units of section 2.  A median of {b.dilutionMedian} in ln γ at infinite dilution is e<sup>{b.dilutionMedian}</sup> − 1 = {f(100 * (Math.exp(b.dilutionMedian) - 1), 0)} % in a small solubility, and the mean of {b.dilutionMean} is {f(100 * (Math.exp(b.dilutionMean) - 1), 0)} %.  A mean of {c.boilingError_K} K in a normal boiling point is more than twice the {RULER.kelvin} K.
        A median of {b.lleMedian} in mole fraction is {f(b.lleMedian / X_MEASURED_298, 1)} times the {f(X_MEASURED_298, 4)} that the water layer of this chapter holds.  These are averages over thousands of mixtures of every kind.  They say nothing about one mixture.</Text>
      <VerdictFigure />
      <Grid id="methods" mark={rows[0]!.name} head={["run", "ester in the water layer at 298.15 K, mass %", "error, %", "over nine temperatures: mean / largest, %", "water in the ester layer at 298.15 K, mass %", "error, %", "over nine temperatures: mean / largest, %", "two layers boil at, K"]}
        rows={[
          ...rows.map((r) => { const w = at298(r.rows.water), e = at298(r.rows.ester), sw = score(r.rows.water), se = score(r.rows.ester); return [r.name, f(w.run, 2), sg(w.error), `${f(sw.mean, 0)} / ${f(sw.max, 0)}`, f(e.run, 2), sg(e.error), `${f(se.mean, 0)} / ${f(se.max, 0)}`, f(r.boil.tThree, 2)]; }),
          ["evaluated measurements", withUncertainty(W298.measured, W298.u), "", "", withUncertainty(E298.measured, E298.u), "", "", BOIL_MEASURED.map((m) => f(m.T, 2)).join(" and ")],
          ["ideal pair, authorized", "one liquid", "", "", "one liquid", "", "", f(ESTER.ideal.tBoil, 2)],
        ]} />
      <Text size="sm">The pair of this chapter: water layer {f(X_RUN_298, 4)} in mole fraction against {f(X_MEASURED_298, 4)}, a difference of {f(X_RUN_298 - X_MEASURED_298, 4)}.  Its boiling pressure at {f(ESTER.boil.T, 2)} K is {kPa(ESTER.boil.pOrg)} kPa against {kPa(P_ATM, 3)}: {f(100 * pressureError(ESTER.boil.pOrg), 2)} %.  On this one mixture the group-contribution run with the modified table stays inside the tolerance for the water layer ({f(score(DORTMUND_ROWS.water).mean, 0)} % on average, {f(score(DORTMUND_ROWS.water).max, 0)} % at worst), and the one with the original table does not.  Three rows of one table rank nothing beyond this mixture.</Text>
    </Card>
  );
}

// ---- section 9 --------------------------------------------------------------------------------------------

function LadderCard(): JSX.Element {
  const i = ESTER.ideal, b = PAPERS.general, c = PAPERS.vapor, d = PREDICTED;
  const judged = [{ name: "the pair typed in the case", rows: PAIR_ROWS, boil: ESTER.boil }, { name: "no pair: the catalogue's prediction, by default", rows: PREDICTED_ROWS, boil: d.boil }];
  return (
    <Card id="ladder" title="Example 10. Five runs of one case"
      marks={<>{runMark(`the case with a typed pair, with no pair as written by default, with no pair and predictions forbidden, with a predictive model, and with the ideal pair authorized (${ESTER_RUN})`)}{refMark(SOLUBILITY)}{pageMark("mass fractions, relative errors, means and maxima over the nine temperatures")}{runMark("a pair found in the catalogue by its name", BUTANOL_CASE)}{refMark("where the published methods were trained: pages of the open preprints")}</>}>
      <Grid id="ladder" head={["what the case declares", "what the run does", "what it prints about the pair"]}
        rows={[
          ["two liquids with a record in the catalogue", "runs", "the record, by name"],
          ["two liquids without a record, as written by default", "runs on the pair of the engine's table of predicted pairs", `"${d.says}"  The method: "${d.method}".  Its source: ${d.source}.  "${d.warning}"`],
          ["two liquids without a record, predictions forbidden", `stops, exit code ${ESTER.stopped.exit}`, `the pair it could not find and ${ESTER.stopped.paths} ways out`],
          ["a pair typed in the case", "runs", `"${ESTER.announce}"`],
          ["a predictive model", "runs", "the name of the model"],
          ["the ideal pair, authorized with a reason", `runs; finds ${i.liquids === 1 ? "one liquid" : "two liquids"}`, `requested "${i.divergence.requested}", solved "${i.divergence.solved}"`],
        ]} />
      <Grid id="default" mark={judged[1]!.name} head={["run", "ester in the water layer at 298.15 K, mass %", "error, %", "over nine temperatures: mean / largest, %", "water in the ester layer at 298.15 K, mass %", "error, %", "over nine temperatures: mean / largest, %", "two layers boil at, K", `boiling pressure at ${f(d.boil.T, 2)} K, kPa`]}
        rows={[
          ...judged.map((r) => { const w = at298(r.rows.water), e = at298(r.rows.ester), sw = score(r.rows.water), se = score(r.rows.ester); return [r.name, f(w.run, 2), sg(w.error), `${f(sw.mean, 0)} / ${f(sw.max, 0)}`, f(e.run, 2), sg(e.error), `${f(se.mean, 0)} / ${f(se.max, 0)}`, f(r.boil.tThree, 2), kPa(r.boil.pOrg)]; }),
          ["evaluated measurements", withUncertainty(at298(PAIR_ROWS.water).measured, at298(PAIR_ROWS.water).u), "", "", withUncertainty(at298(PAIR_ROWS.ester).measured, at298(PAIR_ROWS.ester).u), "", "", BOIL_MEASURED.map((m) => f(m.T, 2)).join(" and "), kPa(P_ATM, 3)],
        ]} />
      <Text size="sm">The default run is the engine's own prediction, from a group-contribution method; the typed pair is the network's, in a converted form.  On the water layer the default is closer to the measurements; on the ester layer the typed pair is.  Neither keeps both layers inside the tolerance of section 2.</Text>
      <Grid id="scope" head={["published method", "where its measurements lie", "page"]}
        rows={[
          ["excess Gibbs energy, 2026", `95 % of the points between ${b.low_K} and ${b.high_K} K; strong electrolytes and polymers are outside`, String(b.pages.scope)],
          ["vapor pressure, 2025", `${c.low_K} to ${c.high_K} K; molecules of C, N, O, S, P and halogens, with at least one carbon and no charge`, String(c.pages.limits)],
          ["vapor pressure, 2025", `less accurate below ${c.lowPressure_kPa} kPa`, String(c.pages.low)],
        ]} />
      <Text size="sm">The first table is the engine today, and the second puts its default beside the typed pair.  The third says where a published prediction has measurements behind it.  Neither method prints a warning for a molecule that is unlike those it was trained on.</Text>
    </Card>
  );
}

// ---- the problems ---------------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const p2 = fromGE(0.6, 2.0, -0.5), [, s1, s2] = TRAIN_PATH, far = TRAIN_TOO_FAR, A = butanolPair("A"), R = butanolPair("record"), sA = pairScore(A), sR = pairScore(R);
  const last = fromGE(LAST.x1, LAST.N, 0), l2 = 1 - LAST.x1, bend = curvature(LAST.x1, LAST.N), far2 = layerOf(LAST_RANGE.high)!;
  const list: { id: string; name?: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: `The boiling pressure of the two layers of Example 1 climbs by ${f(SLOPE, 4)} per kelvin in ln P.  What error in the activity coefficients moves the boiling temperature by ${RULER.kelvin} K?  And what error in ln γ of the ester, dilute in water, moves a solubility of ${W298.measured} mass % by ${RULER.percent} %?`,
      a: <>{RULER.kelvin} K are {RULER.kelvin} × {f(SLOPE, 4)} = {f(RULER_AS.lnGammaFromKelvin, 4)} in ln P, a factor of {f(1 + RULER_AS.pressure, 3)}: {f(100 * RULER_AS.pressure, 0)} % in pressure, and the same {f(100 * RULER_AS.pressure, 0)} % in the activity coefficients, since the pressure is a sum of terms x γ P<sup>sat</sup>.
        The solubility is inversely proportional to γ, so {RULER.percent} % are ln {f(1 + RULER.percent / 100, 2)} = {f(RULER_AS.lnGammaFromPercent, 2)} in ln γ.  It does not matter that the solubility is {W298.measured} %: the error is relative.</> },
    { id: "p2", q: "N = a + b x₁ with a = 2.0 and b = −0.5.  At x₁ = 0.6, find the two ln γ, their slopes with x₁, and the Gibbs-Duhem sum.",
      a: <>N = 2.0 − 0.5 × 0.6 = {f(p2.N, 1)} and N′ = {f(p2.dN, 1)}.  ln γ₁ = 0.4² × ({f(p2.N, 1)} + 0.6 × ({f(p2.dN, 1)})) = 0.16 × {f(p2.N + 0.6 * p2.dN, 1)} = {f(p2.ln1, 3)}.  ln γ₂ = 0.6² × ({f(p2.N, 1)} − 0.4 × ({f(p2.dN, 1)})) = 0.36 × {f(p2.N - 0.4 * p2.dN, 1)} = {f(p2.ln2, 3)}.
        Slopes: −2 × 0.4 × {f(p2.N + 0.6 * p2.dN, 1)} + 0.16 × 2 × ({f(p2.dN, 1)}) = {f(p2.slope1, 2)}, and 2 × 0.6 × {f(p2.N - 0.4 * p2.dN, 1)} + 0.36 × 2 × ({f(p2.dN, 1)}) = {f(p2.slope2, 2)}.  Sum: 0.6 × ({f(p2.slope1, 2)}) + 0.4 × {f(p2.slope2, 2)} = {f(0.6 * p2.slope1, 3)} + {f(0.4 * p2.slope2, 3)} = {f(p2.duhem, 3)}.
        The slope of N is negative here and the sum is still zero.</> },
    { id: "p3", q: `Take the second step of Example 7, from a = ${f(s1!.a, 4)}, with the same learning rate.  Then go back to a = ${TRAIN.start.toFixed(1)} and take one step with a learning rate of 5.  What happens?`,
      a: <>Second step: the error is {f(s1!.error, 6)}, the slope of the loss 2 × ({f(s1!.error, 6)}) × {f(TRAIN_SLOPE, 2)} = {f(s1!.gradient, 5)}, and a = {f(s1!.a, 4)} − {TRAIN.step} × ({f(s1!.gradient, 5)}) = {f(s2!.a, 4)}.  The model now gives {f(s2!.model, 4)} against {TRAIN.target.toFixed(2)}.
        With a learning rate of 5: a = {TRAIN.start.toFixed(1)} − 5 × ({f(TRAIN_PATH[0]!.gradient, 4)}) = {f(far.a, 3)}.  The model gives {f(far.model, 3)}, the error is {sg(far.error, 3)} and the loss {f(far.loss, 4)}, larger than the {f(TRAIN_PATH[0]!.loss, 4)} of the start.  The step jumped over the bottom at {f(TRAIN_BEST, 4)} and landed higher on the other side.</> },
    { id: "p4", q: "From the table of Example 4: which pair for a decanter at 298 K, and which for the reboiler of a column that boils butanol-rich liquid?  What does each choice cost on the other duty?",
      a: <>For the decanter, the record: it keeps the butanol in the water layer within {f(sR.aq.mean, 0)} % on average, and gives {f(layersAt(R, 298.15).aq, 2)} mass % at 298.15 K.  On the boiling series it reads {f(sR.seriesMean, 1)} K high on average and {f(sR.seriesMax, 1)} K at worst, just inside the tolerance.
        For the reboiler, pair A: {f(sA.seriesMean, 2)} K on average.  In a decanter it would put {f(layersAt(A, 298.15).aq, 1)} mass % of butanol in the water layer, about a quarter of what is measured.  No row of the table is the best for both.  A design that has both duties needs either the five numbers and their {f(sR.seriesMean, 1)} K, or two pairs, each used only where it was fitted.</> },
    { id: "p5", name: "A last problem, with no formula given.", q: `A network of route B is asked about two other liquids at 298 K.  It answers with N = ${LAST.N} at every composition.  The feed of a planned decanter holds a mole fraction of ${LAST.x1} of the first liquid.  Will there be two layers, and what does the designer still have to know?`,
      a: <>
        <b>What can be computed.</b>  N is constant, so its slope is zero.  At x₁ = {LAST.x1}: ln γ₁ = {l2}² × {LAST.N} = {f(last.ln1, 3)} and ln γ₂ = {LAST.x1}² × {LAST.N} = {f(last.ln2, 3)}.  Both are positive: each molecule prefers its own kind.  That does not yet say that the liquids part.<br />
        The Gibbs energy of mixing says it.  Over RT it is x₁ ln x₁ + x₂ ln x₂ + x₁ x₂ N.  Where this curve bends downward, two liquids lie lower than one.  Its second derivative is 1/(x₁ x₂) − 2N.  At the feed it is {f(1 / (LAST.x1 * l2), 3)} − {2 * LAST.N} = {f(bend, 3)}, so the curve bends upward there.  The weakest place is the middle, x₁ = 0.5, where 1/(x₁ x₂) is smallest: 4 − 2N = {f(curvature(0.5, LAST.N), 0)}.  So N = {LAST.N} is exactly the limit.  Up to it there is one liquid at every composition.  Above it a liquid near the middle parts into two.
        <MixingFigure />
        <b>What had to be assumed.</b>  That N is exactly {LAST.N}.  For this form N is ln γ of either liquid at infinite dilution, and the {RULER.percent} % of section 2 are {f(RULER_AS.lnGammaFromPercent, 2)} in that logarithm.  A network as good as that tolerance leaves any N possible from {f(LAST_RANGE.low, 2)} to {f(LAST_RANGE.high, 2)}.  The answer changes inside that range, so this prediction cannot decide.<br />
        <b>What still has to be known.</b>  For N above {LAST.N}, the two compositions.  Each liquid must have the same activity in both layers, which for this symmetric curve is ln(x₂/x₁) = N (1 − 2 x₁), solved by trial.  At N = {f(LAST_RANGE.high, 2)} it gives {f(far2, 2)} and {f(1 - far2, 2)}.  A feed of {LAST.x1} lies outside them and is still one liquid.  The designer needs one measurement at the temperature of the decanter: shake the two liquids, and analyze the layers if there are any.  Then N at other temperatures, the molar masses to turn mole fractions into mass per cent, and the densities and viscosities of the layers, which decide whether the drops have time to settle.</> },
  ];
  return (
    <Card id="problems" title="Five problems, each with its solution" marks={<>{runMark("slope of the boiling pressure; scores of the pairs of 1-butanol and water", BUTANOL_CASE)}{pageMark("each solution shows its working")}</>}>
      {list.map((p, i) => (
        <Box key={p.id} data-problem={p.id}>
          <Text size="sm"><b>{i + 1}.{p.name ? ` ${p.name}` : ""}</b> {p.q}</Text>
          <details><summary style={SUMMARY}><Text span size="sm">Worked solution</Text></summary><Text component="div" size="sm" mt={4}>{p.a}</Text></details>
        </Box>
      ))}
    </Card>
  );
}

// ---- the chapter ----------------------------------------------------------------------------------------------

const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
  ({ id, title: NETWORKS_STEPS.find((s) => s.n === n)!.title, pieces: [bench(<PlaceStrip n={n} />), { kind: "step", n }, ...after, ...(BACK_TO_DECANTER[n] ? [bench(<BackToDecanter n={n} />)] : [])] });

export function NetworksInThermodynamicsTool(): JSX.Element {
  const u = at298(UNIFAC_ROWS.water), d = at298(DORTMUND_ROWS.water);
  const doc: LessonDoc = {
    form: "handbook",
    title: NETWORKS_TITLE,
    question: NETWORKS_OPENING,
    openingNumber: (
      <Text component="div" size="sm" data-opening-number="">
        The predicted pair puts {f(W298.run, 2)} mass % of ethyl acetate in the water layer at 298.15 K, where a critical evaluation of the measurements recommends {withUncertainty(W298.measured, W298.u)}: {f(W298.error, 0)} % too much, and {f(W.lowest, 0)} to {f(W.highest, 0)} % too much between 273 and 343 K.
        The same pair keeps the water in the ester layer within {f(E.max, 0)} % at every temperature, and the boiling temperature of the two layers within {f(Math.abs(BOIL[1]), 1)} K.  On the same case the two group-contribution models of the engine give {f(u.run, 2)} and {f(d.run, 2)} mass %.
        This is one pair of liquids, in a converted form of the network's answer; the network itself was not run here. {runMark(`the layers at 298.15 K and at eight other temperatures (${ESTER_RUN})`)}{refMark(SOLUBILITY)}{pageMark(`mass fractions with molar masses ${M.ethylAcetate} and ${M.water} g/mol; relative errors`)}
      </Text>
    ),
    steps: NETWORKS_STEPS, quiz: NETWORKS_QUIZ, limits: NETWORKS_LIMITS, predictions: [],
    blocks: [
      { id: "map", title: "The whole chain on one page", pieces: [bench(<MapBlock />)] },
      section("decanter", 1, bench(<DecanterCard />)),
      section("tolerance", 2, bench(<TwoKelvinCard />), bench(<FifteenPercentCard />)),
      section("ceiling", 3, bench(<CeilingCard />)),
      section("hinges", 4, bench(<HingesCard />)),
      section("inside", 5, bench(<InsideCard />)),
      section("training", 6, bench(<TrainingCard />)),
      section("molecule", 7, bench(<GraphCard />)),
      section("published", 8, bench(<PublishedCard />)),
      section("ladder", 9, bench(<LadderCard />)),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="networks-in-thermodynamics" doc={doc} />;
}

export default NetworksInThermodynamicsTool;
