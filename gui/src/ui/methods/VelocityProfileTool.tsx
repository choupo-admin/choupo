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
  VelocityProfileTool -- the chapter "Velocity profiles" (tool id
  `velocity-profile`; BACKLOG C1062), handbook form.

  WHAT IS THE ENGINE'S AND WHAT IS NOT.  Pressure drops, wall stress and shear
  rate, Reynolds number, friction factor and the clay's plug are native runs of
  the pipe unit, stored in velocityProfileTable.json.  The profiles are the
  recorder's integral of the wall stress and the flow curve, closed on the mean
  velocity and the plug of those runs (Example 5 shows the closure).  The rest is
  page arithmetic in velocityProfileFacts.ts.  The control chooses a recorded
  velocity; nothing is interpolated.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, SegmentedControl, Stack, Table, Text, Title } from "@mantine/core";

import {
  ASKED, BOOK, DODGE, FLUIDS, LINES, MU_WATER, NAME, NU_WATER, PROFILES, R, STOPPED, SMALL, SPEEDS, START, THREE, TUBE, YIELD,
  apparent, at, bar, climb, effective, f, flowOf, g, laminarDrop, meanOf, profileOf, rings, row, sig, wallLayer, wallStress, type LiquidId,
} from "./velocityProfileFacts.js";
import { ClimbFigure, CurvesFigure, FrictionFigure, PlugFigure, PressureFigure, ProfilesFigure, RingsFigure, StressFigure, WallFigure } from "./VelocityProfileFigures.js";
import { PROFILE_LIMITS, PROFILE_OPENING, PROFILE_QUIZ, PROFILE_STEPS, PROFILE_TITLE } from "./velocityProfileLesson.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const CASE = "steady/hydraulics/pipe05_herschelbulkley_clay_slurry";
const runMark = (note: string, c = CASE): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: c, commit: "stored results" }} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const refMark = (note: string): JSX.Element => <OriginMark of="reference" note={note} />;
const TUBE_NOTE = "the tube and the clay of pipe05, the polymer of pipe04; glycol and water run in copies of pipe01";

const MM = 1000 * TUBE.D, mpas = (v: number): string => sig(1000 * v, 3), ALL: readonly LiquidId[] = ["glycol", "polymer", "clay", "water"];
/** Wall stress of a run: the engine's where it is published, else from the pressure drop. */
const tauOf = (l: LiquidId, v = ASKED): number => row(l, v).tauW ?? wallStress(row(l, v).dP);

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
        <Table.Tbody>{rows.map((r) => <Table.Tr key={r.slice(0, 2).join()} data-row={r[0]}>{r.map((c, i) => <Table.Td key={head[i]}>{c}</Table.Td>)}</Table.Tr>)}</Table.Tbody>
      </Table>
    </Box>
  );
}
interface Speed { v: string; setV: (v: string) => void }
/** One velocity for the whole chapter, one of the recorded ones. */
const SpeedChoice = ({ v, setV }: Speed): JSX.Element => (
  <Box>
    <Text size="xs" c="dimmed">mean velocity, m/s</Text>
    <Box style={{ overflowX: "auto", maxWidth: "100%" }}><SegmentedControl size="xs" aria-label="mean velocity, m/s" value={v} data={[...SPEEDS]} onChange={setV} /></Box>
  </Box>
);

// ---- sections 1 to 3 -----------------------------------------------------------------------------------------

function PressureCard(): JSX.Element {
  const slope = (l: LiquidId, a: string, b: string): number => Math.log(row(l, b).dP / row(l, a).dP) / Math.log(Number(b) / Number(a));
  return (
    <Card id="pressure" title="Example 1. What the pump has to give" marks={<>{runMark(TUBE_NOTE)}{pageMark("ratios and slopes between two runs")}</>}>
      <PressureFigure />
      <Grid id="pressure" head={["liquid", "at 0.01 m/s, bar", "at 0.5 m/s, bar", "at 1 m/s, bar", "1 m/s over 0.5 m/s"]}
        rows={ALL.map((l) => [NAME[l], sig(bar(row(l, "0.01").dP), 3), sig(bar(row(l).dP), 3), sig(bar(row(l, "1").dP), 3), f(row(l, "1").dP / row(l).dP, 2)])} />
      <Text size="sm">At 0.5 m/s the tube carries {f(1000 * flowOf(0.5), 2)} L/s.  The polymer needs {f(row("polymer").dP / row("glycol").dP, 0)} times the pressure of the glycol, and the clay {f(row("clay").dP / row("glycol").dP, 0)} times.  At a very slow 0.01 m/s the glycol needs almost nothing, and the clay already needs {f(bar(row("clay", "0.01").dP), 1)} bar.</Text>
      <Text size="sm">Between 0.01 and 0.5 m/s the slope is {f(slope("glycol", "0.01", "0.5"), 2)} for the glycol and {f(slope("polymer", "0.01", "0.5"), 2)} for the polymer.  The clay is the odd one: a hundred times the flow, from 0.01 to 1 m/s, raises its pressure only {f(row("clay", "1").dP / row("clay", "0.01").dP, 2)} times.  The water has slope {f(slope("water", "0.01", "0.04"), 2)} up to 0.04 m/s and {f(slope("water", "0.5", "1"), 2)} between 0.5 and 1 m/s.</Text>
    </Card>
  );
}

function StressCard(): JSX.Element {
  const c = row("clay"), dP = Number(c.dP.toPrecision(4));
  return (
    <Card id="stress" title="Example 2. The stress at the wall and halfway" marks={<>{runMark("pressure drop and wall stress at 0.5 m/s")}{pageMark("pressure drop × diameter / (4 × length)")}</>}>
      <StressFigure />
      <Text size="sm">The clay at 0.5 m/s loses {f(bar(c.dP), 2)} bar, or {g(dP, 4)} Pa, over {TUBE.L} m.  The stress at the wall is {g(dP, 4)} × {TUBE.D}/(4 × {TUBE.L}) = {sig(wallStress(dP), 4)} Pa.  The simulator gives {sig(c.tauW!, 4)} Pa.  Halfway to the axis it is half of that, {sig(c.tauW! / 2, 3)} Pa.</Text>
      <Grid id="stress" head={["liquid at 0.5 m/s", "pressure drop, bar", "stress at the wall, Pa", "stress at half the radius, Pa"]} rows={THREE.map((l) => [NAME[l], sig(bar(row(l).dP), 3), sig(tauOf(l), 3), sig(tauOf(l) / 2, 3)])} />
      <Text size="sm">For a sense of size: one pascal is roughly the weight of a sheet of paper lying on a table, spread over its area.  The clay and the polymer pull on each square meter of the wall with the weight of about three kilograms.</Text>
    </Card>
  );
}

function CurvesCard({ v, setV }: Speed): JSX.Element {
  const rows = THREE.filter((l) => profileOf(l, v)).map((l) => { const p = profileOf(l, v)!; return [NAME[l], sig(p.rateW, 3), sig(p.tauW, 3), mpas(apparent(p))]; });
  const slow = PROFILES.polymer["0.01"]!, fast = PROFILES.polymer["1"]!, q = at("polymer");
  return (
    <Card id="curves" title="Example 3. The state at the wall" marks={<>{runMark("stress and shear rate at the wall of polymer and clay; pressure drop and viscosity of the glycol")}{refMark("flow curves of Examples 3.1 and 3.3 of Chhabra and Richardson")}{pageMark("stress over shear rate; for the glycol the wall stress from the pressure drop")}</>}>
      <SpeedChoice v={v} setV={setV} />
      <CurvesFigure v={v} />
      <Grid id="curves" head={[`liquid at ${v} m/s`, "shear rate at the wall, 1/s", "stress at the wall, Pa", "apparent viscosity there, mPa s"]} rows={rows} />
      <Text size="sm">At 0.5 m/s the polymer has {sig(q.tauW, 3)} Pa and {f(q.rateW, 0)} 1/s at the wall.  The quotient is {f(q.tauW / q.rateW, 3)} Pa s, or {mpas(apparent(q))} mPa s, some {f(apparent(q) / apparent(at("glycol")), 0)} times that of the glycol.  From 0.01 to 1 m/s it falls from {g(1000 * apparent(slow), 4)} to {mpas(apparent(fast))} mPa s.  It is the same solution at the same temperature.</Text>
    </Card>
  );
}

// ---- section 4 ------------------------------------------------------------------------------------------------

function RingsCard(): JSX.Element {
  const G = rings("glycol"), P = rings("polymer"), mm = (v: number): string => f(1000 * v, 1).replace(".0", ""), last = P[2]!;
  const text = (q: (typeof G)[number]): string => `${f(q.rate, 1)} × ${q.from === 0.01 ? "0.010" : "0.005"} = ${f(q.gain, 4)}`;
  return (
    <Card id="rings" title="Example 4. Three rings by hand" marks={<>{runMark("wall stress and shear rate at 0.5 m/s")}{pageMark("shear rate in the middle of each ring times its width; the exact values are the integral")}</>}>
      <RingsFigure />
      <Text size="sm">The radius is {f(1000 * R, 0)} mm.  Cut it into three rings with edges at 15 and 10 mm; the last one is the full core.  Take the glycol first.  Its shear rate at the wall is {f(at("glycol").rateW, 0)} 1/s and falls in a straight line to zero on the axis.  In the middle of the outer ring, at {mm(G[0]!.middle)} mm, it is {f(G[0]!.rate, 1)} 1/s.  Over a width of 0.005 m the liquid gains {text(G[0]!)} m/s.</Text>
      <Grid id="rings" head={["liquid", "ring, mm", "shear rate in the middle, 1/s", "velocity gained, m/s", "velocity at the inner edge, m/s", "exact, m/s"]}
        rows={[...G.map((q) => ["glycol", `${mm(q.from)} to ${mm(q.to)}`, sig(q.rate, 3), sig(q.gain, 4), sig(q.sum, 4), sig(q.exact, 4)]), ...P.map((q) => ["polymer", `${mm(q.from)} to ${mm(q.to)}`, sig(q.rate, 3), sig(q.gain, 4), sig(q.sum, 4), sig(q.exact, 4)])]} />
      <Text size="sm">The three sums of the glycol are the exact velocities.  That is no luck.  On a straight line the value in the middle is the average, so each block has the area under the line.</Text>
      <Text size="sm">The polymer has {f(at("polymer").rateW, 0)} 1/s at the wall.  With the flow index 0.5 the shear rate goes with the square of the stress, so in the middle of the outer ring it is {f(at("polymer").rateW, 0)} × 0.875² = {f(P[0]!.rate, 1)} 1/s.  Now the line is curved, and the blocks miss a little.  On the axis three rings give {f(last.sum, 3)} m/s and the exact value is {f(last.exact, 3)}, a gap of {f(100 * (1 - last.sum / last.exact), 0)} %.  Most of it comes from the wide core.</Text>
    </Card>
  );
}

function ProfilesCard({ v, setV }: Speed): JSX.Element {
  const rows = THREE.filter((l) => profileOf(l, v)).map((l) => { const p = profileOf(l, v)!, r = row(l, v); return [NAME[l], sig(meanOf(p), 4), sig(r.v, 4), sig(p.u[0]!, 4), r.plugU ? sig(r.plugU, 4) : "no plug", f(p.u[0]! / p.mean, 3)]; });
  return (
    <Card id="profiles" title="Example 5. Three profiles, and the check" marks={<>{runMark("mean velocity, wall stress and plug velocity")}{pageMark("the profile is the integral of the shear rate from the wall inward; its mean is taken over the cross-section")}</>}>
      <SpeedChoice v={v} setV={setV} />
      <ProfilesFigure v={v} />
      <Grid id="closure" head={["liquid", "mean of the drawn profile, m/s", "mean velocity in the simulator, m/s", "drawn profile on the axis, m/s", "plug velocity in the simulator, m/s", "axis over mean"]} rows={rows} />
      <Text size="sm">Are the drawn curves right?  Two numbers of the simulator test them, and neither was used to draw them.  The average of each profile over the cross-section must be the mean velocity, and the clay's velocity on the axis must be the velocity of its plug.  Both agree in every digit shown, at each velocity of the control.</Text>
      <Text size="sm">At 0.5 m/s the liquid on the axis moves at {f(at("glycol").u[0]!, 2)} m/s for the glycol, {f(at("polymer").u[0]!, 2)} for the polymer and {f(at("clay").u[0]!, 2)} for the clay.  From 0.01 to 2 m/s the clay's ratio of axis to mean climbs from {f(PROFILES.clay["0.01"]!.u[0]! / 0.01, 2)} to {f(PROFILES.clay["2"]!.u[0]! / 2, 2)}: slow clay moves almost as one block.</Text>
    </Card>
  );
}

// ---- sections 5 and 6 --------------------------------------------------------------------------------------------

function ThinningCard(): JSX.Element {
  const a = BOOK.narrow, b = BOOK.wide, d = 1000 * a.D, D = 1000 * b.D, kPa = (v: number): string => f(v / 1000, 1), fifth = (l: "glycol" | "polymer" | "clay"): string => f(100 * climb(at(l), 0.8), 0);
  return (
    <Card id="thinning" title="Example 6. A wider pipe for the polymer (Chhabra and Richardson, Example 3.1)"
      marks={<>{runMark("the case as shipped, 10 m of 25 mm pipe, and the same flow in 37 mm", "steady/hydraulics/pipe04_powerlaw_polymer_solution")}{refMark("the printed answers of the textbook")}{pageMark("powers of the diameter and of the flow; the velocity on the axis")}</>}>
      <ClimbFigure />
      <Text size="sm">In the outer fifth of the radius the glycol reaches {fifth("glycol")} % of the velocity it has in the middle, the polymer {fifth("polymer")} % and the clay {fifth("clay")} %.  The rest of the climb is spread over the other four fifths.</Text>
      <Text size="sm">Now a design.  The polymer solution flows at {sig(a.v, 3)} m/s through {f(a.L, 0)} m of {f(d, 0)} mm pipe.  The simulator gives a pressure drop of {kPa(a.dP)} kPa and the book prints 110.  On the axis the profile gives {f(a.centre, 2)} m/s, and the book 2.2.</Text>
      <Text size="sm">In a {f(D, 0)} mm pipe the same flow needs {kPa(b.dP)} kPa; the book prints 41.3.  By hand: the pressure drop goes with the diameter to the power −(3 × 0.5 + 1) = −2.5, and {kPa(a.dP)} × ({f(d, 0)}/{f(D, 0)})^2.5 = {kPa(a.dP * (a.D / b.D) ** 2.5)} kPa.  A Newtonian rule has the power −4.  It would promise {kPa(a.dP * (a.D / b.D) ** 4)} kPa, {f(100 * (1 - (a.dP * (a.D / b.D) ** 4) / b.dP), 0)} % too low, and the pump would be too small.</Text>
      <Text size="sm">Back in the long tube: from 0.5 to 1 m/s the pressure drop goes from {f(bar(row("polymer").dP), 2)} to {f(bar(row("polymer", "1").dP), 2)} bar.  The factor is 2^0.5 = {f(Math.SQRT2, 3)}.</Text>
    </Card>
  );
}

function PlugCard({ v, setV }: Speed): JSX.Element {
  const c = row("clay"), r = row("clay", v);
  return (
    <Card id="plug" title="Example 7. The plug of the clay (Chhabra and Richardson, Example 3.3)"
      marks={<>{runMark("wall stress, radius and velocity of the plug; at 0.5 m/s the case is as shipped")}{refMark("the printed answers of the textbook")}{pageMark("4 × yield stress × length / diameter")}</>}>
      <SpeedChoice v={v} setV={setV} />
      <PlugFigure v={v} />
      <Text size="sm">At {v} m/s the stress at the wall is {sig(r.tauW!, 4)} Pa.  The plug reaches out to {YIELD}/{sig(r.tauW!, 4)} = {f(r.yieldRatio!, 3)} of the radius, that is {f(1000 * r.plugR!, 1)} mm of {f(1000 * R, 0)}.  It moves at {sig(r.plugU!, 3)} m/s.</Text>
      <Text size="sm">The textbook works this tube at 0.5 m/s.  It prints a plug of 11.6 mm that moves at 0.62 m/s, a wall stress of 29.31 Pa and a pressure drop of 1.46 MPa.  The simulator gives {f(1000 * c.plugR!, 1)} mm, {f(c.plugU!, 2)} m/s, {f(c.tauW!, 2)} Pa and {f(c.dP / 1e6, 2)} MPa.  The gap is a rounding: the book finds the ratio by trial and stops at 0.58, and {YIELD}/0.58 = {f(YIELD / 0.58, 2)}.</Text>
      <Text size="sm">When does the clay start to move?  When the wall reaches {YIELD} Pa: 4 × {YIELD} × {TUBE.L}/{TUBE.D} = {g(START, 4)} Pa, or {f(bar(START), 1)} bar.  Eight bar are not enough.  At 0.5 m/s this threshold is {f(100 * START / c.dP, 0)} % of the pressure drop.</Text>
    </Card>
  );
}

// ---- sections 7 and 8 --------------------------------------------------------------------------------------------

function ViscosityCard(): JSX.Element {
  const rows = THREE.map((l) => { const p = at(l), r = row(l), e = effective(p.tauW, 0.5); return [NAME[l], f(FLUIDS[l].rho, 0), mpas(apparent(p)), mpas(e), g(r.Re, 4), sig(r.f, 3), f(r.f * r.Re, 2)]; });
  const p = at("polymer"), e = effective(p.tauW, 0.5), rho = FLUIDS.polymer.rho;
  return (
    <Card id="viscosity" title="Example 8. Two viscosities of one liquid" marks={<>{runMark("Reynolds number, friction factor, wall stress and shear rate at 0.5 m/s; one case with a turbulent method and two that stop")}{pageMark("effective and apparent viscosity")}</>}>
      <FrictionFigure />
      <Text size="sm">For the polymer at 0.5 m/s the effective viscosity is {sig(p.tauW, 4)} × {TUBE.D}/(8 × 0.5) = {f(e, 4)} Pa s, or {mpas(e)} mPa s.  The Reynolds number is {f(rho, 0)} × 0.5 × {TUBE.D}/{f(e, 4)} = {f((rho * 0.5 * TUBE.D) / e, 1)}, and 64/{f((rho * 0.5 * TUBE.D) / e, 1)} = {f(64 / ((rho * 0.5 * TUBE.D) / e), 3)}.  The simulator gives a friction factor of {f(row("polymer").f, 3)}.</Text>
      <Grid id="viscosity" head={["liquid at 0.5 m/s", "density, kg/m³", "apparent viscosity at the wall, mPa s", "effective viscosity, mPa s", "Re", "f", "f × Re"]} rows={rows} />
      <Text size="sm">For the glycol the two viscosities are one.  For the polymer they are {f(100 * (e / apparent(p) - 1), 0)} % apart, and for the clay the effective one is more than twice the other.</Text>
      <Text size="sm">Beyond the laminar limit the common line ends.  The clay at {f(STOPPED.clay4.v, 0)} m/s would have a Reynolds number of {f(STOPPED.clay4.Re, 0)}, and the simulator stops there.  Another polymer, in a pipe of 100 mm at {f(DODGE.v, 0)} m/s, reaches {g(DODGE.Re, 3)}.  The simulator stops there too, until the case names a method; with that of Dodge and Metzner it needs {f(bar(DODGE.dP), 2)} bar.</Text>
    </Card>
  );
}

function WallCard(): JSX.Element {
  const r = row("water", "1"), w = wallLayer(r), w2 = wallLayer(row("water", "2")), lam = laminarDrop(MU_WATER, 1), micro = (v: number): string => f(1e6 * v, 0), x = w.thickness / R, lamThere = 2 * (1 - (1 - x) ** 2);
  return (
    <Card id="wall" title="Example 9. Water at 1 m/s" marks={<>{runMark("pressure drops of water at 300 K", "steady/hydraulics/pipe01_water_line")}{refMark("the viscous sublayer ends at about 5 ν/u* (Absi 2009)")}{pageMark("laminar law, friction velocity and thickness; an estimate by hand")}</>}>
      <WallFigure />
      <Text size="sm">Water has {f(1000 * MU_WATER, 3)} mPa s here.  The laminar law would ask for 32 × {f(1000 * MU_WATER, 3)}·10⁻³ × {TUBE.L} × 1/{TUBE.D}² = {g(lam, 4)} Pa.  The run needs {g(r.dP, 4)} Pa, {f(r.dP / lam, 0)} times as much.  The stress at the wall is {g(r.dP, 4)} × {TUBE.D}/{4 * TUBE.L} = {f(w.tauW, 2)} Pa.</Text>
      <Text size="sm">The friction velocity is √({f(w.tauW, 2)}/{f(FLUIDS.water.rho, 0)}) = {f(w.uStar, 4)} m/s.  The kinematic viscosity is {f(1e7 * NU_WATER, 2)}·10⁻⁷ m²/s, so the viscous sublayer is about 5 × {f(1e7 * NU_WATER, 2)}·10⁻⁷/{f(w.uStar, 4)} m thick, or {micro(w.thickness)} micrometers.  That is about the thickness of a hair, and {f(100 * x, 1)} % of the radius.</Text>
      <Text size="sm">At the edge of this layer the water already moves at 5 × {f(w.uStar, 4)} = {f(w.edge, 2)} m/s, {f(100 * w.edge, 0)} % of the mean velocity.  In laminar flow it would have {f(100 * lamThere, 1)} % there.  This is what squeezing the climb into a thin layer means.</Text>
      <Text size="sm">At 2 m/s the layer is about {micro(w2.thickness)} micrometers thick, a little less than the bumps of the wall.  The estimate is rough, but it shows where the roughness begins to matter for this pipe.</Text>
    </Card>
  );
}

// ---- section 9 and the problems -------------------------------------------------------------------------------------

function SummaryCard(): JSX.Element {
  return (
    <Card id="summary" title="Example 10. The three answers side by side" marks={<>{runMark("pressure drops at 0.1, 0.2 and 0.5 m/s")}{pageMark("ratios")}</>}>
      <Grid id="summary" head={["liquid", "its flow curve", "bar at 0.5 m/s", "twice the flow costs", "axis over mean at 0.5 m/s"]}
        rows={[["ethylene glycol", "stress in proportion to shear rate"], ["polymer solution", "stress with the square root of the shear rate"], ["clay slurry", `nothing below ${YIELD} Pa, then thinning`]].map(([n, c], i) => {
          const l = THREE[i]!, a = row(l, "0.1").dP, b = row(l, "0.2").dP; return [n!, c!, f(bar(row(l).dP), 2), `${f(100 * (b / a - 1), 0)} % more`, f(at(l).u[0]! / 0.5, 2)];
        })} />
      <Text size="sm">The fourth column compares 0.1 with 0.2 m/s, where all three are laminar.</Text>
    </Card>
  );
}

function Problems(): JSX.Element {
  const s = SMALL, tauS = wallStress(s.dP, s.D, s.L), mu = FLUIDS.glycol.mu!, b1 = row("clay", "0.1"), b2 = row("clay", "0.2"), w = row("water", "2"), l2 = wallLayer(w), lam = laminarDrop(MU_WATER, 2), v1 = Number(s.v.toFixed(3));
  const list: { id: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: `Ethylene glycol (${f(FLUIDS.glycol.rho, 0)} kg/m³, ${f(1000 * mu, 2)} mPa s) flows at ${f(1000 * s.flow, 3)} L/s through ${f(s.L, 0)} m of tube with a bore of ${f(1000 * s.D, 0)} mm.  Find the pressure drop, the stress at the wall and the velocity on the axis.  Is the parabola allowed?`,
      a: <>The mean velocity is {f(1000 * s.flow, 3)}·10⁻³/(π × 0.025²/4) = {f(v1, 3)} m/s.  The Reynolds number is {f(FLUIDS.glycol.rho, 0)} × {f(v1, 3)} × 0.025/0.01699 = {f((1110 * v1 * 0.025) / 0.01699, 0)}, below 2300, so the flow is laminar.  The pressure drop is 32 × 0.01699 × {f(s.L, 0)} × {f(v1, 3)}/0.025² = {g((32 * 0.01699 * s.L * v1) / 0.025 ** 2, 3)} Pa; the simulator gives {g(s.dP, 4)}.  The stress at the wall is {g(s.dP, 4)} × 0.025/40 = {f(tauS, 2)} Pa.  On the axis the glycol moves at twice the mean, {f(2 * v1, 2)} m/s.</> },
    { id: "p2", q: `A colleague measured ${f(BOOK.narrow.dP / 1000, 0)} kPa for the polymer in the 25 mm pipe of Example 6 and reports “a viscosity of ${mpas(effective(BOOK.narrow.tauW, BOOK.narrow.v, 0.025))} mPa s”.  What is this number?  What does it predict for the 37 mm pipe at the same flow, and what happens there?`,
      a: <>It is the effective viscosity: {f(BOOK.narrow.tauW, 2)} × 0.025/(8 × {f(BOOK.narrow.v, 3)}) = {f(effective(BOOK.narrow.tauW, BOOK.narrow.v, 0.025), 4)} Pa s.  Kept fixed, it makes the pressure drop fall with the fourth power of the diameter, to {f((BOOK.narrow.dP / 1000) * (25 / 37) ** 4, 1)} kPa.  The run gives {f(BOOK.wide.dP / 1000, 1)} kPa.  In the wide pipe the shear rate at the wall falls from {f(BOOK.narrow.rateW, 0)} to {f(BOOK.wide.rateW, 0)} 1/s, the solution is thicker, and its effective viscosity there is {mpas(effective(BOOK.wide.tauW, BOOK.wide.v, 0.037))} mPa s.</> },
    { id: "p3", q: "The clay line has a pump that delivers 8 bar.  It is replaced by one that delivers 12 bar.  What flow does each one give?  Use the recorded runs.",
      a: <>The clay starts at {f(bar(START), 1)} bar, so 8 bar move nothing.  Twelve bar lie between the runs at 0.1 m/s ({f(bar(b1.dP), 2)} bar) and at 0.2 m/s ({f(bar(b2.dP), 2)} bar), so the flow is between {f(1000 * flowOf(0.1), 2)} and {f(1000 * flowOf(0.2), 2)} L/s, nearer to the first.  The plug fills between {f(b2.yieldRatio!, 2)} and {f(b1.yieldRatio!, 2)} of the radius.  Half as much pressure again turns nothing into a slow flow.</> },
    { id: "p4", q: `Water flows through the ${MM} mm tube at 2 m/s, and the pressure drop is ${f(bar(w.dP), 2)} bar.  Find the stress at the wall, the friction velocity, the thickness of the viscous sublayer, and how many times the laminar law is exceeded.`,
      a: <>The stress is {g(w.dP, 4)} × {TUBE.D}/{4 * TUBE.L} = {f(l2.tauW, 2)} Pa and the friction velocity √({f(l2.tauW, 2)}/{f(FLUIDS.water.rho, 0)}) = {f(l2.uStar, 3)} m/s.  The layer is 5 × {f(1e7 * NU_WATER, 2)}·10⁻⁷/{f(l2.uStar, 3)} m, about {f(1e6 * l2.thickness, 0)} micrometers.  The laminar law asks for twice the {f(laminarDrop(MU_WATER, 1), 0)} Pa of Example 9, {g(lam, 4)} Pa.  The run needs {f(w.dP / lam, 0)} times that.  The factor was {f(row("water", "1").dP / laminarDrop(MU_WATER, 1), 0)} at 1 m/s: it grows with the flow.</> },
  ];
  return (
    <Card id="problems" title="Four problems, each with its solution" marks={<>{runMark("runs of the four liquids")}{pageMark("each solution shows its working")}</>}>
      {list.map((p, i) => (
        <Box key={p.id} data-problem={p.id}>
          <Text size="sm"><b>{i + 1}.</b> {p.q}</Text>
          <details><summary style={{ cursor: "pointer" }}><Text span size="sm">Worked solution</Text></summary><Text size="sm" mt={4}>{p.a}</Text></details>
        </Box>
      ))}
    </Card>
  );
}

// ---- the chapter --------------------------------------------------------------------------------------------------------

const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
  ({ id, title: PROFILE_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function VelocityProfileTool(): JSX.Element {
  const [v, setV] = useState<string>(ASKED), speed: Speed = { v, setV }, runs = Object.values(LINES).reduce((s, l) => s + Object.keys(l).length, 0);
  const doc: LessonDoc = {
    form: "handbook",
    title: PROFILE_TITLE,
    question: PROFILE_OPENING,
    openingNumber: (
      <Text component="div" size="sm" data-opening-number="">
        The chapter answers with {runs} runs of one tube.  At a mean velocity of 0.5 m/s the liquid on the axis moves at {f(at("glycol").u[0]!, 2)} m/s if it is glycol, {f(at("polymer").u[0]!, 2)} if it is the polymer solution and {f(at("clay").u[0]!, 2)} if it is the clay, whose core slides as a solid plug. {runMark(TUBE_NOTE)}{pageMark("velocity on the axis from the wall stress and the flow curve")}
      </Text>
    ),
    steps: PROFILE_STEPS, quiz: PROFILE_QUIZ, limits: PROFILE_LIMITS, predictions: [],
    blocks: [
      section("pressure", 1, bench(<PressureCard />)),
      section("stress", 2, bench(<StressCard />)),
      section("curves", 3, bench(<CurvesCard {...speed} />)),
      section("rings", 4, bench(<RingsCard />)),
      section("profiles", 5, bench(<ProfilesCard {...speed} />)),
      section("thinning", 6, bench(<ThinningCard />)),
      section("plug", 7, bench(<PlugCard {...speed} />)),
      section("viscosity", 8, bench(<ViscosityCard />)),
      section("wall", 9, bench(<WallCard />)),
      section("summary", 10, bench(<SummaryCard />)),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="velocity-profile" doc={doc} />;
}

export default VelocityProfileTool;
