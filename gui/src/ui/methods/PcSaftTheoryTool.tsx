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
  PC-SAFT -- a handbook chapter with a live engine (C535).  The chapter is the
  equation of state of src/thermo/equationOfState/PCSAFT.cpp: the reduced
  residual Helmholtz energy, its hard-chain, dispersion and association terms,
  and the derivatives that give pressure, density roots and fugacity
  coefficient.  The text is pcSaftTheoryLesson.ts.

  ORIGIN OF EVERY NUMBER.
    ENGINE, live: a `propertyScan1D` in pressure of the pure fluid on PCSAFT,
    run by `choupoProps` in the browser (Z under the vapour label), drawn in
    the figure.  Where the engine is not loaded the same points are read from
    the recorded run.
    ENGINE, recorded: gui/src/case/pcSaftRecorded.json, written by
    bin/curate/c535_pcsaft_record.py: the liquid roots at 298.15 K and 1 bar,
    the site fractions of the engine's construction-time verification, the
    recorded scans, and the flash20 golden, with the scratch case's name and the
    engine's commit.
    PAGE: gui/src/case/pcSaft.ts, the relations of PCSAFT.cpp written for one
    pure fluid; each example sets the page's result beside the engine's.

  Theory: \label{ch:pcsaft} in docs/theoryGuide.tex.
\*---------------------------------------------------------------------------*/

import { Suspense, lazy, useMemo, useState, type ComponentProps, type ReactNode } from "react";
import { Box, Group, Loader, SegmentedControl, Stack, Table, Text, Title } from "@mantine/core";

import { useEngineCsv } from "./engineBench.js";
import { KnobSlider, type PanelKnob } from "./knobPanel.js";
import { OriginMark, type EngineRun, type OriginKind } from "./origin.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  PCSAFT_LIMITS, PCSAFT_OPENING, PCSAFT_QUIZ, PCSAFT_STEPS,
} from "./pcSaftTheoryLesson.js";
import { Tex } from "./lessonStep.js";
import { ink, phaseInk } from "../../theme/inks";
import type { ExploreSpec } from "../../case/exploreSynth.js";
import {
  FLUID_IDS, RECORDED_RUN, RECORDS, R_GAS, crossParameters, liquidState, recordedScan,
  type FluidId,
} from "../../case/pcSaft.js";

// The lesson text and its quiz stay importable from the tool, as the quiz test reads them here.
export { PCSAFT_QUIZ, PCSAFT_STEPS };

const GRID = "var(--mantine-color-default-border)";
const T_LIQUID = 298.15;
const P_LIQUID_BAR = 1;
const K_BOLTZMANN = 1.380649e-23;

const SCAN = { fromBar: RECORDED_RUN.scanBar[0]!, toBar: RECORDED_RUN.scanBar[1]!, n: RECORDED_RUN.scanBar[2]! };
const TEMPERATURES: readonly number[] = RECORDED_RUN.temperatures_K;
const LIVE_CASE = "scratch propertyScan1D in P, pure fluid, vapour model PCSAFT";
const RECORDED: EngineRun = { mode: "recorded", case: RECORDED_RUN.case, commit: RECORDED_RUN.engineCommit };

const KIJ_KNOB: PanelKnob = {
  id: "kij", label: "Binary correction \\(k_{ij}\\) of the cross energy", min: 0, max: 0.1, step: 0.005,
  why: "The value of the correction at which the cross energy of the example is evaluated; "
    + "the engine's default for a binary that declares none is zero.",
};

const NAME: Readonly<Record<FluidId, string>> = { nHexane: "n-hexane", water: "water", ethanol: "ethanol" };

// ---- small layout helpers -----------------------------------------------------------

const f = (v: number, d = 3): string => v.toFixed(d);
const sci = (v: number, d = 4): string => v.toExponential(d);
const pct = (v: number): string => `${v >= 0 ? "+" : ""}${(100 * v).toFixed(2)} %`;

function M({ t }: { t: string }): JSX.Element {
  return <Tex src={t} mode="inline" />;
}

/** A worked example: its number, what it computes, and the origin of its numbers. */
function Example({ n, title, origin, run, originNote, children }: {
  n: number; title: string; origin: OriginKind | readonly OriginKind[];
  run?: EngineRun; originNote?: string; children: ReactNode;
}): JSX.Element {
  return (
    <Box px="sm" py="sm" data-example={n}
      style={{ border: `1px solid ${GRID}`, borderRadius: 6 }}>
      <Title order={5} mb={4}>Example {n}. {title}</Title>
      <Box mb={8}><OriginMark of={origin} note={originNote} run={run} /></Box>
      <Stack gap={10}>{children}</Stack>
    </Box>
  );
}

function Wide({ children }: { children: ReactNode }): JSX.Element {
  return <Box style={{ overflowX: "auto", maxWidth: "100%" }}>{children}</Box>;
}

/** The arithmetic of an example, one line per quantity, as monospace text. */
function Lines({ children }: { children: ReactNode }): JSX.Element {
  return (
    <Text size="sm" ff="monospace" data-example-arithmetic=""
      style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
      {children}
    </Text>
  );
}

// ---- the chart (plotly is deferred: it touches `self` at module load) ----------------

interface ChartSpec { title: string; x: string; y: string; traces: object[]; yRange?: [number, number] }

const Chart = lazy(async () => {
  const { Plot, PLOT_CONFIG, darkLayout } = await import("../plotting/plotly.js");
  type PlotData = ComponentProps<typeof Plot>["data"];
  function ChartInner({ spec }: { spec: ChartSpec }) {
    return (
      <Plot
        data={spec.traces as PlotData}
        layout={{
          ...darkLayout,
          margin: { ...darkLayout.margin, t: 44, l: 64 },
          title: { text: spec.title, font: { ...darkLayout.font, size: 13 } },
          xaxis: { ...darkLayout.xaxis, title: { text: spec.x } },
          yaxis: { ...darkLayout.yaxis, title: { text: spec.y },
            ...(spec.yRange ? { range: spec.yRange } : {}) },
          legend: { ...darkLayout.legend, orientation: "h" as const, x: 0, y: -0.28,
            xanchor: "left" as const },
        }}
        config={PLOT_CONFIG}
        style={{ width: "100%", height: "100%" }}
        useResizeHandler
      />
    );
  }
  return { default: ChartInner };
});

function ChartBox({ spec }: { spec: ChartSpec }): JSX.Element {
  return (
    <Box style={{ height: 340, minWidth: 0 }} data-pcsaft-chart="">
      <Suspense fallback={<Group gap={8} p="md"><Loader size="sm" />
        <Text size="sm" c="dimmed">loading the plot</Text></Group>}>
        <Chart spec={spec} />
      </Suspense>
    </Box>
  );
}

/** The engine's scan CSV: the pressure column (Pa) and Z. */
export function parseScanCsv(csv: string): { P_bar: number[]; Z: number[] } | null {
  const lines = csv.trim().split(/\r?\n/);
  const head = (lines[0] ?? "").split(",").map((h) => h.trim());
  const iP = head.indexOf("P"), iZ = head.indexOf("Z");
  if (iP < 0 || iZ < 0) return null;
  const P_bar: number[] = [], Z: number[] = [];
  for (const line of lines.slice(1)) {
    const c = line.split(",").map(Number);
    if (!Number.isFinite(c[iP]!) || !Number.isFinite(c[iZ]!)) return null;
    P_bar.push(c[iP]! / 1e5); Z.push(c[iZ]!);
  }
  return Z.length > 0 ? { P_bar, Z } : null;
}

// ---- the chapter ------------------------------------------------------------------------

export function PcSaftTheoryTool(): JSX.Element {
  const [fluid, setFluid] = useState<FluidId>("ethanol");
  const [T, setT] = useState<number>(400);
  const [kij, setKij] = useState(0);

  //  THE ENGINE, LIVE: Z under the vapour label along the chosen isotherm.
  const spec = useMemo<ExploreSpec>(() => ({
    components: [fluid], properties: ["Z"],
    axis: { variable: "P", from: SCAN.fromBar * 1e5, to: SCAN.toBar * 1e5, n: SCAN.n },
    state: { T, composition: { [fluid]: 1 } },
    equationOfState: { model: "PCSAFT" },
  }), [fluid, T]);
  const live = useEngineCsv(spec);
  const livePoints = useMemo(() => (live.csv ? parseScanCsv(live.csv) : null), [live.csv]);
  const rec = recordedScan(fluid, T);
  const engine = livePoints ?? rec;
  const engineRun: EngineRun = livePoints
    ? { mode: "live", case: LIVE_CASE, responds: ["Compressibility factor"], busy: live.busy, runKey: `${fluid}-${T}` }
    : RECORDED;
  const engineName = livePoints ? "engine, vapour root (run now)" : "engine, vapour root (recorded run)";
  const iLast = engine.Z.length - 1;

  const point = RECORDED_RUN.points[fluid];
  const st = liquidState(fluid, T_LIQUID, point.v_molar_liq);
  const rcd = RECORDS[fluid]!;

  // ---- the figure and its controls: first on the page -------------------------------------
  const figure = (
    <Box px="sm" py="sm" data-pcsaft-figure="" style={{ border: `1px solid ${GRID}`, borderRadius: 6 }}>
      <Group gap={14} align="center" wrap="wrap">
        <Group gap={8} align="center">
          <Text size="sm" fw={600}>Fluid</Text>
          <SegmentedControl size="xs" value={fluid} onChange={(v) => setFluid(v as FluidId)}
            data={FLUID_IDS.map((id) => ({ label: NAME[id], value: id }))} />
        </Group>
        <Group gap={8} align="center">
          <Text size="sm" fw={600}>Isotherm</Text>
          <SegmentedControl size="xs" value={String(T)} onChange={(v) => setT(Number(v))}
            data={TEMPERATURES.map((t) => ({ label: `${t} K`, value: String(t) }))} />
        </Group>
      </Group>
      <Box mt={6}>
        <OriginMark of="engine" run={engineRun}
          note="Z of the vapour-like density root along the isotherm: a propertyScan1D in pressure on PC-SAFT, run by choupoProps" />
      </Box>
      <ChartBox spec={{
        title: `${NAME[fluid]}, PC-SAFT, vapour root at ${T} K`, x: "pressure P [bar]", y: "compressibility factor Z",
        traces: [
          { type: "scatter", mode: "lines+markers", name: engineName, x: engine.P_bar, y: engine.Z,
            line: { color: phaseInk("vapour"), width: 2.5 }, marker: { size: 5 } },
          { type: "scatter", mode: "lines", name: "ideal gas, Z = 1", x: [engine.P_bar[0], engine.P_bar[iLast]],
            y: [1, 1], line: { color: ink("model"), width: 1.5, dash: "dash" } },
        ],
      }} />
      <Text size="xs" c="dimmed">
        Pure {NAME[fluid]} on PC-SAFT, {f(engine.P_bar[0]!, 1)} to {f(engine.P_bar[iLast]!, 1)} bar. The
        deficit of Z below one is the net attraction of the residual Helmholtz energy at the vapour
        density{rcd.scheme ? ", with the association term of a 2B fluid included" : ""}.
        {live.err ? ` The engine did not run in the browser (${live.err}); the points are the recorded run.` : ""}
      </Text>
    </Box>
  );

  // ---- Example 1: three fluids, parameters and liquid states -------------------------------------
  const example1 = (
    <Example n={1} title="Parameters and density roots of three fluids"
      origin={["engine", "reference"]} run={RECORDED}
      originNote="the segment parameters are the pcsaft blocks of the component records, as the engine read them; Z, Z_liquid and the molar volumes are the engine's propertyPoint at 298.15 K and 1 bar">
      <Wide>
        <Table withTableBorder withColumnBorders fz="sm" data-example-table="1">
          <Table.Thead><Table.Tr>
            <Table.Th>fluid</Table.Th><Table.Th>m</Table.Th><Table.Th>σ [Å]</Table.Th>
            <Table.Th>ε/k [K]</Table.Th><Table.Th>scheme</Table.Th>
            <Table.Th>Z, vapour root</Table.Th><Table.Th>Z, liquid root</Table.Th>
            <Table.Th>v of liquid [cm³/mol]</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {FLUID_IDS.map((id) => {
              const r = RECORDS[id]!, p = RECORDED_RUN.points[id];
              return (
                <Table.Tr key={id}>
                  <Table.Td>{NAME[id]}</Table.Td><Table.Td>{r.m}</Table.Td><Table.Td>{r.sigma_A}</Table.Td>
                  <Table.Td>{r.epsK}</Table.Td><Table.Td>{r.scheme ?? "none"}</Table.Td>
                  <Table.Td>{f(p.Z, 4)}</Table.Td><Table.Td>{sci(p.Z_liquid, 3)}</Table.Td>
                  <Table.Td>{f(p.v_molar_liq * 1e6, 2)}</Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="sm">
        At 298.15 K and 1 bar each fluid is a liquid, and the engine's vapour-like root is a
        metastable state of the same surface; the pressure of the stable liquid is
        {" "}<M t="P = \rho k T Z" /> with the small <M t="Z" /> of the liquid root. The liquid molar
        volumes are predicted from <M t="m" />, <M t="\sigma" /> and <M t="\varepsilon/k" /> alone for
        n-hexane, and with the association parameters for water and ethanol. Water, whose set is
        the published trade-off of a two-site fit, is the least accurate of the three in density.
      </Text>
    </Example>
  );

  // ---- Example 2: segment diameter, packing fraction, contact value -------------------------------
  const example2 = (
    <Example n={2} title="Segment diameter and packing fraction of the liquid root"
      origin={["page", "engine"]} run={RECORDED}
      originNote="the arithmetic is the page's, with the record's parameters; the number density comes from the engine's liquid molar volume at 298.15 K and 1 bar">
      <Lines>
        {`${NAME[fluid]}: m = ${rcd.m},  σ = ${rcd.sigma_A} Å,  ε/k = ${rcd.epsK} K,  T = ${T_LIQUID} K\n`}
        {`d = σ [1 − 0.12 exp(−3 ε/(kT))] = ${f(st.d, 4)} Å\n`}
        {`v (engine, liquid root) = ${sci(point.v_molar_liq, 5)} m³/mol  →  ρ = N_A/v = ${sci(st.rho_A3, 4)} Å⁻³\n`}
        {`ζ₂ = (π/6) ρ m d² = ${f(st.z2, 4)} Å⁻¹     η = ζ₃ = (π/6) ρ m d³ = ${f(st.z3, 4)}\n`}
        {`g_hs(d) = 1/(1−η) + (d/2) 3ζ₂/(1−η)² + (d/2)² 2ζ₂²/(1−η)³ = ${f(st.g, 3)}`}
      </Lines>
      <Text size="sm">
        The packing fraction of the liquid root, {f(st.z3, 3)}, lies below the closest-packing bound 0.74 of
        the engine's density scan. The contact value {f(st.g, 2)} multiplies the bonding strength of the
        association term in Example 4 and, through its logarithm, the chain correction of the
        hard-chain term.
      </Text>
    </Example>
  );

  // ---- Example 3: cross parameters of a binary -------------------------------------------------
  const nh = RECORDS.nHexane!, et = RECORDS.ethanol!;
  const cross = crossParameters(nh, et, kij);
  const cross0 = crossParameters(nh, et, 0);
  const example3 = (
    <Example n={3} title="Cross parameters of the n-hexane and ethanol pair"
      origin="page"
      originNote="the page's arithmetic on the two records' segment parameters and the combining rules of the dispersion term">
      <KnobSlider knob={KIJ_KNOB} value={kij} onChange={setKij} showWhy />
      <Lines>
        {`σ_ij = (σ_i + σ_j)/2 = (${nh.sigma_A} + ${et.sigma_A})/2 = ${f(cross.sigma_A, 4)} Å\n`}
        {`ε_ij/k = sqrt(ε_i ε_j)/k (1 − k_ij) = sqrt(${nh.epsK} × ${et.epsK}) (1 − ${f(kij, 3)}) = ${f(cross.epsK, 2)} K\n`}
        {`at k_ij = 0: ε_ij/k = ${f(cross0.epsK, 2)} K`}
      </Lines>
      <Text size="sm">
        With no declared correction the pair keeps the cross energy of the geometric mean,
        {" "}{f(cross0.epsK, 2)} K, which lies between the two components' own {nh.epsK} K and
        {" "}{et.epsK} K; a positive <M t="k_{ij}" /> lowers it in proportion. The chain lengths and
        the cross diameter enter the two composition averages of the dispersion term with
        {" "}<M t="\sigma_{ij}^{3}" /> as weight.
      </Text>
    </Example>
  );

  // ---- Example 4: association, page and engine ------------------------------------------------------
  const assocRows = (["water", "ethanol"] as const).map((id) => {
    const s = liquidState(id, T_LIQUID, RECORDED_RUN.points[id].v_molar_liq);
    const e = RECORDED_RUN.assoc[id];
    return { id, s, e };
  });
  const example4 = (
    <Example n={4} title="Site fractions of liquid water and ethanol"
      origin={["page", "engine"]} run={RECORDED}
      originNote="the page's closed form for a pure 2B fluid, at the engine's liquid number density, beside the X^A and a_assoc the engine's construction-time verification printed">
      <Lines>
        {assocRows.map(({ id, s }) =>
          `${NAME[id]}: ρ = ${sci(s.rho_A3, 4)} Å⁻³,  g_hs = ${f(s.g, 3)},  Δ = g σ³ κ [exp(ε_AB/kT) − 1] = ${f(s.delta, 1)} Å³,  ρΔ = ${f(s.rho_A3 * s.delta, 1)}\n`
          + `    X = [−1 + sqrt(1 + 4ρΔ)]/(2ρΔ) = ${f(s.X, 6)},  ã_assoc = 2 (ln X − X/2) + 1 = ${f(s.aAssoc, 4)}`).join("\n")}
      </Lines>
      <Wide>
        <Table withTableBorder withColumnBorders fz="sm" data-example-table="4">
          <Table.Thead><Table.Tr>
            <Table.Th>fluid</Table.Th><Table.Th>X, page</Table.Th><Table.Th>X, engine</Table.Th>
            <Table.Th>ã_assoc, page</Table.Th><Table.Th>ã_assoc, engine</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {assocRows.map(({ id, s, e }) => (
              <Table.Tr key={id}>
                <Table.Td>{NAME[id]}</Table.Td><Table.Td>{f(s.X, 6)}</Table.Td><Table.Td>{e.X_A}</Table.Td>
                <Table.Td>{f(s.aAssoc, 4)}</Table.Td><Table.Td>{e.a_assoc}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="sm">
        Only {pct(assocRows[0]!.s.X).replace("+", "")} of the water sites are free at 298.15 K: the liquid is
        almost completely hydrogen bonded in this model. The closed form of the page and the iteration of
        the engine agree to the digits the engine prints, which is the oracle the engine's own
        verification applies to a pure 2B fluid.
      </Text>
    </Example>
  );

  // ---- Example 5: the two roots at one state ------------------------------------------------------------
  const RT = R_GAS * T_LIQUID, P5 = P_LIQUID_BAR * 1e5;
  const vVap = point.Z * RT / P5, vLiq = point.Z_liquid * RT / P5;
  const rhoVap = 6.02214076e23 / point.v_molar, Pback = rhoVap * K_BOLTZMANN * T_LIQUID * point.Z;
  const example5 = (
    <Example n={5} title="Two density roots of one fluid at one state"
      origin={["page", "engine"]} run={RECORDED}
      originNote="the compressibility factors are the engine's propertyPoint at 298.15 K and 1 bar; the volumes and the pressure are the page's arithmetic on them">
      <Lines>
        {`${NAME[fluid]}, ${T_LIQUID} K, ${P_LIQUID_BAR} bar (engine):  Z(vapour root) = ${f(point.Z, 5)},  Z(liquid root) = ${sci(point.Z_liquid, 4)}\n`}
        {`v = Z R T / P:  vapour root ${sci(vVap, 4)} m³/mol (engine ${sci(point.v_molar, 4)}),  liquid root ${sci(vLiq, 4)} m³/mol (engine ${sci(point.v_molar_liq, 4)})\n`}
        {`P = ρ k T Z at the vapour root, ρ = N_A/v:  ${f(Pback / 1e5, 5)} bar`}
      </Lines>
      <Text size="sm">
        The two roots satisfy the one pressure equation at {P_LIQUID_BAR} bar; their volumes differ by a factor of
        {" "}{f(point.v_molar / point.v_molar_liq, 0)}. The vapour-like root is metastable here, and which of the two
        states the fluid occupies is decided by the fugacity, the flash's calculation. A third, unstable root lies
        between them where the pressure would fall on compression.
      </Text>
    </Example>
  );

  // ---- Example 6: the mixture witness ----------------------------------------------------------------------
  const fl = RECORDED_RUN.flash20;
  const example6 = (
    <Example n={6} title="A predictive mixture flash against a fitted one"
      origin={["engine", "reference"]} run={{ mode: "recorded", case: fl.case, commit: RECORDED_RUN.engineCommit }}
      originNote="the K-values and the vapour fraction are the stored results of the case, as the engine printed them; the 0.0044 is a quoted earlier result, not run again for this page">
      <Wide>
        <Table withTableBorder withColumnBorders fz="sm" data-example-table="6">
          <Table.Thead><Table.Tr>
            <Table.Th>ethanol-water, {fl.T_K} K, 1 atm</Table.Th><Table.Th>V/F</Table.Th>
            <Table.Th>K, ethanol</Table.Th><Table.Th>K, water</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr><Table.Td>PC-SAFT, all k_ij zero</Table.Td><Table.Td>{f(fl.PCSAFT.V_over_F, 3)}</Table.Td>
              <Table.Td>{f(fl.PCSAFT.K_ethanol, 2)}</Table.Td><Table.Td>{f(fl.PCSAFT.K_water, 3)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>NRTL, fitted pair</Table.Td><Table.Td>{f(fl.NRTL.V_over_F, 3)}</Table.Td>
              <Table.Td>{f(fl.NRTL.K_ethanol, 3)}</Table.Td><Table.Td>{f(fl.NRTL.K_water, 3)}</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="sm">
        The prediction and the fit differ by a factor of {f(fl.PCSAFT.K_ethanol / fl.NRTL.K_ethanol, 1)} in the
        ethanol K-value and by {pct(Math.abs(fl.PCSAFT.K_water / fl.NRTL.K_water - 1))} in the water K-value; the fitted
        model is itself a regression of ethanol-water data and not a measurement at this state, so the table
        measures the distance between a prediction and a fit. The same case, run with water entered as 4C, returned
        a water K-value of 0.0044 while the pure-water density passed.
      </Text>
    </Example>
  );

  // ---- the chapter: one section per quantity, titled by it ---------------------------------------------
  const bench = (node: ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: PCSAFT_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "residual-helmholtz", title: PCSAFT_STEPS[0]!.title,
      pieces: [bench(figure), { kind: "step", n: 1 }, bench(example1)] },
    section("hard-chain", 2, bench(example2)),
    section("dispersion", 3, bench(example3)),
    section("association", 4, bench(example4)),
    section("roots-and-fugacity", 5, bench(example5)),
    section("parameter-sets", 6, bench(example6)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "PC-SAFT equation of state",
    question: PCSAFT_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {NAME[fluid]} at {T} K and {f(engine.P_bar[iLast]!, 1)} bar: Z = {f(engine.Z[iLast]!, 4)} on the vapour root.
        </Text>
        <OriginMark of="engine" run={engineRun} />
      </Group>
    ),
    steps: PCSAFT_STEPS, quiz: PCSAFT_QUIZ, limits: PCSAFT_LIMITS,
    blocks,
  };
  return <LessonDocument tool="pcsaft-theory" doc={doc} />;
}
