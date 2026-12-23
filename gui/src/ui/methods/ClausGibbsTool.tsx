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
  GIBBS EQUILIBRIUM: THE CLAUS THERMAL STAGE -- a handbook chapter with a
  live engine (C535, docs/design/c535-handbook-chapter.md).

  The chapter runs tutorials/steady/gibbs/claus01_thermal_stage (bundled
  identifier steady/gibbs/claus01_thermal_stage) in the browser, with two
  controls written into the case's own dictionaries by methodRun's textual
  override: the air rate (0/air, both component flows scaled together) and the
  boiler temperature (the second `T` of system/flowsheetDict).

    * the main run is the case at the controls set: its streams and unit
      results feed Examples 1, 2, 3, 5 and 6;
    * the boiler-temperature sweep (nine runs at the air rate set) is the
      figure and Example 4;
    * the air-rate sweep (nine runs at the case's boiler temperature) is the
      table of Examples 5 and 7.

  The page computes no thermodynamic property: element totals, a Gibbs-energy
  difference implied by the engine's mole fractions, a line fitted through it
  and a mean molecule size are its arithmetic, in clausGibbsBench.ts, marked as
  the page's.  The text is in clausGibbsLesson.ts.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { Alert, Badge, Box, Group, Loader, Slider, Stack, Table, Text, Title } from "@mantine/core";

import type { RunResult } from "../../adapters/SolverAdapter.js";
import { useMethodRun, useMethodRunSweep } from "../../case/methodRun.js";
import { XYPlot } from "./AdsorptionIsothermsTool.js";
import {
  AIR_O2, ATOMS, CLAUS_WITNESS, ELEMENTS, R_GAS, airOverrides, allotropeDeltaG, boilerT, crossing, dictNumber, elementTotals,
  linearFit, meanAllotrope,
} from "./clausGibbsBench.js";
import { ElementalSulfurFigure, SulfurAtomsFigure } from "./clausGibbsFigures.js";
import { CLAUS_LIMITS, CLAUS_OPENING, CLAUS_QUIZ, CLAUS_STEPS } from "./clausGibbsLesson.js";
import { KnobField } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark, type EngineRun } from "./origin.js";

const INK = "var(--mantine-color-dimmed)";
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;
const C_S2 = "var(--mantine-color-blue-6)";
const C_S8 = "var(--mantine-color-orange-6)";

/** Air factor of the control: the multiple of that stoichiometric air. */
const A_MIN = 0.8, A_STEP = 0.05, A_STEPS = 8, A_DEFAULT = 4;
/** Boiler temperature of the control, K. */
const TB_MIN = 500, TB_STEP = 50, TB_STEPS = 8, TB_DEFAULT = 2;
const aOf = (i: number): number => dictNumber(A_MIN + A_STEP * i);
const tbOf = (i: number): number => TB_MIN + TB_STEP * i;

const fx = (v: number | null | undefined, d: number): string =>
  (v !== null && v !== undefined && Number.isFinite(v) ? v.toFixed(d) : "…");
const fy = (v: number | null | undefined): string =>
  (v === null || v === undefined || !Number.isFinite(v) ? "…" : v === 0 ? "0" : v < 1e-3 ? v.toExponential(2) : v.toPrecision(4));

/** A worked example: headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

const WAIT = (
  <Text size="sm" c="dimmed">The example is evaluated once the engine's runs are in hand.</Text>
);

/** The numbers of one run the examples read. */
interface Unit { T: number; y: Record<string, number>; k: Record<string, number> }
const unitOf = (r: RunResult | null | undefined, name: string): Unit | null => {
  const k = r?.kpis?.[name];
  if (!k || !Number.isFinite(k.T)) return null;
  const y: Record<string, number> = {};
  for (const sp of Object.keys(ATOMS)) y[sp] = k[`y_${sp}`] ?? 0;
  return { T: k.T!, y, k };
};
const streamOf = (r: RunResult | null | undefined, name: string) => r?.streams.find((s) => s.name === name) ?? null;

const SPECIES_ORDER = ["S2", "S8", "S", "SO", "H2S", "SO2", "H2", "CO", "CO2", "carbonylSulfide", "CS2", "water", "N2", "O2"] as const;
const SPECIES_LABEL: Readonly<Record<string, string>> = { carbonylSulfide: "COS", water: "H2O" };

export function ClausGibbsTool(): JSX.Element {
  const [aStep, setAStep] = useState(A_DEFAULT);
  const [tbStep, setTbStep] = useState(TB_DEFAULT);
  const a = aOf(aStep), Tb = tbOf(tbStep);

  const main = useMethodRun(CLAUS_WITNESS, [...airOverrides(a), boilerT(Tb)], `${a}|${Tb}`, "choupoSolve");
  const boilerSets = useMemo(
    () => Array.from({ length: TB_STEPS + 1 }, (_, i) => [...airOverrides(a), boilerT(tbOf(i))]), [a]);
  const bSweep = useMethodRunSweep(CLAUS_WITNESS, boilerSets, `boiler|${a}`, "choupoSolve");
  const airSets = useMemo(
    () => Array.from({ length: A_STEPS + 1 }, (_, i) => airOverrides(aOf(i))), []);
  const aSweep = useMethodRunSweep(CLAUS_WITNESS, airSets, "air", "choupoSolve");

  const live: EngineRun = { mode: "live", case: CLAUS_WITNESS, busy: main.busy, runKey: `${a}|${Tb}` };
  const liveB: EngineRun = { mode: "live", case: CLAUS_WITNESS, busy: bSweep.busy, runKey: `boiler|${a}` };
  const liveA: EngineRun = { mode: "live", case: CLAUS_WITNESS, busy: aSweep.busy, runKey: "air" };

  const furnace = unitOf(main.result, "furnace");
  const boiler = unitOf(main.result, "boiler");
  const bPts = bSweep.results.map((r, i) => ({ T: tbOf(i), u: unitOf(r, "boiler") }));
  const bReady = bPts.length === TB_STEPS + 1 && bPts.every((p) => p.u !== null);
  const aPts = aSweep.results.map((r, i) => ({ a: aOf(i), f: unitOf(r, "furnace"), b: unitOf(r, "boiler") }));
  const aReady = aPts.length === A_STEPS + 1 && aPts.every((p) => p.f !== null && p.b !== null);

  const errs = [main.err, ...bSweep.errs, ...aSweep.errs].filter((e): e is string => !!e);
  const alerts = errs.length > 0 ? (
    <Alert color="red" variant="light" title="The engine stopped a run">
      <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{errs[0]}</Text>
    </Alert>
  ) : null;

  // ---- the figure and its controls: first on the page -------------------------
  const series = useMemo(() => {
    if (!bReady) return [];
    const top = Math.max(...bPts.flatMap((p) => [p.u!.y.S2 ?? 0, p.u!.y.S8 ?? 0]));
    return [
      { name: "S2", color: C_S2, line: bPts.map((p) => [p.T, p.u!.y.S2 ?? 0] as const), points: bPts.map((p) => [p.T, p.u!.y.S2 ?? 0] as const) },
      { name: "S8", color: C_S8, line: bPts.map((p) => [p.T, p.u!.y.S8 ?? 0] as const), points: bPts.map((p) => [p.T, p.u!.y.S8 ?? 0] as const) },
      { name: "boiler temperature set", color: INK, dash: "2 3", line: [[Tb, 0], [Tb, top]] as readonly (readonly [number, number])[] },
    ];
  }, [bReady, bPts, Tb]);

  const figureBench = (
    <Stack gap="xs" data-card="claus-gibbs-figure">
      <Text size="xs" c={INK}>
        Mole fractions of S2 and S8 in the boiler outlet gas at 1.4 bar against the boiler temperature (K), at an air
        rate of {a.toFixed(2)} times the stoichiometric air of the case (one third of the H2S burned).
      </Text>
      <Box style={{ display: "grid", gap: 14, gridTemplateColumns: "minmax(200px, 240px) 1fr" }}>
        <Stack gap={10}>
          <OriginMark of="assumption" set={["air rate", "boiler temperature"]} />
          <KnobField label={`air rate = ${a.toFixed(2)} × stoichiometric`}>
            <Slider min={0} max={A_STEPS} step={1} value={aStep} onChange={setAStep} label={null} />
          </KnobField>
          <KnobField label={`boiler temperature = ${Tb} K`}>
            <Slider min={0} max={TB_STEPS} step={1} value={tbStep} onChange={setTbStep} label={null} />
          </KnobField>
          {(main.busy || bSweep.busy || aSweep.busy) && (
            <Group gap={6} wrap="nowrap">
              <Loader size="xs" />
              <Text size="xs" c={INK}>the engine is running the case…</Text>
            </Group>
          )}
          <Stack gap={4}>
            <Badge variant="light" tt="none">furnace T = {fx(furnace?.T, 2)} K</Badge>
            <Badge variant="light" tt="none">boiler: S2 {fy(boiler?.y.S2)}, S8 {fy(boiler?.y.S8)}</Badge>
          </Stack>
        </Stack>
        <Box style={{ minWidth: 0 }}>
          <OriginMark of="engine" run={liveB}
            note="nine runs of the case, one per boiler temperature, in this browser, at the air rate set" />
          {bReady ? (
            <XYPlot series={series} tight
              xLabel="boiler temperature, K"
              yLabel="mole fraction in the outlet gas"
              ariaLabel="Mole fractions of S2 and S8 in the boiler outlet gas against the boiler temperature, computed by the engine by Gibbs-energy minimisation" />
          ) : (
            <Text size="sm" c={INK}>{bSweep.busy ? "the engine is running the case…" : "the engine's runs have yet to arrive"}</Text>
          )}
        </Box>
      </Box>
    </Stack>
  );

  // ---- Example 1: the air of the burner ---------------------------------------
  const acid = streamOf(main.result, "acidGas"), air = streamOf(main.result, "air");
  const kmolH = (s: { F: number; composition: Record<string, number> } | null, sp: string): number | null =>
    s ? s.F * 3600 * (s.composition[sp] ?? 0) : null;
  const nH2S = kmolH(acid, "H2S"), nCO2 = kmolH(acid, "CO2"), nO2 = kmolH(air, "O2"), nN2 = kmolH(air, "N2");
  const exampleAir = (
    <Example n={1} title="Air for the burner reaction">
      <OriginMark of="engine" run={live} note="the streams acidGas and air of the case, with the air rate set" />
      <OriginMark of="page" arithmetic="n = F y, converted from kmol/s to kmol/h; oxygen needed = (1/2) n(H2S), the burner and the Claus reaction summed one to one; ratio = supplied/needed" />
      {nH2S !== null && nO2 !== null ? (
        <Table.ScrollContainer minWidth={420}>
          <Table withTableBorder withColumnBorders fz="xs" data-example-air="">
            <Table.Tbody>
              <Table.Tr><Table.Td>H2S in the acid gas, kmol/h</Table.Td><Table.Td>{fx(nH2S, 3)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>CO2 in the acid gas, kmol/h</Table.Td><Table.Td>{fx(nCO2, 3)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>H2S burned to SO2 (one third), kmol/h</Table.Td><Table.Td>{fx(nH2S / 3, 3)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>O2 needed, kmol/h</Table.Td><Table.Td>{fx(nH2S / 2, 3)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>O2 in the air, kmol/h</Table.Td><Table.Td>{fx(nO2, 3)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>N2 in the air, kmol/h</Table.Td><Table.Td>{fx(nN2, 3)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>O2 supplied / O2 needed</Table.Td><Table.Td>{fx(nO2 / (nH2S / 2), 4)}</Table.Td></Table.Tr>
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      ) : WAIT}
    </Example>
  );

  // ---- Example 2: element balance across the furnace --------------------------
  const feed = streamOf(main.result, "feedGas"), fOut = streamOf(main.result, "furnaceGas");
  const bIn = feed ? elementTotals(feed.composition, feed.F * 1000) : null;
  const bOut = fOut ? elementTotals(fOut.composition, fOut.F * 1000) : null;
  const exampleElements = (
    <Example n={2} title="Element totals of the furnace feed and outlet">
      <OriginMark of="engine" run={live} note="the streams feedGas and furnaceGas of the case; the atoms per molecule are the case's atoms( ) lists" />
      <OriginMark of="page" arithmetic="b_j = Σ_i A_ji F y_i, with F in mol/s (kmol/s × 1000); relative difference = (out − in)/in" />
      {bIn && bOut ? (
        <Table.ScrollContainer minWidth={420}>
          <Table withTableBorder withColumnBorders fz="xs" data-example-elements="">
            <Table.Thead><Table.Tr>
              <Table.Th>element</Table.Th><Table.Th>feed, mol/s</Table.Th><Table.Th>outlet, mol/s</Table.Th>
              <Table.Th>relative difference</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {ELEMENTS.map((e) => (
                <Table.Tr key={e}>
                  <Table.Td>{e}</Table.Td><Table.Td>{fx(bIn[e], 3)}</Table.Td><Table.Td>{fx(bOut[e], 3)}</Table.Td>
                  <Table.Td>{bIn[e] > 0 ? ((bOut[e] - bIn[e]) / bIn[e]).toExponential(1) : "…"}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      ) : WAIT}
      <Text size="sm">
        Five element totals are conserved while the amount of gas changes from {fx(feed ? feed.F * 1000 : null, 3)} to{" "}
        {fx(fOut ? fOut.F * 1000 : null, 3)} mol/s: the reaction changes the mole count and not the element totals.
      </Text>
    </Example>
  );

  // ---- Example 3: the potentials ----------------------------------------------
  const exampleLambda = (
    <Example n={3} title="Element potentials of the furnace and of the boiler">
      <OriginMark of="engine" run={live} note="the unit results lambda_C, lambda_H, lambda_N, lambda_O and lambda_S of the furnace and of the boiler" />
      <OriginMark of="page" arithmetic={`π_j = λ_j/(R T) with R = ${R_GAS} J/(mol K) and T the unit's temperature`} />
      {furnace && boiler ? (
        <Table.ScrollContainer minWidth={460}>
          <Table withTableBorder withColumnBorders fz="xs" data-example-lambda="">
            <Table.Thead><Table.Tr>
              <Table.Th>element</Table.Th><Table.Th>λ, furnace, kJ/mol</Table.Th><Table.Th>π, furnace</Table.Th>
              <Table.Th>λ, boiler, kJ/mol</Table.Th><Table.Th>π, boiler</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {ELEMENTS.map((e) => {
                const lf = furnace.k[`lambda_${e}`], lb = boiler.k[`lambda_${e}`];
                return (
                  <Table.Tr key={e}>
                    <Table.Td>{e}</Table.Td>
                    <Table.Td>{fx(lf !== undefined ? lf / 1e3 : null, 2)}</Table.Td>
                    <Table.Td>{fx(lf !== undefined ? lf / (R_GAS * furnace.T) : null, 3)}</Table.Td>
                    <Table.Td>{fx(lb !== undefined ? lb / 1e3 : null, 2)}</Table.Td>
                    <Table.Td>{fx(lb !== undefined ? lb / (R_GAS * boiler.T) : null, 3)}</Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      ) : WAIT}
      <Text size="sm">
        Six unknowns (five potentials and the total amount) determine the fourteen species amounts of each unit.
        The potential of an element is the chemical potential per atom of that element in the mixture:
        at equilibrium the chemical potential of S2 equals 2 λ(S) and that of S8 equals 8 λ(S).
      </Text>
    </Example>
  );

  // ---- Example 4: the allotrope equilibrium ------------------------------------
  const Pb = streamOf(main.result, "boilerGas")?.P ?? 1.4e5;
  const dg = bReady ? bPts.map((p) => ({ T: p.T, y2: p.u!.y.S2 ?? 0, y8: p.u!.y.S8 ?? 0,
    dg: allotropeDeltaG(p.T, Pb, p.u!.y.S2 ?? 0, p.u!.y.S8 ?? 0) })) : null;
  const fit = dg && dg.every((r) => r.dg !== null) ? linearFit(dg.map((r) => [r.T, r.dg!] as const)) : null;
  const cross = dg ? crossing(dg.map((r) => r.T), dg.map((r) => r.y2), dg.map((r) => r.y8)) : null;
  const exampleAllotrope = (
    <Example n={4} title="Dimerisation of S2 to S8 from the boiler sweep">
      <OriginMark of="engine" run={liveB} note="the mole fractions of S2 and S8 of the nine boiler runs, at the air rate set" />
      <OriginMark of="page" arithmetic={`Δg° = −R T ln[ y8 / (y2⁴ (P/P°)³) ], P = the boiler pressure, P° = 1 bar; a least-squares line Δg° = Δh − T Δs through the nine points; the crossing of y2 and y8 by linear interpolation between sweep points`} />
      {dg ? (
        <Table.ScrollContainer minWidth={420}>
          <Table withTableBorder withColumnBorders fz="xs" data-example-allotrope="">
            <Table.Thead><Table.Tr>
              <Table.Th>T, K</Table.Th><Table.Th>y2</Table.Th><Table.Th>y8</Table.Th><Table.Th>Δg°, kJ/mol</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {dg.map((r) => (
                <Table.Tr key={r.T}>
                  <Table.Td>{r.T}</Table.Td><Table.Td>{fy(r.y2)}</Table.Td><Table.Td>{fy(r.y8)}</Table.Td>
                  <Table.Td>{fx(r.dg !== null ? r.dg / 1e3 : null, 1)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      ) : WAIT}
      {fit && (
        <Text size="sm" data-example-allotrope-fit="">
          The line through the nine points is Δg° = {fx(fit.a / 1e3, 1)} kJ/mol {fit.b < 0 ? "−" : "+"} T × {fx(Math.abs(fit.b), 1)} J/(mol K),
          that is Δh = {fx(fit.a / 1e3, 1)} kJ/mol and Δs = {fx(-fit.b, 1)} J/(mol K) over 500 K to 900 K.
          {cross !== null ? ` The mole fractions of S2 and S8 are equal near ${cross.toFixed(0)} K at this air rate.` : ""}
        </Text>
      )}
      <Text size="sm">
        The reaction is exothermic and loses entropy, so Δg° rises with temperature and the larger molecule loses
        ground to S2 as the gas is heated.  The values follow from the two records' formation data and heat
        capacities; the straight line is an approximation of a function that is not exactly linear.
      </Text>
    </Example>
  );

  // ---- Example 5: the adiabatic furnace ----------------------------------------
  const hIn = feed?.H_kW, hOut = fOut?.H_kW;
  const exampleAdiabatic = (
    <Example n={5} title="Enthalpy balance and temperature of the furnace">
      <OriginMark of="engine" run={live} set={["air rate"]} note="the enthalpy flows (elements datum) of the streams feedGas and furnaceGas, as the engine publishes them, and the furnace temperature" />
      {furnace && hIn !== undefined && hOut !== undefined ? (
        <Text size="sm" data-example-adiabatic="">
          Enthalpy flow of the feed: {fx(hIn, 3)} kW.  Enthalpy flow of the equilibrium outlet at
          T = {fx(furnace.T, 2)} K: {fx(hOut, 3)} kW.  The difference is {hOut === hIn ? "0" : (hOut - hIn).toExponential(1)} kW, the
          adiabatic condition with Q̇ = 0.
        </Text>
      ) : WAIT}
      <OriginMark of="engine" run={liveA} note="nine runs of the case, one per air rate, at the case's boiler temperature" />
      {aReady ? (
        <Table.ScrollContainer minWidth={380}>
          <Table withTableBorder withColumnBorders fz="xs" data-example-flame="">
            <Table.Thead><Table.Tr>
              <Table.Th>air, × stoichiometric</Table.Th><Table.Th>O2 in the air, kmol/h</Table.Th><Table.Th>furnace outlet T, K</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {aPts.map((p) => (
                <Table.Tr key={p.a}>
                  <Table.Td>{p.a.toFixed(2)}</Table.Td><Table.Td>{fx(AIR_O2 * p.a, 2)}</Table.Td><Table.Td>{fx(p.f!.T, 2)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      ) : WAIT}
      <Text size="sm">
        The furnace temperature rises with the air rate over this range, as more hydrogen sulfide is oxidised to
        sulfur dioxide and water.
      </Text>
    </Example>
  );

  // ---- Example 6: the two outlets ----------------------------------------------
  const xF = furnace ? meanAllotrope(furnace.y) : null, xB = boiler ? meanAllotrope(boiler.y) : null;
  const exampleOutlets = (
    <Example n={6} title="Furnace and boiler outlet compositions">
      <OriginMark of="engine" run={live} set={["air rate", "boiler temperature"]} note="the mole fractions of the units furnace and boiler, and the duty of the boiler" />
      <OriginMark of="page" arithmetic="x̄ = (y1 + 2 y2 + 8 y8)/(y1 + y2 + y8), over the elemental sulfur species S, S2 and S8" />
      {furnace && boiler ? (
        <Table.ScrollContainer minWidth={420}>
          <Table withTableBorder withColumnBorders fz="xs" data-example-outlets="">
            <Table.Thead><Table.Tr>
              <Table.Th>species</Table.Th><Table.Th>furnace outlet, {fx(furnace.T, 2)} K</Table.Th>
              <Table.Th>boiler outlet, {fx(boiler.T, 0)} K</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {SPECIES_ORDER.map((sp) => (
                <Table.Tr key={sp}>
                  <Table.Td>{SPECIES_LABEL[sp] ?? sp}</Table.Td><Table.Td>{fy(furnace.y[sp])}</Table.Td><Table.Td>{fy(boiler.y[sp])}</Table.Td>
                </Table.Tr>
              ))}
              <Table.Tr><Table.Td>x̄, atoms per molecule of elemental sulfur</Table.Td><Table.Td>{fx(xF, 2)}</Table.Td><Table.Td>{fx(xB, 2)}</Table.Td></Table.Tr>
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      ) : WAIT}
      {boiler && (
        <Text size="sm">
          Duty of the boiler (reactor result Q): {fx(boiler.k.Q_kW, 1)} kW, heat removed from the gas in cooling
          from {fx(furnace?.T, 1)} K to {fx(boiler.T, 0)} K.
        </Text>
      )}
      <Stack gap={4} data-example-recorded="">
        <OriginMark of="engine" run={{ mode: "recorded", case: "steady/gibbs/claus01_thermal_stage", commit: "7e35907703" }}
          note="the stored results of the case, at its own controls (air rate 1.00 of stoichiometric, boiler at 600 K)" />
        <Text size="sm">
          Stored result of the case at its own controls, for comparison with the table above at the same settings.
          Furnace outlet: 1515.34 K; mole per cent S2 10.43, H2S 3.91, SO2 3.75, H2 2.85, CO 0.80, COS 0.037;
          H2S:SO2 = 1.04.  Boiler outlet: mole per cent S8 3.44, S2 0.055, H2S 2.783, SO2 1.392; H2S:SO2 = 1.999270.
        </Text>
      </Stack>
    </Example>
  );

  // ---- the sulfur atoms through the stage, and the elemental share against temperature ----
  const share = "share = atoms of sulfur in the species / atoms of sulfur in the gas, from the mole fractions and the atoms( ) lists; elemental = S + S2 + S8";
  const atomsFigure = acid && acid.T !== undefined && furnace && boiler ? (
    <SulfurAtomsFigure acid={{ T: acid.T, y: acid.composition }} furnace={furnace} boiler={boiler}
      mark={<><OriginMark of="engine" run={live} set={["air rate", "boiler temperature"]} note="the mole fractions of the stream acidGas and of the units furnace and boiler" />
        <OriginMark of="page" arithmetic={share} /></>} />
  ) : null;
  const elementalFigure = bReady && furnace ? (
    <ElementalSulfurFigure sweep={bPts.map((p) => ({ T: p.T, y: p.u!.y }))} furnace={furnace} set={Tb}
      mark={<><OriginMark of="engine" run={liveB} note="the mole fractions of the nine boiler runs and of the furnace, at the air rate set" />
        <OriginMark of="page" arithmetic={share} /></>} />
  ) : null;

  // ---- Example 7: the ratio ----------------------------------------------------
  const exampleRatio = (
    <Example n={7} title="Hydrogen sulfide to sulfur dioxide ratio against the air rate">
      <OriginMark of="engine" run={liveA} note="nine runs of the case, one per air rate, at the case's boiler temperature" />
      <OriginMark of="page" arithmetic="r = y(H2S)/y(SO2) of the unit's outlet" />
      {aReady ? (
        <Table.ScrollContainer minWidth={460}>
          <Table withTableBorder withColumnBorders fz="xs" data-example-ratio="">
            <Table.Thead><Table.Tr>
              <Table.Th>air, × stoichiometric</Table.Th><Table.Th>r, furnace</Table.Th><Table.Th>r, boiler</Table.Th>
              <Table.Th>y(H2), furnace</Table.Th><Table.Th>y(CO), furnace</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {aPts.map((p) => (
                <Table.Tr key={p.a}>
                  <Table.Td>{p.a.toFixed(2)}</Table.Td>
                  <Table.Td>{fx(p.f!.y.H2S! / p.f!.y.SO2!, 3)}</Table.Td>
                  <Table.Td>{fx(p.b!.y.H2S! / p.b!.y.SO2!, 3)}</Table.Td>
                  <Table.Td>{fy(p.f!.y.H2)}</Table.Td><Table.Td>{fy(p.f!.y.CO)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      ) : WAIT}
      <Text size="sm">
        Air above the stoichiometric rate lowers the ratio and air below it raises the ratio, in both units.  At
        the stoichiometric rate the boiler ratio is close to two, and the departure of the furnace ratio from
        two accompanies the hydrogen and carbon monoxide of the furnace equilibrium.
      </Text>
    </Example>
  );

  // ---- the chapter: one section per quantity or method, titled by it ----------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: CLAUS_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "claus-reactions", title: CLAUS_STEPS[0]!.title,
      pieces: [bench(figureBench), { kind: "step", n: 1 }, bench(exampleAir)] },
    section("gibbs-minimisation", 2, bench(exampleElements)),
    section("element-potentials", 3, bench(exampleLambda)),
    section("standard-gibbs-energy", 4, bench(exampleAllotrope)),
    section("adiabatic-temperature", 5, bench(exampleAdiabatic)),
    section("sulfur-allotropes", 6, ...(atomsFigure ? [bench(atomsFigure)] : []), bench(exampleOutlets), ...(elementalFigure ? [bench(elementalFigure)] : [])),
    section("h2s-so2-ratio", 7, bench(exampleRatio)),
    section("species-outside-catalogue", 8),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Gibbs equilibrium: the Claus thermal stage",
    question: CLAUS_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          At {a.toFixed(2)} times the stoichiometric air the adiabatic furnace outlet is at {fx(furnace?.T, 2)} K; the
          mean sulfur molecule has {fx(xF, 2)} atoms there and {fx(xB, 2)} atoms in the boiler outlet at {Tb} K.
        </Text>
        <OriginMark of="engine" run={live} set={["air rate", "boiler temperature"]} />
      </Group>
    ),
    steps: CLAUS_STEPS, quiz: CLAUS_QUIZ, limits: CLAUS_LIMITS,
    blocks,
  };
  return <LessonDocument tool="claus-gibbs" doc={doc} alerts={alerts} />;
}

export default ClausGibbsTool;

export { CLAUS_LIMITS, CLAUS_OPENING, CLAUS_QUIZ, CLAUS_STEPS };
