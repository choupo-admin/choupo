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
  RouteScreeningTool -- screening routes to a product (commission C24; the
  chapter form of C535, "handbook").

  THE DATA PATH.  ONE bundled witness,
  tutorials/steady/reactors/screen01_methanol_routes, run in the browser by
  `choupoSolve`.  Per route it carries a conversion reactor at X = 1 (the heat
  of reaction, KPI `dHrxn_kJ_per_mol`) and an equilibrium reactor over the
  route's own reaction (`conversion_route<X>`, `Kp_route<X>`); route C also
  goes to a Gibbs reactor over every species (its outlet composition).  The
  two knobs write the temperature and pressure the witness declares.

  WHAT IS THE CHAPTER'S, marked so: the gross margin, the break-even prices,
  the atom economy, the extent solved from the engine's K by bisection
  (routeScreeningMath.ts), the hand estimate of K from the catalogue's
  formation data, the heat per kilogram and the conversion of methane read
  from the Gibbs outlet.  The coefficients and molar masses are a transcription
  held to the case and the catalogue by tests/routeScreeningTool.test.ts.
  The ENGINE does not compute the margin, the atom economy or a price: the
  repository declares no price, so the economics of the chapter are the
  chapter's arithmetic on prices set by the reader.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";

import { Alert, Anchor, Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun, type DictOverride } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";
import { KnobSlider, PanelNote, type PanelKnob } from "./knobPanel.js";
import { Tex } from "./lessonStep.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  RECORD, RS_OPENING, SCREEN_LIMITS, SCREEN_QUIZ, SCREEN_SECTIONS,
} from "./routeScreeningLesson.js";
import {
  FORMATION, MW, PRICE_PLACEHOLDERS, PRODUCT, ROUTES, atomEconomy, breakEvenPrice,
  coproductPerProduct, equilibriumConversion, grossMargin, lnKConstant, rawPerProduct,
  reaction298, sumNu, type Route,
} from "./routeScreeningMath.js";
import { setActiveMethodTool } from "./registry.js";
import { KilogramFigure, OutletFigure } from "./RouteScreeningFigures.js";
import { OriginMark, type EngineRun } from "./origin.js";

export { FORMATION, MW, PRICE_PLACEHOLDERS, PRODUCT, ROUTES, atomEconomy, grossMargin };

/** The bundled witness (no leading `tutorials/`). */
export const SCREEN_WITNESS = "steady/reactors/screen01_methanol_routes";

/** The dict scalars one run writes: the three equilibrium reactors' and the
 *  Gibbs reactor's T (occurrences 1-4 of the flowsheet), each feed's T and
 *  P, and the Gibbs reactor's P.  Units asserted. */
export function screenOverrides(T_K: number, P_bar: number): DictOverride[] {
  const feeds = ["0/feedSyngas", "0/feedCO2", "0/feedMethane"];
  return [
    ...[1, 2, 3, 4].map((k) => ({ file: "system/flowsheetDict", key: "T",
      value: T_K, unit: "K", occurrence: k })),
    { file: "system/flowsheetDict", key: "P", value: P_bar, unit: "bar" },
    ...feeds.flatMap((f) => [
      { file: f, key: "T", value: T_K, unit: "K" },
      { file: f, key: "P", value: P_bar, unit: "bar" },
    ]),
  ];
}

export const T_KNOB: PanelKnob = {
  id: "T", label: "reactor temperature T", min: 475, max: 575, step: 25,
  unit: "K",
  why: "The temperature range in which a methanol catalyst operates. All three reactions are exothermic, so every equilibrium limit falls as T rises.",
};

export const P_KNOB: PanelKnob = {
  id: "P", label: "pressure P", min: 10, max: 100, step: 10, unit: "bar",
  why: "All three reactions lose moles of gas, so pressure raises every equilibrium limit.",
};

function priceKnob(c: string, label: string): PanelKnob {
  return { id: c, label: `${label} — placeholder price`, min: 0, max: c === "H2" ? 6 : 1,
    step: c === "H2" ? 0.25 : 0.05, unit: "€/kg",
    why: "A placeholder, not market data." };
}

export const PRICE_KNOBS: readonly PanelKnob[] = [
  priceKnob("methanol", "methanol (product)"), priceKnob("H2", "hydrogen"),
  priceKnob("CO", "carbon monoxide"), priceKnob("CO2", "carbon dioxide"),
  priceKnob("CH4", "methane"), priceKnob("O2", "oxygen"),
];

function kpi(r: RunResult | null, unit: string, key: string): number | null {
  const v = r?.kpis?.[unit]?.[key];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function compositionOf(r: RunResult | null, stream: string): Record<string, number> | null {
  const c = r?.streams.find((s) => s.name === stream)?.composition;
  return c ? { ...c } : null;
}

function fmt(v: number | null | undefined, d: number): string {
  return v === null || v === undefined || !Number.isFinite(v) ? "—" : v.toFixed(d);
}

function sci(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return Math.abs(v) >= 1e-3 && Math.abs(v) < 1e3 ? v.toFixed(4) : v.toExponential(2);
}

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

function PanTable({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder withColumnBorders fz="xs" mt={6}>{children}</Table>
    </Box>
  );
}

/** A worked example, headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: {
  n: number; title: string; children: React.ReactNode;
}): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

const KNOB_GRID = {
  display: "grid", gap: 12,
  gridTemplateColumns: "repeat(auto-fit, minmax(min(200px, 100%), 1fr))",
} as const;

/** "CO 0.874, H2 0.126": the raw materials per kilogram of product. */
function rawList(rt: Route): string {
  return Object.keys(rt.nu).filter((c) => (rt.nu[c] ?? 0) < 0)
    .map((c) => `${c} ${rawPerProduct(rt, c).toFixed(3)}`).join(", ");
}

export function RouteScreeningTool(): JSX.Element {
  const [T, setT] = useState(525);
  const [P, setP] = useState(50);
  const [price, setPrice] = useState<Record<string, number>>({ ...PRICE_PLACEHOLDERS });

  const ov = useMemo(() => screenOverrides(T, P), [T, P]);
  const run = useMethodRun(SCREEN_WITNESS, ov, JSON.stringify([T, P]), "choupoSolve");
  const r = run.result;
  const runLive: EngineRun = { mode: "live", case: SCREEN_WITNESS, busy: run.busy };
  const runRecorded: EngineRun = { mode: "recorded", case: RECORD.case, commit: RECORD.engineCommit };

  const rows = ROUTES.map((rt) => {
    const dH = kpi(r, `stoich${rt.key}`, "dHrxn_kJ_per_mol");
    const nuP = rt.nu[PRODUCT] ?? 1;
    const K = kpi(r, `equil${rt.key}`, `Kp_route${rt.key}`);
    const xeq = kpi(r, `equil${rt.key}`, `conversion_route${rt.key}`);
    const comp = rt.gibbs ? compositionOf(r, rt.gibbs) : null;
    return {
      rt, gm: grossMargin(rt, price), ae: atomEconomy(rt), xeq, K,
      dHperMol: dH === null ? null : dH / nuP,
      yGibbs: comp ? (comp[PRODUCT] ?? null) : null,
      xPage: K === null ? null : equilibriumConversion(rt, Math.log(K), P),
    };
  });

  const waiting = run.err !== null ? (
    <Alert color="red" variant="light" title="The engine reported an error: its message, verbatim">
      <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{run.err}</Text>
    </Alert>
  ) : run.busy || r === null ? (
    <Group gap="sm" wrap="nowrap" align="center">
      <Loader size="xs" />
      <Text size="xs" c="dimmed">three equilibrium reactors, three conversion reactors and one Gibbs reactor</Text>
    </Group>
  ) : null;

  // ---- the figure: the screen, one row per route ---------------------------------
  const screen = (
    <Box p="xs" data-rs-screen="" style={CARD}>
      <OriginMark of="assumption" note="temperature and pressure set in the controls" />
      <Box mt={8} style={KNOB_GRID}>
        <KnobSlider knob={T_KNOB} value={T} onChange={setT} showWhy />
        <KnobSlider knob={P_KNOB} value={P} onChange={setP} showWhy />
      </Box>
      <Box mt={8}>{waiting}</Box>
      <OriginMark of={["engine", "page", "assumption"]} run={runLive}
        note="equilibrium conversion, K and heat of reaction, and the Gibbs outlet: the witness run in the browser (choupoSolve); margin and atom economy: the chapter's arithmetic on the stoichiometry and the placeholder prices below" />
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>route</Table.Th>
            <Table.Th>gross margin [€/kg]</Table.Th>
            <Table.Th>atom economy [%]</Table.Th>
            <Table.Th>equilibrium conversion [–], and K</Table.Th>
            <Table.Th>heat of reaction per mol methanol [kJ]</Table.Th>
            <Table.Th>methanol mole fraction at the Gibbs minimum</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map((w) => (
            <Table.Tr key={w.rt.key}>
              <Table.Td>
                <b>{w.rt.key}</b>, {w.rt.name}
                <Box><Tex src={w.rt.tex} mode="inline" /></Box>
              </Table.Td>
              <Table.Td>
                <Text size="xs" c={w.gm < 0 ? "red" : undefined} fw={w.gm < 0 ? 700 : 400}>{fmt(w.gm, 3)}</Text>
              </Table.Td>
              <Table.Td>{fmt(100 * w.ae, 0)} %</Table.Td>
              <Table.Td>
                {fmt(w.xeq, 3)}
                <Text size="xs" c="dimmed">K = {w.K === null ? "—" : w.K.toExponential(2)}</Text>
              </Table.Td>
              <Table.Td>{fmt(w.dHperMol, 1)}</Table.Td>
              <Table.Td>
                {w.rt.gibbs
                  ? <Text size="xs" c="red" fw={700}>y = {sci(w.yGibbs)}</Text>
                  : <Text size="xs" c="dimmed">the witness carries a Gibbs reactor for route C only</Text>}
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="sm" fw={600} mt={10}>Prices: placeholders, not market data</Text>
      <Box mt={6} style={{
        display: "grid", gap: 10,
        gridTemplateColumns: "repeat(auto-fit, minmax(min(190px, 100%), 1fr))",
      }}>
        {PRICE_KNOBS.map((k) => (
          <KnobSlider key={k.id} knob={k} value={price[k.id] ?? 0}
            onChange={(v) => setPrice((p) => ({ ...p, [k.id]: v }))} />
        ))}
      </Box>
      <PanelNote>
        Witness case <code>tutorials/{SCREEN_WITNESS}</code>, run by <code>choupoSolve</code> in the browser.
        The prices are not sent to the engine and are not market data.
      </PanelNote>
    </Box>
  );

  // ---- Example 1: gross margin and break-even prices -----------------------------
  const exampleMargin = (
    <Example n={1} title="Gross margin of the three routes and the prices at which it vanishes">
      <OriginMark of={["page", "assumption"]}
        note="the chapter's arithmetic on the molar masses of the catalogue and the placeholder prices set above" />
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>route</Table.Th>
            <Table.Th>raw material per kg methanol [kg/kg]</Table.Th>
            <Table.Th>gross margin [€/kg]</Table.Th>
            <Table.Th>methanol price at zero margin [€/kg]</Table.Th>
            <Table.Th>hydrogen price at zero margin [€/kg]</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map((w) => {
            const beH2 = breakEvenPrice(w.rt, "H2", price);
            return (
              <Table.Tr key={w.rt.key}>
                <Table.Td><b>{w.rt.key}</b></Table.Td>
                <Table.Td>{rawList(w.rt)}</Table.Td>
                <Table.Td>{fmt(w.gm, 3)}</Table.Td>
                <Table.Td>{fmt((price[PRODUCT] ?? NaN) - w.gm, 3)}</Table.Td>
                <Table.Td>{beH2 === null ? "no hydrogen consumed" : fmt(beH2, 2)}</Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </PanTable>
      <Text size="sm">
        Route B consumes 3 × {MW.H2!.toFixed(3)} / {MW.methanol!.toFixed(3)} = {fmt(rawPerProduct(ROUTES[1]!, "H2"), 3)} kg
        of hydrogen per kilogram of methanol against {fmt(rawPerProduct(ROUTES[0]!, "H2"), 3)} kg for route A, so the same hydrogen price costs B
        {" "}{fmt(rawPerProduct(ROUTES[1]!, "H2") / rawPerProduct(ROUTES[0]!, "H2"), 2)} times as much per kilogram of product.
        The margin of each route is the price of methanol less the cost column; the last two columns are the prices at which that
        margin is zero, the other prices held.
      </Text>
    </Example>
  );

  // ---- Example 2: atom economy ---------------------------------------------------
  const exampleAtom = (
    <Example n={2} title="Atom economy and co-product mass of the three routes">
      <OriginMark of="page" note="arithmetic on the stoichiometric coefficients and molar masses; no engine run" />
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>route</Table.Th>
            <Table.Th>reactant mass per kmol of reaction [kg]</Table.Th>
            <Table.Th>product mass [kg]</Table.Th>
            <Table.Th>atom economy [–]</Table.Th>
            <Table.Th>co-product per kg methanol [kg]</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {ROUTES.map((rt) => {
            const fed = Object.entries(rt.nu).reduce((a, [c, nu]) => a + (nu < 0 ? -nu * (MW[c] ?? NaN) : 0), 0);
            const prod = (rt.nu[PRODUCT] ?? 0) * MW[PRODUCT]!;
            return (
              <Table.Tr key={rt.key}>
                <Table.Td><b>{rt.key}</b></Table.Td>
                <Table.Td>{fmt(fed, 3)}</Table.Td>
                <Table.Td>{fmt(prod, 3)}</Table.Td>
                <Table.Td>{fmt(atomEconomy(rt), 3)}</Table.Td>
                <Table.Td>{fmt(coproductPerProduct(rt), 3)}</Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </PanTable>
      <Text size="sm">
        Routes A and C carry every atom of the feed into methanol. Route B forms 18.015 kg of water with each 32.042 kg of methanol;
        its reactant mass is 44.010 + 3 × 2.016 = 50.058 kg per kmol of reaction.
      </Text>
    </Example>
  );

  // ---- Example 3: the extent from K, against the engine ------------------------------
  const exampleExtent = (
    <Example n={3} title="Equilibrium conversion of the three routes: the engine's Newton iteration beside a bisection on its K">
      <OriginMark of={["engine", "page"]} run={runLive}
        note="K and the conversion are the equilibrium reactors' KPIs; the last column solves ln Q = ln K by bisection on the extent with the engine's K, the pressure ratio P/P° and the ideal-gas product of the chapter" />
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>route</Table.Th>
            <Table.Th>Σν</Table.Th>
            <Table.Th>K, engine</Table.Th>
            <Table.Th>conversion, engine</Table.Th>
            <Table.Th>conversion, bisection</Table.Th>
            <Table.Th>difference</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map((w) => (
            <Table.Tr key={w.rt.key}>
              <Table.Td><b>{w.rt.key}</b></Table.Td>
              <Table.Td>{sumNu(w.rt)}</Table.Td>
              <Table.Td>{w.K === null ? "—" : w.K.toExponential(3)}</Table.Td>
              <Table.Td>{fmt(w.xeq, 7)}</Table.Td>
              <Table.Td>{fmt(w.xPage, 7)}</Table.Td>
              <Table.Td>{w.xeq === null || w.xPage === null ? "—" : (w.xPage - w.xeq).toExponential(1)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <OriginMark of="engine" run={runRecorded}
        note={`stored run of the witness at its own controls, ${RECORD.T_K} K and ${RECORD.P_bar} bar`} />
      <PanTable>
        <Table.Thead>
          <Table.Tr><Table.Th>route</Table.Th><Table.Th>K</Table.Th><Table.Th>conversion</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          <Table.Tr><Table.Td><b>A</b></Table.Td><Table.Td>{RECORD.KpA}</Table.Td><Table.Td>{Number(RECORD.XA).toFixed(5)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td><b>B</b></Table.Td><Table.Td>{RECORD.KpB}</Table.Td><Table.Td>{Number(RECORD.XB).toFixed(5)}</Table.Td></Table.Tr>
        </Table.Tbody>
      </PanTable>
      <Text size="sm">
        The two live conversions are the same root of the same equation: the engine reaches it by Newton iteration on the logarithms of the amounts,
        the chapter by halving an interval, and the difference is the tolerance of the iteration. At {RECORD.P_bar} bar the pressure
        factor of route A is {RECORD.P_bar}⁻² = {(1 / (RECORD.P_bar * RECORD.P_bar)).toExponential(1)}, which is why a constant of
        about {RECORD.KpA} still gives a conversion of one half.
      </Text>
    </Example>
  );

  // ---- Example 4: the hand estimate of K -----------------------------------------------
  const exampleHand = (
    <Example n={4} title="Hand estimate of K from the formation data of the catalogue, beside the engine's K">
      <OriginMark of={["engine", "page"]} run={runLive}
        note="ΔH° and ΔS° at 298.15 K: the formation enthalpies and absolute entropies of the catalogue's records, summed over the coefficients; K by the constant-enthalpy, constant-entropy relation; engine K from the equilibrium reactor" />
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>route</Table.Th>
            <Table.Th>ΔH°₂₉₈ [kJ/mol]</Table.Th>
            <Table.Th>ΔS°₂₉₈ [J/(mol K)]</Table.Th>
            <Table.Th>ln K, hand estimate at T</Table.Th>
            <Table.Th>K, hand estimate</Table.Th>
            <Table.Th>K, engine</Table.Th>
            <Table.Th>ratio hand / engine</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map((w) => {
            const { dH, dS } = reaction298(w.rt);
            const lnK = lnKConstant(w.rt, T);
            return (
              <Table.Tr key={w.rt.key}>
                <Table.Td><b>{w.rt.key}</b></Table.Td>
                <Table.Td>{fmt(dH / 1000, 2)}</Table.Td>
                <Table.Td>{fmt(dS, 1)}</Table.Td>
                <Table.Td>{fmt(lnK, 2)}</Table.Td>
                <Table.Td>{Math.exp(lnK).toExponential(2)}</Table.Td>
                <Table.Td>{w.K === null ? "—" : w.K.toExponential(2)}</Table.Td>
                <Table.Td>{w.K === null ? "—" : fmt(Math.exp(lnK) / w.K, 2)}</Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </PanTable>
      <Text size="sm">
        The estimate sets the sign and the order of magnitude of ln K, and with it the verdict of the third filter for routes A and B, but not
        its digits: it omits the heat capacity of reaction, which the engine integrates from the heat capacities of the species. The distance
        between the two grows as T moves away from 298.15 K.
      </Text>
    </Example>
  );

  // ---- Example 5: the heat of reaction ------------------------------------------------------
  const exampleHeat = (
    <Example n={5} title="Heat of reaction per mole and per kilogram of methanol">
      <OriginMark of={["engine", "page"]} run={runLive}
        note="the engine's dHrxn at the reactor temperature (conversion reactor at X = 1), divided by the coefficient of methanol; the 298.15 K value: the catalogue's formation enthalpies summed over the coefficients" />
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>route</Table.Th>
            <Table.Th>ΔH per mol methanol at T, engine [kJ/mol]</Table.Th>
            <Table.Th>ΔH per mol methanol at 298.15 K, catalogue [kJ/mol]</Table.Th>
            <Table.Th>heat released per kg methanol at T [MJ/kg]</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map((w) => {
            const nuP = w.rt.nu[PRODUCT] ?? 1;
            return (
              <Table.Tr key={w.rt.key}>
                <Table.Td><b>{w.rt.key}</b></Table.Td>
                <Table.Td>{fmt(w.dHperMol, 2)}</Table.Td>
                <Table.Td>{fmt(reaction298(w.rt).dH / nuP / 1000, 2)}</Table.Td>
                <Table.Td>{w.dHperMol === null ? "—" : fmt(-w.dHperMol / MW[PRODUCT]!, 2)}</Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </PanTable>
      <Text size="sm">
        Route C is written for two moles of methanol: the reaction's enthalpy is divided by 2 for the per-mole figure. The change from the
        298.15 K value to the value at the reactor temperature is the integral of the heat capacity of reaction over the interval.
      </Text>
    </Example>
  );

  // ---- Example 6: the Gibbs outlet of route C -------------------------------------------------
  const comp = compositionOf(r, "outGibbsC"), compSingle = compositionOf(r, "outEquilC");
  const fIn = kpi(r, "gibbsC", "F_in_kmol_h");
  const fOut = kpi(r, "gibbsC", "F_out_kmol_h");
  const yCH4 = comp?.CH4 ?? null;
  const xCH4 = fIn !== null && fOut !== null && yCH4 !== null ? 1 - (fOut * yCH4) / (fIn * 2 / 3) : null;
  const gibbsRows = comp
    ? Object.entries(comp).filter(([, y]) => y > 1e-12).sort((a, b) => b[1] - a[1]) : [];
  const exampleGibbs = (
    <Example n={6} title="Outlet of the Gibbs reactor on the feed of route C">
      <OriginMark of={["engine", "page"]} run={runLive}
        note="outlet mole fractions of the witness's Gibbs reactor (every species of the case open); conversion of methane from the reactor's inlet and outlet flows and the methane mole fraction" />
      <PanTable>
        <Table.Thead>
          <Table.Tr><Table.Th>species</Table.Th><Table.Th>mole fraction in the outlet</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {gibbsRows.map(([c, y]) => (
            <Table.Tr key={c}><Table.Td>{c}</Table.Td><Table.Td>{sci(y)}</Table.Td></Table.Tr>
          ))}
          {gibbsRows.length === 0 && (
            <Table.Tr><Table.Td colSpan={2}>the outlet appears when the run has finished</Table.Td></Table.Tr>
          )}
        </Table.Tbody>
      </PanTable>
      <Text size="sm">
        Conversion of methane: 1 − F<sub>out</sub> y<sub>CH₄</sub> / (⅔ F<sub>in</sub>) = {fmt(xCH4, 3)}, against the bound
        n<sub>O₂</sub> / (2 n<sub>CH₄</sub>) = (⅓) / (2 × ⅔) = 0.250 that the oxygen sets for the combustion alone. The methane
        mole fraction of the outlet is a different quantity: the unburned methane is diluted by the water and carbon dioxide formed,
        and the stored run at {RECORD.T_K} K and {RECORD.P_bar} bar gives y(CH₄) = {RECORD.yCH4} and y(H₂O) = {RECORD.yWater}.
      </Text>
      <OriginMark of="engine" run={runRecorded}
        note={`stored run of the witness at its own controls, ${RECORD.T_K} K and ${RECORD.P_bar} bar: the two mole fractions above`} />
    </Example>
  );

  const related = (
    <Text size="sm">
      Related chapters:{" "}
      <Anchor component="button" type="button" onClick={() => setActiveMethodTool("reactor-ladder")}>
        the ladder of reactor models
      </Anchor>{" "}
      (the route that survives, from equilibrium limit to kinetic reactor) and{" "}
      <Anchor component="button" type="button" onClick={() => setActiveMethodTool("declared-pathways")}>
        declared pathways
      </Anchor>{" "}
      (selectivity as a declaration of the reactions the reactor may carry).
    </Text>
  );

  // ---- the chapter: one section per quantity, titled by it ---------------------------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: SCREEN_SECTIONS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The screen stands before its own text: its top is on the first screen.
    { id: "funnel", title: SCREEN_SECTIONS[0]!.title, pieces: [bench(screen), { kind: "step", n: 1 }] },
    section("margin", 2, bench(<KilogramFigure price={price} />), bench(exampleMargin)),
    section("atom", 3, bench(exampleAtom)),
    section("equilibrium", 4, bench(exampleExtent), bench(exampleHand)),
    section("heat", 5, bench(exampleHeat)),
    section("selectivity", 6, ...(comp && compSingle ? [bench(<OutletFigure single={compSingle} all={comp}
      mark={<OriginMark of="engine" run={runLive} note="the outlet streams of the equilibrium reactor of route C and of the Gibbs reactor on the same feed" />} />)] : []), bench(exampleGibbs)),
    section("select", 7),
    section("kinetics", 8, bench(related)),
  ];

  const xA = rows[0]!.xeq, xB = rows[1]!.xeq, xC = rows[2]!.xeq;
  const doc: LessonDoc = {
    form: "handbook",
    title: "Screening routes to a product",
    question: RS_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {xA !== null && xB !== null && xC !== null
            ? <>At {T} K and {P} bar the engine&apos;s equilibrium conversions are {fmt(xA, 3)} (A), {fmt(xB, 3)} (B) and {fmt(xC, 3)} (C).</>
            : <>The equilibrium conversions of the three routes at the temperature and pressure of the controls appear when the engine has finished.</>}
        </Text>
        <OriginMark of="engine" run={runLive} />
      </Group>
    ),
    steps: SCREEN_SECTIONS, quiz: SCREEN_QUIZ, limits: SCREEN_LIMITS,
    blocks,
  };
  return <LessonDocument tool="route-screening" doc={doc} />;
}
