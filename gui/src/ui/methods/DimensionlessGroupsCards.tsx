/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/


/*---------------------------------------------------------------------------*\
  The cards of the chapter "Dimensionless groups" that give each group a number
  (BACKLOG C721, slices G4 and G5): the fluids, one tube, the property groups with
  the two choices of the reader (fluid and temperature), convection against
  diffusion, film coefficients, reaction against transport, and five problems.

  A number is a row of the recording or a row of PAGE_ARITHMETIC
  (dimensionlessGroupsFacts.ts); a scale is a row of DECLARED.  The choices pick a
  recorded row and compute nothing.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Group, SegmentedControl, Slider, Stack, Table, Text, Title } from "@mantine/core";

import {
  ABOVE, AIR, BELOW, BENCH, DECLARED, FLUID_IDS, FLUID_NAME, FLUID_ROWS, GLYCOL, HOT_GLYCOL, HOT_OIL, HOT_WATER, OIL, OXYGEN_IN_WATER, UNITS, VAPOR_IN_AIR, WATER, WIDE_TUBE, WITNESS,
  nearest, pa, s, scan, scanAt, type FluidId,
} from "./dimensionlessGroupsFacts.js";
import { NusseltFigure, PrandtlFigure } from "./DimensionlessGroupsValueFigures.js";
import { ConceptLink } from "./ConceptLink.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const runMark = (of: string, note: string): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: of, commit: "stored results" }} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const declared = (note: string): JSX.Element => <OriginMark of="assumption" note={note} />;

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
const SHORT: Readonly<Record<FluidId, string>> = { air: "air", water: "water", oil: "n-hexadecane", glycol: "ethylene glycol" };
const TUBE = `${DECLARED.diameterMm} mm tube at ${DECLARED.velocity} m/s`;
/** Micro, milli, kilo and per cent: units of the page, not physics. */
const micro = (v: number, n = 3): string => s(v * 1e6, n), milli = (v: number, n = 3): string => s(v * 1e3, n), kilo = (v: number, n = 3): string => s(v / 1e3, n), pct = (v: number): string => `${s(100 * v, 3)} %`;
const UNREVIEWED = "ethylene glycol and n-hexadecane rest on records whose review is not finished";

// ---- section 1: the fluids ------------------------------------------------------------------------------
export function FluidsCard(): JSX.Element {
  return (
    <Card id="fluids" title="Four fluids, two temperatures"
      marks={<>{runMark(WITNESS, `the properties and the two diffusivities of each fluid at 1 bar; ${UNREVIEWED}`)}{pageMark("the ratios between two rows")}</>}>
      <Grid id="fluids" head={["fluid", "viscosity, mPa s", "density, kg/m³", "momentum: kinematic viscosity, mm²/s", "conductivity, W/(m K)", "heat capacity, kJ/(kg K)", "heat: thermal diffusivity, mm²/s"]}
        rows={FLUID_ROWS.map((r) => [`${SHORT[r.id]}, ${r.tC} °C`, milli(r.mu), s(r.rho, 4), micro(r.nu), s(r.k), kilo(r.cp), micro(r.alpha)])} />
      <Text size="sm"><b>By hand, water at 25 °C.</b>  The viscosity over the density: {s(WATER.mu, 4)} Pa s / {s(WATER.rho, 4)} kg/m³ = {micro(WATER.nu)} mm²/s.
        The conductivity over density times heat capacity: {s(WATER.k, 4)} / ({s(WATER.rho, 4)} × {s(WATER.cp, 4)}) = {micro(WATER.alpha)} mm²/s.  In this water, momentum spreads faster than heat.</Text>
      <Text size="sm"><b>Water against air.</b>  Water is {s(pa("muWaterOverAir"), 2)} times as viscous as air.  Yet air spreads momentum {s(pa("nuAirOverWater"), 3)} times as fast, because it is {s(pa("rhoWaterOverAir"), 3)} times less dense and there is little mass to slow down.
        When you compare two flows, read the kinematic viscosity, and not the viscosity alone.</Text>
      <Text size="sm"><b>Hot against cold.</b>  From 25 to 80 °C the kinematic viscosity of ethylene glycol falls {s(pa("nuGlycolFall"), 3)} times.  Its thermal diffusivity falls only {s(pa("alphaGlycolFall"), 3)} times.  In a liquid, heating changes the spread of momentum much and the spread of heat little.</Text>
    </Card>
  );
}

// ---- section 2: one tube --------------------------------------------------------------------------------
export function TubeCard(): JSX.Element {
  const cell = (cold: { Re: number }, hot?: { Re: number }): string[] => [s(cold.Re, 3), hot ? s(hot.Re, 3) : "—"];
  return (
    <Card id="tube" title="One tube, four fluids"
      marks={<>{runMark(WITNESS, "the Reynolds number of each fluid at the declared velocity and length")}{declared(`one ${TUBE} for every fluid`)}{pageMark("ratio of two Reynolds numbers")}</>}>
      <Grid id="tube" head={["fluid in the tube", "Reynolds number at 25 °C", "Reynolds number at 80 °C"]}
        rows={[["air", ...cell(AIR)], ["water", ...cell(WATER, HOT_WATER)], ["n-hexadecane", ...cell(OIL, HOT_OIL)], ["ethylene glycol", ...cell(GLYCOL, HOT_GLYCOL)]]} />
      <Text size="sm"><b>By hand, water at 25 °C.</b>  {DECLARED.velocity} m/s × 0.025 m / {(WATER.nu * 1e6).toFixed(4)} × 10<sup style={{ lineHeight: 0 }}>−6</sup> m²/s = {s(WATER.Re, 3)}.</Text>
      <Text size="sm">Velocity and diameter are the same in every row, so the fluid alone makes the difference.  Air reaches {s(AIR.Re, 3)} and warm water {s(HOT_WATER.Re, 3)}.
        Now look at water alone.  Heating it from 25 to 80 °C multiplies the group by {s(pa("reWaterRise"), 3)}, with the pump and the pipe untouched.  The cold flow is below {DECLARED.laminarEnd}, where the flow in a pipe is laminar.
        The hot flow is between {DECLARED.laminarEnd} and {DECLARED.bandEnd}, where the Reynolds number does not decide: an inlet, a bend or a vibration can tip the flow either way.</Text>
    </Card>
  );
}

// ---- section 3: the property groups ---------------------------------------------------------------------
export function PropertyGroupsCard(): JSX.Element {
  const [id, setId] = useState<FluidId>("water"), [tC, setT] = useState<number>(25);
  const rows = scan(id), at = scanAt(id, tC), lo = rows[0]!.tC, hi = rows[rows.length - 1]!.tC;
  const choose = (v: string): void => { setId(v as FluidId); setT((t) => nearest(v as FluidId, t)); };
  return (
    <Card id="prandtl" title="Choose a fluid, then heat it"
      marks={<>{runMark(WITNESS, `four scans, one state each 5 °C at 1 bar; ${UNREVIEWED}`)}{pageMark("ratio of two Prandtl numbers")}</>}>
      <Group gap="md" align="flex-end">
        <SegmentedControl size="xs" value={id} onChange={choose} data={FLUID_IDS.map((f) => ({ value: f, label: SHORT[f] }))} aria-label="fluid" style={{ flexWrap: "wrap" }} />
        <Box style={{ flex: "1 1 220px", minWidth: 200 }}>
          <Text size="xs">temperature: {tC} °C</Text>
          <Slider size="sm" min={lo} max={hi} step={5} value={tC} onChange={setT} label={(v) => `${v} °C`} aria-label="temperature" />
        </Box>
      </Group>
      <PrandtlFigure id={id} tC={tC} />
      <Text size="sm" data-reading=""><b>{FLUID_NAME[id]}, {tC} °C.</b>  Momentum spreads at {micro(at.nu)} mm²/s and heat at {micro(at.alpha)} mm²/s, so the Prandtl number is {s(at.Pr, 3)}.  In the {TUBE} the Reynolds number is {s(at.Re, 3)}.</Text>
      <Text size="sm">Ethylene glycol falls from {s(GLYCOL.Pr, 3)} at 25 °C to {s(HOT_GLYCOL.Pr, 3)} at 80 °C, {s(pa("prGlycolFall"), 3)} times.  A handbook value of a Prandtl number without its temperature is of little use for such a liquid.</Text>
      <Grid id="pairs" head={["what diffuses, at 25 °C", "diffusion coefficient, mm²/s", "Prandtl number", "Schmidt number", "Lewis number"]}
        rows={[VAPOR_IN_AIR, OXYGEN_IN_WATER].map((r) => [r.name, micro(r.D), s(r.Pr, 3), s(r.Sc, 3), s(r.Le, 3)])} />
      <Text size="sm">In air the three numbers are all near one: momentum, heat and vapor travel together.  In water the dissolved oxygen is far behind.  Heat spreads {s(OXYGEN_IN_WATER.Le, 2)} times faster than oxygen, and momentum {s(OXYGEN_IN_WATER.Sc, 3)} times faster.
        At a wall this gives three layers of different thickness, and the one of the oxygen is the thinnest.</Text>
      <Text size="sm"><b>By hand, oxygen in water.</b>  The Lewis number is the Schmidt number over the Prandtl number: {s(OXYGEN_IN_WATER.Sc, 4)} / {s(OXYGEN_IN_WATER.Pr, 4)} = {s(OXYGEN_IN_WATER.Le, 3)}.
        The value for water vapor in air, {s(VAPOR_IN_AIR.Le, 3)}, is the one that the psychrometric chart uses for the <ConceptLink id="wet-bulb-temperature">wet-bulb temperature</ConceptLink>.</Text>
    </Card>
  );
}

// ---- section 4: convection against diffusion ------------------------------------------------------------
export function PecletCard(): JSX.Element {
  return (
    <Card id="peclet" title="How long to cross one diameter?"
      marks={<>{runMark(WITNESS, "the Péclet numbers of heat and mass at the declared velocity and length")}{declared(`the same ${TUBE}`)}{pageMark("the three times: length over velocity, and length squared over a diffusivity")}</>}>
      <Grid id="peclet" head={["in the tube, 25 °C", "carried by the flow", "Péclet number"]}
        rows={[["air", "heat", s(AIR.PeH, 3)], ["water vapor in air", "vapor", s(VAPOR_IN_AIR.PeM, 3)], ["water", "heat", s(WATER.PeH, 3)], ["oxygen in water", "oxygen", s(OXYGEN_IN_WATER.PeM, 3)]]} />
      <Text size="sm"><b>Oxygen in water, as times.</b>  The flow moves over one diameter in {s(pa("crossing"), 1)} s.  Diffusion alone needs (0.025 m)² / {(OXYGEN_IN_WATER.D * 1e9).toFixed(3)} × 10<sup style={{ lineHeight: 0 }}>−9</sup> m²/s, that is {s(pa("oxygenDays"), 2)} days.
        One time over the other is the Péclet number, {s(OXYGEN_IN_WATER.PeM, 3)}.  Heat needs {s(pa("heatHours"), 2)} h for the same distance.</Text>
      <Text size="sm">With numbers as large as those of water, almost nothing in the tube spreads along the flow by diffusion.  Across the flow, close to the wall, the distances are much shorter, and there diffusion still does the last step.</Text>
    </Card>
  );
}

// ---- section 5: film coefficients -----------------------------------------------------------------------
export function FilmsCard(): JSX.Element {
  const gas = UNITS.coolerTube, water = UNITS.waterTube, drop = UNITS.drop, spacer = UNITS.spacer;
  return (
    <Card id="films" title="Real film coefficients, read as groups"
      marks={<>{runMark(BENCH, "two tube correlations swept over the Reynolds number at the Prandtl numbers of the four fluids")}{runMark(gas.case, "gas in the tubes")}{runMark(water.case, "water in the tubes")}{runMark(drop.case, "a drop in a spray dryer")}{runMark(spacer.case, "a channel between membranes")}{pageMark("ratios of rows; the Stanton number from the three groups the unit prints")}</>}>
      <NusseltFigure />
      <Grid id="films" head={["where", "Reynolds", "Prandtl", "Schmidt", "Nusselt", "Sherwood", "Stanton, by the page"]} rows={[
        ["nitrogen in the tubes of a cooler", s(gas.Re_tube, 3), s(gas.Pr_tube, 3), "—", s(gas.Nu_tube, 3), "—", s(pa("stGas"), 3)],
        ["water in the tubes of an exchanger", s(water.Re_tube, 3), s(water.Pr_tube, 3), "—", s(water.Nu_tube, 3), "—", s(pa("stWater"), 3)],
        ["a drop in the air of a spray dryer", s(drop.Re, 3), s(drop.Pr, 3), s(drop.Sc, 3), s(drop.Nu, 3), s(drop.Sh, 3), "—"],
        ["salt water between two membranes", s(spacer.Re, 3), "—", s(spacer.Sc, 3), "—", s(spacer.Sh, 3), "—"],
      ]} />
      <Text size="sm"><b>Gas tube and water tube.</b>  The Nusselt numbers are {s(gas.Nu_tube, 3)} and {s(water.Nu_tube, 3)}: {s(pa("nuUnits"), 2)} times apart.  The film coefficients are {s(gas.h_inner, 3)} and {s(water.h_inner, 3)} W/(m² K): {s(pa("hUnits"), 2)} times apart.
        The Nusselt number divides by the conductivity of the fluid, so it hides the largest part of the difference: water conducts heat much better than a gas.  Never compare two films by their Nusselt numbers alone.</Text>
      <Text size="sm"><b>The Stanton number</b> of the gas tube is {s(gas.Nu_tube, 3)} / ({s(gas.Re_tube, 3)} × {s(gas.Pr_tube, 3)}) = {s(pa("stGas"), 3)}: over a length of a quarter of a diameter, the wall takes that fraction of the heat difference that the gas carries past.</Text>
      <Text size="sm"><b>The drop.</b>  Its Nusselt and Sherwood numbers, {s(drop.Nu, 3)} and {s(drop.Sh, 3)}, stand just above two, the value of a sphere in air at rest.  The drop is so small that the flow around it adds little.</Text>
    </Card>
  );
}

// ---- section 7: what is not printed --------------------------------------------------------------------
export function BiotNote(): JSX.Element {
  return (
    <Text size="sm" data-biot-note=""><b>Where the numbers of this group are.</b>  The three values of the figure are chosen for the drawing.  No unit of the engine prints a Biot number, so this chapter has none from a run.
      The batch dryer assumes that the solid is uniform inside, a small Biot number, and says so in its report.  A Biot number worked out for a real particle is in the chapter on batch adsorption.</Text>
  );
}

// ---- section 8: reaction against transport -------------------------------------------------------------
export function ReactionCard(): JSX.Element {
  const tank = UNITS.cstr, tube = UNITS.pfr, slow = UNITS.slowFilm, fast = UNITS.fastFilm;
  return (
    <Card id="reaction" title="One Damköhler number, two reactors"
      marks={<>{runMark(tank.case, "the stirred tank")}{runMark(tube.case, "the tube, same feed, volume and temperature")}{runMark(slow.case, "a slow reaction in the liquid film")}{runMark(fast.case, "a fast reaction in the liquid film")}{pageMark("the two conversions by the first-order formulas")}</>}>
      <Text size="sm">The rate constant is {s(tank.k, 3)} s<sup style={{ lineHeight: 0 }}>−1</sup> and the liquid stays {s(tank.tau_s, 3)} s.  The product, {s(tank.Da_kTau, 3)}, is the Damköhler number: the liquid stays about as long as the reaction needs.</Text>
      <Grid id="reactors" head={["reactor", "Damköhler number", "conversion, by the run", "conversion, by hand"]} rows={[
        ["stirred tank", s(tank.Da_kTau, 3), pct(tank.X_limiting), `Da/(1 + Da) = ${pct(pa("tankByHand"))}`],
        ["tube", s(tube.Da_kTau, 3), pct(tube.X_limiting), `1 − exp(−Da) = ${pct(pa("tubeByHand"))}`],
      ]} />
      <Text size="sm">The group is the same and the conversion is not.  In the tank the whole liquid reacts at the low concentration of the outlet; in the tube it starts at the high concentration of the feed.  The Damköhler number says how much reaction there is time for, and the type of reactor says how well the time is used.</Text>
      <Grid id="hatta" head={["gas absorbed into a reacting liquid", "Hatta number along the tower", "times faster than without reaction"]} rows={[
        ["slow reaction", `${s(slow.Ha_min, 3)} to ${s(slow.Ha_max, 3)}`, "—"],
        ["carbon dioxide in caustic soda", `${s(fast.Ha_min, 3)} to ${s(fast.Ha_max, 3)}`, `${s(fast.E_min, 3)} to ${s(fast.E_max, 3)}`],
      ]} />
      <Text size="sm">The <ConceptLink id="hatta-number">Hatta number</ConceptLink> asks the same question inside a film: does the gas react before it has crossed the film?  Near one, it reacts partly there.  Near twelve, it reacts in a thin part of the film, and it is absorbed about twelve times faster.</Text>
    </Card>
  );
}

// ---- the problems --------------------------------------------------------------------------------------
export function GroupProblems(): JSX.Element {
  const list: { id: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: `Water flows at ${DECLARED.velocity} m/s in a ${DECLARED.diameterMm} mm tube.  At what temperature does the flow leave the laminar range?  Use the control of section 3.`,
      a: <>At {BELOW.tC} °C the Reynolds number is {s(BELOW.Re, 4)}, and at {ABOVE.tC} °C it is {s(ABOVE.Re, 4)}.  The limit of {DECLARED.laminarEnd} lies between them, near {s(pa("laminarAt"), 2)} °C.  Above it the flow is not turbulent at once: up to {DECLARED.bandEnd} the group does not decide.</> },
    { id: "p2", q: `Ethylene glycol at 80 °C flows at ${DECLARED.wideVelocity} m/s in a ${DECLARED.wideMm} mm tube.  Which of the two correlations of section 5 may you use?`,
      a: <>The run gives a Reynolds number of {s(WIDE_TUBE.Re, 4)} and a Prandtl number of {s(WIDE_TUBE.Pr, 3)}.  Gnielinski begins at a Reynolds number of {DECLARED.gnielinskiFrom}, so it may be used.  Dittus-Boelter begins at {s(DECLARED.dittusBoelterFrom, 1)}, so it may not.  At {s(pa("fasterForDB"), 2)} m/s both may.</> },
    { id: "p3", q: `n-Hexadecane at 25 °C flows along a plate that starts to be heated at its front edge.  Which layer is thicker, the one where the velocity changes or the one where the temperature changes, and by how much?  In laminar flow the ratio is close to the cube root of the Prandtl number.`,
      a: <>The Prandtl number is {s(OIL.Pr, 3)} and its cube root is {s(pa("filmOil"), 2)}: the velocity layer is {s(pa("filmOil"), 2)} times as thick.  At 80 °C the Prandtl number is {s(HOT_OIL.Pr, 3)} and the ratio is {s(pa("filmOilHot"), 2)}.  The cube root makes the layers much closer than the Prandtl number suggests.</> },
    { id: "p4", q: `A tank wall in water at 25 °C is kept a little warmer than the water, and oxygen is consumed at the same wall.  Which signal arrives first at a point 1 mm away through still water, the heat or the lack of oxygen, and by what factor?`,
      a: <>Both times are the distance squared over a diffusivity, so the distance cancels.  The ratio is the Lewis number, {s(OXYGEN_IN_WATER.Le, 2)}: the heat arrives first, and the lack of oxygen needs {s(OXYGEN_IN_WATER.Le, 2)} times as long.</> },
    { id: "p5", q: `The wet-bulb temperature of water in air is almost the temperature of adiabatic saturation.  The two are equal when the Lewis number to the power two thirds is one.  How far is water in air from that?`,
      a: <>The Lewis number is {s(VAPOR_IN_AIR.Le, 3)}, and to the power two thirds it is {s(pa("wetBulb"), 3)}, {s(pa("wetBulbGap"), 1)} % below one.  A heavier vapor diffuses more slowly in air, so its Lewis number is above one, and the two temperatures separate.</> },
  ];
  return (
    <Card id="problems" title="Five problems, each with its solution" marks={<>{runMark(WITNESS, "every property and every group")}{pageMark("cube roots, a power, and one velocity in proportion")}{declared("the velocities and the diameters")}</>}>
      {list.map((p, i) => (
        <Box key={p.id} data-problem={p.id}>
          <Text size="sm"><b>{i + 1}.</b> {p.q}</Text>
          <details><summary style={{ cursor: "pointer" }}><Text span size="sm">Worked solution</Text></summary><Text size="sm" mt={4}>{p.a}</Text></details>
        </Box>
      ))}
    </Card>
  );
}

/** The one line of numbers of the opening. */
export function OpeningNumber(): JSX.Element {
  return (
    <Text component="div" size="sm" data-opening-number="">
      One example.  The Prandtl number says how much faster momentum spreads than heat.  At 25 °C it is {s(AIR.Pr, 3)} for air, {s(WATER.Pr, 3)} for water and {s(GLYCOL.Pr, 3)} for ethylene glycol.  At 80 °C ethylene glycol has only {s(HOT_GLYCOL.Pr, 3)}. {runMark(WITNESS, "three fluids at 1 bar")}
    </Text>
  );
}
