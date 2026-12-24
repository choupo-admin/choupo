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
  CondensingThroughAirTool -- the chapter `condensing-through-air` (BACKLOG
  C1062): why a little air spoils a condenser, how much depends on the gas film,
  and why the wet bulb is the same balance.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The condensation curves, the two
  condensers with pure steam, the vapor pressures, the diffusivity and the wet
  bulb are native runs.  The balance at the surface of the condensate has no unit
  in the engine: bin/curate/c1062_condensing_rows.py solves it with the engine's
  properties, and every card that uses it says so.  The two controls choose among
  recorded rows: the pressure in section 2, the gas film in section 4.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, SegmentedControl, Stack, Table, Text, Title } from "@mantine/core";

import {
  AIR, BALANCE, DIFF, FILMS, FILM_2, FILM_4, GAS, M_WATER, PLATE, PRESSURES, PURE, R, REFUSAL, VESSEL, WET, WET_BALANCE,
  airLeft, boilingAt, brought, cD, cell, condensedAt, cooled, dewPoint, e, estimateOff, f, g, meters, mm, pct, psat, refinedShift, tC, taken, vent, vesselOff, type FilmId, type PressureId,
} from "./condensingThroughAirFacts.js";
import { BundleFigure, CostFigure, CrossingFigure, CurveFigure, MeasuredFigure, ProfileFigure, PureFigure, TwoFilmsFigure, VentFigure } from "./CondensingThroughAirFigures.js";
import { CONDENSING_LIMITS, CONDENSING_OPENING, CONDENSING_QUIZ, CONDENSING_STEPS, CONDENSING_TITLE } from "./condensingThroughAirLesson.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const TUBE_CASE = "steady/heat/condenser02_surface_vacuum", BAR_CASE = "steady/heat/condenser01_film_nusselt", AIR_CASE = "steady/heat/condenser03_air_in_steam", CHART_CASE = "props/heat/psychro02_air_water";
const runMark = (note: string, run: string): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: run, commit: "stored results" }} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const declared = (note: string): JSX.Element => <OriginMark of="assumption" note={note} />;
const read = (note: string): JSX.Element => <OriginMark of="reference" note={note} />;
const BALANCE_NOTE = "the balance at the surface of the condensate, solved by the page and not by a unit of the engine", FILM_NOTE = "the thickness of the gas film";
const kW = (q: number, d = 1): string => f(q / 1000, d);
const sat = <>p<sub>sat</sub></>, yi = <>y<sub>i</sub></>;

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
  <Box style={{ overflowX: "auto", maxWidth: "100%" }}><SegmentedControl size="xs" aria-label={label} value={value} data={data} onChange={onChange} /></Box>;

// ---- section 1 ------------------------------------------------------------------------------------------

function PureCard(): JSX.Element {
  const p = PURE.vacuum, b = PURE.bar, four = (v: number): string => f(1e4 * v, 3), sum = p.R.coolant + p.R.wall + p.R.film;
  return (
    <Card id="pure" title="Example 1. Three resistances and no fourth"
      marks={<>{runMark("two condensers with pure steam, at 0.1 bar and at 1 bar", TUBE_CASE)}{pageMark("the resistances added and the temperatures between the layers")}</>}>
      <PureFigure />
      <Text size="sm">At 0.1 bar steam condenses at {tC(p.Tsat)} °C, and the cooling water has {tC(p.Tc, 0)} °C.  The resistances are {four(p.R.coolant)} for the cooling water, {four(p.R.wall)} for the wall and {four(p.R.film)} for the condensate, all in 10⁻⁴ m² K/W.  Their sum is {four(sum)}, so U = 1/({four(sum)} × 10⁻⁴) = {f(1 / sum, 0)} W/(m² K).  The flux is {f(p.U, 0)} × {f(p.Tsat - p.Tc, 1)} = {kW(p.q)} kW/m².</Text>
      <Text size="sm">Condensing a mole of this steam gives {kW(p.latent)} kJ.  The tube therefore swallows {f(p.q / p.latent, 2)} mol of steam per square meter and second.  At 1 bar the same tube, with cooling water of {tC(b.Tc, 0)} °C, has U = {f(b.U, 0)} W/(m² K) and takes {kW(b.q, 0)} kW/m², because the steam is at {tC(b.Tsat)} °C.</Text>
    </Card>
  );
}

// ---- section 2 ------------------------------------------------------------------------------------------

function CurveCard(): JSX.Element {
  const [p, setP] = useState<PressureId>("vacuum"), shares = [0, 0.5, 0.9, 0.98, 0.99], vac = p === "vacuum", T = vac ? 317 : 369, q = cooled(p, "0.01", T), Ts = PURE[p].Tsat, dew = dewPoint(PURE[p].P, 0.01), late = boilingAt((1 - airLeft(0.01, 0.99)) * PURE[p].P);
  return (
    <Card id="curve" title="Example 2. A hundred moles on the way to the vent"
      marks={<>{runMark("steam with four fractions of air, cooled to fifteen temperatures at each pressure", AIR_CASE)}{pageMark("moles counted, and the dew point from the vapor pressure")}</>}>
      <Choice label="pressure" value={p} onChange={(v) => setP(v as PressureId)} data={PRESSURES.map((o) => ({ value: o.id, label: o.name }))} />
      <CurveFigure p={p} />
      <Grid id="count" head={["steam condensed", "moles of steam left", "moles of air", "air in the vapor", "dew point, °C"]}
        rows={shares.map((s) => [`${pct(s)} %`, g(99 * (1 - s), 3), "1", `${pct(airLeft(0.01, s), s ? 0 : 1)} %`, tC(boilingAt((1 - airLeft(0.01, s)) * PURE[p].P))])} />
      <Text size="sm" data-curve="">Pure steam at {vac ? "0.1" : "1"} bar condenses at {tC(Ts, 2)} °C.  With 1 % of air the first drop forms at {tC(dew, 2)} °C, {f(Ts - dew, 1)} K lower.  Half of the steam is gone by {tC(boilingAt((1 - airLeft(0.01, 0.5)) * PURE[p].P))} °C.  To condense 99 % of it the vapor must be cooled to {tC(late)} °C, {f(Ts - late, 0)} K below pure steam.</Text>
      <Text size="sm">A check on one run.  At {tC(T, 1)} °C the vapor pressure is {f(psat(T) / 1000, vac ? 3 : 2)} kPa.  The vapor holds {sat}/(P − {sat}) = {f(psat(T) / (PURE[p].P - psat(T)), 2)} moles of steam per mole of air, and the share condensed is 1 − {f(psat(T) / (PURE[p].P - psat(T)), 2)} × 0.01/0.99 = {f(condensedAt(0.01, psat(T) / (PURE[p].P - psat(T))), 3)}.  The run gives {f(q.condensed, 3)}.</Text>
    </Card>
  );
}

// ---- section 3 ------------------------------------------------------------------------------------------

function ProfileCard(): JSX.Element {
  const c = cell("vacuum", "1", 0.01), D = DIFF.vacuum, N = (cD("vacuum") / 1e-3) * Math.log(c.yi / 0.01);
  return (
    <Card id="profile" title="Example 3. One millimeter in front of the tube"
      marks={<>{runMark("diffusivity and molar volume of water vapor in air", CHART_CASE)}{declared(`${FILM_NOTE}, 1 mm`)}{pageMark("the logarithm and the exponential between bulk and surface")}</>}>
      <ProfileFigure />
      <Text size="sm">At {tC(D.T, 0)} °C and 0.1 bar the diffusivity is {e(D.D)} m²/s, and a mole of gas fills {f(D.v, 4)} m³.  So c D = {e(D.D)}/{f(D.v, 4)} = {e(cD("vacuum"))} mol/(m s).  At 100 °C and 1 atm it is {e(cD("bar"))}, only {f(100 * (cD("bar") / cD("vacuum") - 1), 0)} % more.</Text>
      <Text size="sm">Section 4 will find {pct(c.yi, 1)} % of air at the surface.  With 1 % in the bulk, the flux of steam is {e(cD("vacuum"))}/10⁻³ × ln({pct(c.yi, 2)}/1) = {f(N, 2)} mol/(m² s).  That is {f(N * M_WATER, 0)} g of water on each square meter in every second.</Text>
      <Text size="sm">Halfway through the film the fraction is √(1 × {pct(c.yi, 1)}) = {pct(Math.sqrt(0.01 * c.yi), 1)} %, the geometric mean and not the arithmetic one.  The air crowds at the surface.</Text>
    </Card>
  );
}

// ---- section 4 ------------------------------------------------------------------------------------------

function CrossingCard(): JSX.Element {
  const [k, setK] = useState<FilmId>("1"), c = cell("vacuum", k, 0.01), left = taken("vacuum", c.Ti), right = brought("vacuum", k, 0.01, c.yi), p = PURE.vacuum;
  const one = cell("vacuum", "1", 0.01), hand = [313, 316, one.Ti].map((T, i) => { const y = 1 - psat(T) / p.P; return [["first trial", "second trial", "answer"][i]!, tC(T, 2), pct(y, 1), kW(taken("vacuum", T)), kW(brought("vacuum", "1", 0.01, y))]; });
  return (
    <Card id="crossing" title="Example 4. Find the temperature of the surface"
      marks={<>{runMark("the tube of Example 1 and the vapor pressure of water", TUBE_CASE)}{declared(`${FILM_NOTE}: four values`)}{pageMark(BALANCE_NOTE)}</>}>
      <Choice label="gas film" value={k} onChange={(v) => setK(v as FilmId)} data={FILMS.map((o) => ({ value: o, label: `${o} mm` }))} />
      <CrossingFigure film={k} />
      <Text size="sm" data-crossing="">Behind a film of {k} mm the surface settles at {tC(c.Ti)} °C, {f(p.Tsat - c.Ti, 1)} K below pure steam, with {pct(c.yi, 1)} % of air on it.  The tube takes {f(p.U, 0)} × ({tC(c.Ti, 2)} − {tC(p.Tc, 0)}) = {kW(left)} kW/m².  Diffusion brings {kW(p.latent, 2)} × {e(cD("vacuum"), 3)}/({e(meters(k), 0)}) × ln({pct(c.yi, 2)}/1) = {kW(right)} kW/m².  This is {pct(c.ratio)} % of the flux with pure steam.</Text>
      <Text size="sm">By hand the answer comes from trials.  For the film of 1 mm:</Text>
      <Grid id="trials" head={["step", "surface, °C", "air at the surface, %", "tube takes, kW/m²", "diffusion brings, kW/m²"]} rows={hand} mark="answer" />
      <Text size="sm">In the first trial diffusion brings more than the tube can take, so the surface gets warmer.  The second trial still brings too much.  The two sides meet at {tC(one.Ti)} °C.</Text>
      <Text size="sm">The film condenser of the engine stops when the feed holds air.  Its words: “{REFUSAL}”.</Text>
    </Card>
  );
}

// ---- section 5 ------------------------------------------------------------------------------------------

function CostCard(): JSX.Element {
  const lost = (p: PressureId, k: FilmId): string => pct(1 - cell(p, k, 0.01).ratio, k === "0.3" ? 1 : 0), s = (p: PressureId, k: FilmId) => BALANCE[p].spread[k], shift = (p: PressureId, k: FilmId): string => pct(BALANCE[p].refined[k][3]!, 0);
  return (
    <Card id="cost" title="Example 5. The same one per cent, eight answers"
      marks={<>{runMark("the tubes of Example 1 at 0.1 bar and at 1 bar", BAR_CASE)}{declared(FILM_NOTE)}{pageMark(BALANCE_NOTE)}{read("uncertainty of the diffusivity from Marrero and Mason (1972)")}</>}>
      <CostFigure />
      <Grid id="cost" head={["gas film", "surface at 0.1 bar, °C", "flux lost at 0.1 bar, %", "surface at 1 bar, °C", "flux lost at 1 bar, %"]}
        rows={FILMS.map((k) => [`${k} mm`, tC(cell("vacuum", k, 0.01).Ti), lost("vacuum", k), tC(cell("bar", k, 0.01).Ti), lost("bar", k)])} />
      <Text size="sm">What are these numbers worth?  The diffusivity is an estimate.  Beside the values that Marrero and Mason recommend for water vapor in air it is {f(-estimateOff("vacuum"), 0)} % low at 45 °C and {f(-estimateOff("bar"), 0)} % low at 100 °C, and they give their own values an uncertainty of 5 to 10 %.  The table shows what 10 % less or more does to the flux, and what happens when the three things left out of the balance are put back.</Text>
      <Grid id="spread" head={["gas film, pressure", "flux, % of pure steam", "D 10 % lower", "D 10 % higher", "with the things left out"]}
        rows={(["vacuum", "bar"] as const).flatMap((p) => (["1", "3", "10"] as const).map((k) => [`${k} mm, ${p === "vacuum" ? "0.1" : "1"} bar`, pct(cell(p, k, 0.01).ratio), pct(s(p, k).low), pct(s(p, k).high), shift(p, k)]))} />
      <Text size="sm">Ten per cent of the diffusivity moves the flux by at most five points of a hundred.  The things left out move it by at most {f(refinedShift("vacuum"), 0)} points at 0.1 bar and {f(refinedShift("bar"), 0)} at 1 bar, always upward.  The choice of the film moves it by seventy.</Text>
    </Card>
  );
}

// ---- section 6 ------------------------------------------------------------------------------------------

function MeasuredCard(): JSX.Element {
  const r = VESSEL[0]!, slow = PLATE.find((q) => q.u === 1)!, fast = PLATE.find((q) => q.u === 3)!;
  return (
    <Card id="measured" title="Example 6. Eight measured fluxes, turned into films"
      marks={<>{read("Hwang, Bang and Jerng (2023), Tables 1 and 2, points read from their Figures 4 and 5")}{runMark("vapor pressure, latent heat and diffusivity", CHART_CASE)}{pageMark("the balance solved for the thickness of the film")}</>}>
      <MeasuredFigure />
      <Text size="sm">Take the first point: {f(r.P, 2)} bar, vapor at {tC(r.Tb)} °C, wall at {tC(r.Tw)} °C, and {pct(r.y, 1)} % of air by moles.  The measured coefficient is {f(r.h, 0)} W/(m² K), so the flux is {f(r.h, 0)} × {f(r.Tb - r.Tw, 1)} = {kW(r.q)} kW/m².  At {tC(r.Tw)} °C the vapor pressure is {f(psat(r.Tw) / 1000, 1)} kPa, which leaves {pct(r.yi, 1)} % of air at the surface.</Text>
      <Text size="sm">The film is δ = λ c D ln({yi}/y<sub>b</sub>)/q = {kW(r.latent)} × 10³ × {e(r.cD)} × ln({pct(r.yi, 1)}/{pct(r.y, 1)})/({kW(r.q)} × 10³) = {e(r.delta)} m, or {mm(r.delta)} mm.</Text>
      <Grid id="measured" head={["experiment", "air, % by moles", "measured flux, kW/m²", "film, mm", "one film for the pressure, W/(m² K)", "measured, W/(m² K)"]}
        rows={[...VESSEL.map((q) => [`vessel, ${f(q.P, 2)} bar, ${pct(q.y)} %`, pct(q.y), kW(q.q), mm(q.delta), f(q.predicted, 0), f(q.h, 0)]), ...PLATE.map((q) => [`plate, ${f(q.u, 0)} m/s`, pct(q.y), kW(q.q), mm(q.delta), "–", "–"])]} />
      <Text size="sm">One film of {mm(FILM_2)} mm at 2 bar and one of {mm(FILM_4)} mm at 4 bar return the six coefficients within {pct(vesselOff, 1)} %.  Between the two pressures the film shrinks by a factor of {f(FILM_2 / FILM_4, 2)}.  A turbulent gas that moves by its own weight should give the density ratio to the power 2/3, which is {f(2 ** (2 / 3), 2)}.  Along the plate three times the speed makes the film {f(slow.delta / fast.delta, 1)} times thinner.</Text>
      <Text size="sm">The balance counts all of the measured heat as latent.  The gas also cools, and through such a film this adds {pct(Math.min(...VESSEL.map((q) => q.sensible)))} to {pct(Math.max(...PLATE.map((q) => q.sensible)))} % to the flux, so the true films are a little thicker.</Text>
    </Card>
  );
}

// ---- section 7 ------------------------------------------------------------------------------------------

function BundleCard(): JSX.Element {
  const b = BALANCE.vacuum.bundle, at = (s: number, k: FilmId): number => b.ratio[k][b.share.indexOf(s)]!, rows = [0, 0.7, 0.9, 0.96, 0.99];
  return (
    <Card id="bundle" title="Example 7. From the first row to the last"
      marks={<>{declared("one film along the whole way for each curve, and 1 % of air at the inlet")}{pageMark(`moles counted as in Example 2, then ${BALANCE_NOTE}`)}</>}>
      <BundleFigure />
      <Grid id="bundle" head={["steam condensed", "air in the vapor", "flux behind 0.3 mm, % of pure", "behind 1 mm", "behind 3 mm"]} rows={rows.map((s) => [`${pct(s)} %`, `${pct(airLeft(0.01, s))} %`, pct(at(s, "0.3")), pct(at(s, "1")), pct(at(s, "3"))])} />
      <Text size="sm">Suppose the film grows from 0.3 mm at the inlet to 3 mm where 96 % of the steam has gone.  The local flux then falls from {pct(at(0, "0.3"))} to {pct(at(0.96, "3"))} % of the pure value.  The air alone, behind the first film, would have brought it to {pct(at(0.96, "0.3"))} %.</Text>
    </Card>
  );
}

// ---- section 8 ------------------------------------------------------------------------------------------

function WetCard(): JSX.Element {
  const w = WET_BALANCE, k = GAS.room.k, off = 100 * Math.abs(w.vapor / w.heat - 1);
  return (
    <Card id="wet" title="Example 8. The wet sock at 30 °C"
      marks={<>{runMark("state point, wet bulb and Lewis number of moist air at 1 atm", CHART_CASE)}{pageMark("the two sides of the balance, each multiplied by the film thickness")}</>}>
      <TwoFilmsFigure />
      <Grid id="two-films" head={["", "condenser", "wet bulb"]} rows={[
        ["the steam goes", "to the surface", "away from the surface"], ["the heat goes", "through the tube", "through the gas film"], ["what piles up at the surface", "air", "vapor"], ["the surface is", "colder than the dew point of the vapor", "colder than the air"], ["a thicker gas film", "costs flux", "changes almost nothing in the temperature"]]} />
      <Text size="sm">Air at {f(WET.T, 0)} °C and {f(WET.RH, 0)} % relative humidity has {f(100 * w.yg, 2)} % of water by moles.  The simulator gives a wet bulb of {f(WET.wetBulb, 2)} °C, where the air at the surface holds {f(100 * w.yw, 2)} %.  Now multiply both sides of the balance by δ, and the film is gone.</Text>
      <Text size="sm">Heat: k (T<sub>g</sub> − T<sub>i</sub>)/Le<sup>1/3</sup> = {f(k, 4)} × {f(WET.T - WET.wetBulb, 2)}/{f(WET.Lewis, 3)}<sup>1/3</sup> = {f(w.heat, 3)} W/m.  Vapor: λ c D times the logarithm = {f(w.latent / 1000, 1)} × 10³ × {e(cD("room"))} × {f(w.log, 5)} = {f(w.vapor, 3)} W/m.  The two agree within {f(off, 0)} %.  They are not the same calculation: the chart works with kilograms of water per kilogram of dry air, the film with a logarithm of mole fractions.</Text>
      <Text size="sm">If heat and vapor diffused equally fast, the wet bulb would sit at the adiabatic saturation temperature, {f(WET.adiabatic, 2)} °C.  The Lewis number of {f(WET.Lewis, 2)} lowers it by {f(WET.adiabatic - WET.wetBulb, 2)} K.</Text>
    </Card>
  );
}

// ---- section 9 ------------------------------------------------------------------------------------------

function VentCard(): JSX.Element {
  const Ts = [318, 312, 303, 300, 293], hot = vent(318), cold = vent(300);
  return (
    <Card id="vent" title="Example 9. The same air at five temperatures"
      marks={<>{runMark("steam with 1 % of air at 0.1 bar, 100 kg/s", AIR_CASE)}{pageMark("moles, and the volume from the ideal gas")}</>}>
      <VentFigure />
      <Grid id="vent" head={["vent, °C", "moles of steam per mole of air", "vent, mol/s", "volume, m³/s", "steam lost, kg/s"]} rows={Ts.map((T) => { const v = vent(T); return [tC(T), g(v.r, 3), f(v.moles, 0), g(v.volume, 3), g(v.steam, 3)]; })} />
      <Text size="sm">The air is {f(AIR, 1)} mol/s in every row.  At {tC(300)} °C it takes {f(cold.r, 3)} moles of steam along for each of its own, so {f(AIR, 1)} × {f(1 + cold.r, 3)} = {f(cold.moles, 1)} mol/s leave.  The volume is {f(cold.moles, 1)} × {f(R, 3)} × 300/10⁴ = {f(cold.volume, 1)} m³/s.  At {tC(318)} °C it would be {f(hot.volume, 0)} m³/s, {f(hot.volume / cold.volume, 0)} times more.</Text>
      <Text size="sm">Such volumes belong to an exaggerated leak.  A leak a hundred times smaller has a vent a hundred times smaller, and the ratio between two rows stays.  The second and the last column show the same digits because {f(AIR, 1)} mol of steam weigh 1.00 kg.</Text>
    </Card>
  );
}

// ---- the problems --------------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const P = 1e4, r95 = (0.05 * 98) / 2, p95 = (P * r95) / (1 + r95), T95 = boilingAt(p95), near = cooled("vacuum", "0.02", 312), c = cell("vacuum", "3", 0.01), a = vent(308), b = vent(300), p = PURE.vacuum, still = VESSEL[1]!;
  const list: { id: string; q: React.ReactNode; a: React.ReactNode }[] = [
    { id: "p1", q: "Steam with 2 % of air by moles enters a condenser at 0.1 bar.  At which temperature does the first drop form?  At which temperature is 95 % of the steam liquid?",
      a: <>The first drop needs {sat} = 0.98 × 10 = 9.8 kPa, which is {tC(dewPoint(P, 0.02), 1)} °C.  Of 98 moles of steam 5 % are left, {f(0.05 * 98, 1)} moles beside 2 moles of air, or {f(r95, 2)} per mole.  Then {sat} = 10 × {f(r95, 2)}/{f(1 + r95, 2)} = {f(p95 / 1000, 2)} kPa, which is {tC(T95, 1)} °C.  A run at {tC(312, 1)} °C gives {pct(near.condensed, 1)} % condensed.</> },
    { id: "p2", q: `The gas film on the tube of Example 1 is 3 mm thick and the vapor holds 1 % of air at 0.1 bar.  Show that a surface at ${tC(c.Ti)} °C satisfies the balance.  Which part of the difference of temperature is left for the tube?`,
      a: <>At {tC(c.Ti)} °C {sat} is {f(psat(c.Ti) / 1000, 2)} kPa, so {yi} = {f(c.yi, 3)}.  Diffusion brings {kW(p.latent, 2)} × {e(cD("vacuum"), 3)}/0.003 × ln({pct(c.yi, 1)}/1) = {kW(brought("vacuum", "3", 0.01, c.yi))} kW/m².  The tube takes {f(p.U, 0)} × {f(c.Ti - p.Tc, 2)} = {kW(taken("vacuum", c.Ti))} kW/m².  The two agree.  Of the {f(p.Tsat - p.Tc, 1)} K between steam and cooling water {f(c.Ti - p.Tc, 1)} K are left for the tube, {pct(c.ratio)} %.  The gas film has taken the rest.</> },
    { id: "p3", q: `The cold corner of Example 9 loses part of its cooling water, and the vent leaves at 35 °C (308 K) in place of 27 °C (300 K).  How do its volume and the steam it takes change?`,
      a: <>At 308 K there are {f(a.r, 2)} moles of steam per mole of air, so the vent is {f(AIR, 1)} × {f(1 + a.r, 2)} = {f(a.moles, 0)} mol/s, or {f(a.volume, 1)} m³/s.  At 300 K it was {f(b.volume, 1)} m³/s.  The pump must take in {pct(a.volume / b.volume - 1)} % more, and the steam lost grows from {f(b.steam, 2)} to {f(a.steam, 2)} kg/s.  If the pump cannot follow, air stays behind.</> },
    { id: "p4", q: `A cold tube stands in a vessel at ${f(still.P, 2)} bar with ${pct(still.y, 1)} % of air by moles.  The vapor is at ${tC(still.Tb)} °C and the wall at ${tC(still.Tw)} °C.  Another point at this pressure gave a film of ${mm(VESSEL[0]!.delta)} mm.  Predict the heat-transfer coefficient, with c D = ${e(still.cD)} mol/(m s) and λ = ${kW(still.latent)} kJ/mol, and compare it with the measured ${f(still.h, 0)} W/(m² K).`,
      a: (() => { const d = VESSEL[0]!.delta, q = (still.latent * still.cD * Math.log(still.yi / still.y)) / d, h = q / (still.Tb - still.Tw); return <>At the wall {sat} = {f(psat(still.Tw) / 1000, 1)} kPa, so the air fraction there is 1 − {f(psat(still.Tw) / 1000, 1)}/{f(100 * still.P, 0)} = {f(still.yi, 3)}.  The flux is {kW(still.latent)} × 10³ × {e(still.cD)}/({e(d)}) × ln({f(still.yi, 3)}/{f(still.y, 3)}) = {kW(q)} kW/m².  Over {f(still.Tb - still.Tw, 1)} K this is {f(h, 0)} W/(m² K), {f(100 * (1 - h / still.h), 0)} % below the measured value.  The first point had {pct(VESSEL[0]!.y)} % of air and a coefficient of {f(VESSEL[0]!.h, 0)}; the logarithm carries almost all of the difference.</>; })() },
  ];
  return (
    <Card id="problems" title="Four problems, each with its solution" marks={<>{runMark("vapor pressures and the recorded runs of the examples", AIR_CASE)}{read("the measured point of the fourth problem")}{pageMark("each solution shows its working")}</>}>
      {list.map((q, i) => (
        <Box key={q.id} data-problem={q.id}>
          <Text size="sm"><b>{i + 1}.</b> {q.q}</Text>
          <details><summary style={{ cursor: "pointer" }}><Text span size="sm">Worked solution</Text></summary><Text size="sm" mt={4}>{q.a}</Text></details>
        </Box>
      ))}
    </Card>
  );
}

// ---- the chapter ----------------------------------------------------------------------------------------------

const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
  ({ id, title: CONDENSING_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function CondensingThroughAirTool(): JSX.Element {
  const lost = (k: FilmId, d = 0): string => pct(1 - cell("vacuum", k, 0.01).ratio, d);
  const doc: LessonDoc = {
    form: "handbook",
    title: CONDENSING_TITLE,
    question: CONDENSING_OPENING,
    openingNumber: (
      <Text component="div" size="sm" data-opening-number="">
        One per cent of air lowers the dew point of steam at 0.1 bar by {f(PURE.vacuum.Tsat - cell("vacuum", "1", 0.01).Tdew, 1)} K.  On a tube it costs {lost("0.3", 1)} % of the heat flux behind a gas film of 0.3 mm and {lost("10")} % behind one of 10 mm.  The chapter explains both numbers. {runMark("steam and tube at 0.1 bar", TUBE_CASE)}{declared(FILM_NOTE)}{pageMark(BALANCE_NOTE)}
      </Text>
    ),
    steps: CONDENSING_STEPS, quiz: CONDENSING_QUIZ, limits: CONDENSING_LIMITS, predictions: [],
    blocks: [
      section("pure-steam", 1, bench(<PureCard />)),
      section("air-stays", 2, bench(<CurveCard />)),
      section("at-the-tube", 3, bench(<ProfileCard />)),
      section("two-fluxes", 4, bench(<CrossingCard />)),
      section("cost", 5, bench(<CostCard />)),
      section("measured", 6, bench(<MeasuredCard />)),
      section("bundle", 7, bench(<BundleCard />)),
      section("wet-bulb", 8, bench(<WetCard />)),
      section("vent", 9, bench(<VentCard />)),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="condensing-through-air" doc={doc} />;
}

export default CondensingThroughAirTool;
