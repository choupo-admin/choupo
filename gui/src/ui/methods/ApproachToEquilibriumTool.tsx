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
  ApproachToEquilibriumTool -- the Gibbs reactor and the temperature approach.

  THE PAGE IS A HANDBOOK CHAPTER WITH A LIVE ENGINE (C535).  The figure and its
  controls stand first; the eight sections of `approachToEquilibriumLesson`
  follow, each with its worked example drawn from the same two runs; the
  problems and the limits close.  The two knobs live in a column beside the
  readout.

  WHAT THE INTERACTIVE IS, and it is the one design decision on this page.
  A slider that writes `temperatureApproach` into a dict is IMPOSSIBLE here,
  and the reason is a contract rather than an omission: methodRun's override
  channel replaces the NUMBER of a DECLARED scalar and deliberately cannot add
  a key ("a knob that needs one is a knob the witness case should declare"),
  and -- measured 2026-09-25 -- no case in the corpus then declared an
  approach of any kind (`ammoniaReactor03_equilibriumApproach` declares one since that
  day; it runs at 200 bar under SRK, where the equivalence below does NOT
  hold, so it is named in the prose and is not a witness).

  THE SIGN IS THE ENGINE'S (ruled 2026-09-26).  A case declares
  `temperatureApproach` as a MAGNITUDE; a negative value is refused by name
  (GibbsReactor::solve), and the engine assigns the direction from the
  isothermal enthalpy change between the feed and its true equilibrium at the
  physical T (`GibbsReactor::approachDirection`).  This panel reads
  the SAME quantity the same way -- on these witnesses the feed and the
  reactor share a temperature, so the published `Q_kW` IS that isothermal
  change -- and moves the second run in the direction the engine would take.
  The other direction is still SHOWN, on request, because seeing the model
  beat its own equilibrium is the lesson; it is labelled as the direction the
  engine never takes, and this panel can only show it because it runs the
  case at a different temperature rather than declaring an approach.

  So the panel runs the SAME case TWICE, at T and at T + dT, and reads the
  composition off the second.  That is not a stand-in for the engine's
  approach; ON THESE TWO WITNESSES IT IS THE SAME COMPUTATION.  The outlet
  composition depends on the evaluation temperature ONLY through `g_over_RT`
  and, under a real equation of state, through ln(phi_i) -- the residual in
  gibbsGasSolve is built from `g_eff`, `ln_P` and the atom matrix alone
  (gibbsGasSolve in GibbsMethod.cpp).  Both witnesses run at 1 bar with
  `fugacityModel idealGas`, so phi = 1, `g_eff == g_over_RT`, and shifting the
  whole solve temperature and shifting only the chemistry are the same
  arithmetic.  VERIFIED against the native binary before this file was
  written, not argued:

      gibbs01_water_gas_shift, T = 800 K
        run at 850 K                     y_CO  = 0.182409956137
        temperatureApproach 50 at 800 K  y_CO  = 0.182409956137
      gibbs02_steam_reforming, T = 1000 K
        run at 1050 K                    y_CH4 = 0.000698983877988
        temperatureApproach 50 at 1000 K y_CH4 = 0.000698983877988

  The same comparison on gibbs10_ammonia_fugacity (200 bar, SRK) does NOT
  agree -- 0.280059 against 0.281596 -- which is why that case is named in the
  prose and is NOT a witness here.  The divergence IS the third caveat.

  THE FEED TEMPERATURE MOVES WITH THE REACTOR, and that is what makes `Q_kW`
  readable.  GibbsReactor::solve publishes `Q_kW = H_out - H_in` with H_in at
  the FEED temperature, so with a feed left behind it carries sensible heat and
  its sign stops being the thermicity (measured: the shift reactor at 1200 K
  with an 800 K feed reports +2.04 kW and is exothermic).  With both at the
  same T it is the isothermal reaction duty and its sign is exactly the sign of
  the transformation's enthalpy change.  The composition is untouched by this
  -- verified byte-identical on both witnesses -- because in isothermal mode
  the feed temperature reaches nothing but H_in.

  ZERO PHYSICS IN TYPESCRIPT.  Everything on the readout is an engine KPI.
  The only arithmetic is ONE subtraction between two published numbers and two
  sign reads, and the drawing plots exactly the two points that were computed
  and draws no curve between them, because no third point exists.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";

import {
  Alert, Anchor, Badge, Box, Group, Loader, SegmentedControl, Stack, Table, Text, Title,
} from "@mantine/core";

import { useMethodRun, type DictOverride } from "../../case/methodRun.js";
import { KnobSlider, PanelNote, type PanelKnob } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  APPROACH_LIMITS, APPROACH_OPENING, APPROACH_QUIZ, APPROACH_STEPS,
} from "./approachToEquilibriumLesson.js";
import { OriginMark, type EngineRun } from "./origin.js";
import { setActiveMethodTool } from "./registry.js";

const INK = "var(--mantine-color-dimmed)";
const GRID = "var(--mantine-color-default-border)";
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

/** One witness: a bundled Gibbs case, the unit whose KPI row is
 *  read, and the ONE published mole fraction that measures how far the
 *  transformation went.
 *
 *  `moreIsMoreConverted` is a DECLARATION about what the species is, not a
 *  computation: CO2 is a shift PRODUCT so more of it is more conversion, and
 *  CH4 is the reformer's unconverted FEED so less of it is.  Both readings are
 *  the witness case's own framing, in its own header.  Nothing here derives a
 *  conversion; the chapter compares one published number with itself at two
 *  temperatures. */
export interface ApproachWitness {
  id: string;
  label: string;
  /** Bundled tutorial identifier (no leading `tutorials/`). */
  witness: string;
  /** The unit name the case declares — the key into `result.kpis`. */
  unit: string;
  reaction: string;
  /** What the case declares, and why the equivalence above is exact here. */
  conditions: string;
  T0: number;
  Tmin: number;
  Tmax: number;
  metricKpi: string;
  metricLabel: string;
  moreIsMoreConverted: boolean;
}

//  Named consts rather than array literals so `?? WGS` resolves to a witness
//  and not to `ApproachWitness | undefined`: this tree compiles with
//  `noUncheckedIndexedAccess`, and a `[0]` fallback is exactly what that flag
//  exists to reject.
const WGS: ApproachWitness = {
  id: "wgs",
  label: "Water–gas shift",
  witness: "steady/gibbs/gibbs01_water_gas_shift",
  unit: "wgs",
  reaction: "CO + H₂O ⇌ CO₂ + H₂",
  conditions: "1 bar, fugacityModel idealGas, equimolar CO/steam feed",
  T0: 800, Tmin: 600, Tmax: 1200,
  metricKpi: "y_CO2",
  metricLabel: "equilibrium CO₂ mole fraction (the product)",
  moreIsMoreConverted: true,
};

const REFORMING: ApproachWitness = {
  id: "reforming",
  label: "Methane steam reforming",
  witness: "steady/gibbs/gibbs02_steam_reforming",
  unit: "reformer",
  reaction: "CH₄ + H₂O ⇌ CO + 3 H₂, with the shift on the same catalyst",
  conditions: "1 bar, fugacityModel idealGas, steam-to-carbon 3",
  T0: 1000, Tmin: 800, Tmax: 1300,
  metricKpi: "y_CH4",
  metricLabel: "equilibrium methane slip (the unconverted feed)",
  moreIsMoreConverted: false,
};

export const APPROACH_WITNESSES: readonly ApproachWitness[] = [WGS, REFORMING];

/** The two dict scalars one run writes: the reactor's evaluation temperature
 *  and the feed's, held together so `Q_kW` stays the isothermal reaction duty
 *  (see the header).  Both slots declare `K`, and the unit is asserted rather
 *  than assumed — methodRun refuses a mismatch by name. */
export function approachOverrides(T_K: number): DictOverride[] {
  return [
    { file: "system/flowsheetDict", key: "T", value: T_K, unit: "K" },
    { file: "0/feed", key: "T", value: T_K, unit: "K" },
  ];
}

/** Which way a declared approach has moved this reactor, from the ONE metric
 *  the witness declares.  `null` when there is nothing to compare.
 *
 *  This is a COMPARISON OF TWO ENGINE NUMBERS under a declared direction, and
 *  it is the whole of the tool's arithmetic.  It never asks what the reaction
 *  is, never reads an enthalpy and never forms a conversion. */
export type ApproachVerdict = "equilibrium" | "short" | "beyond";

export function verdictOf(
  base: number | null, shifted: number | null, dT: number,
  moreIsMoreConverted: boolean,
): ApproachVerdict | null {
  if (base === null || shifted === null) return null;
  if (dT === 0) return "equilibrium";
  const progressBase = moreIsMoreConverted ? base : -base;
  const progressShifted = moreIsMoreConverted ? shifted : -shifted;
  if (progressShifted === progressBase) return "equilibrium";
  return progressShifted < progressBase ? "short" : "beyond";
}

/** The thermicity WORD the engine's own duty carries, or null when the run
 *  published none.  Sign convention is GibbsReactor::solve — `Q_kW` is heat
 *  ADDED to the process to hold T, so a negative duty is heat removed. */
export function thermicityOf(Q_kW: number | null):
  "exothermic" | "endothermic" | "thermally neutral" | null {
  if (Q_kW === null) return null;
  if (Q_kW < 0) return "exothermic";
  if (Q_kW > 0) return "endothermic";
  return "thermally neutral";
}

/** The sign the ENGINE assigns, from the thermicity alone (step 4): the
 *  same rule `GibbsReactor::approachDirection` applies -- T + |ΔT| for an
 *  exothermic transformation, T − |ΔT| for an endothermic one, and `null`
 *  where it cannot decide (the engine then takes + and says so). */
export function engineSignOf(
  t: ReturnType<typeof thermicityOf>,
): "positive" | "negative" | null {
  if (t === "exothermic") return "positive";
  if (t === "endothermic") return "negative";
  return null;
}

/** The magnitude knob.  Its floor is 0 because the engine's is: a negative
 *  `temperatureApproach` is refused by name (GibbsReactor::solve), so a
 *  slider that offered one would show a declaration the engine rejects. */
export const DT_KNOB: PanelKnob = {
  id: "dT", label: "approach magnitude |ΔT|; the engine assigns the direction",
  min: 0, max: 100, step: 5, unit: "K",
  why: "The case declares only the distance of the outlet from equilibrium.  The engine reads the "
    + "thermicity of the transformation of the feed at the physical T and evaluates the chemistry at "
    + "T + |ΔT| for an exothermic transformation and at T − |ΔT| for an endothermic one.  The readout "
    + "names the direction taken; the switch shows the opposite direction, which the engine does not take.",
};

export type DirectionShown = "engine" | "other";

function fmt(v: number | null | undefined, digits: number): string {
  return v === null || v === undefined || !Number.isFinite(v) ? "—" : v.toFixed(digits);
}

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
  <Text size="sm" c="dimmed">The example is evaluated once both runs of the engine are in hand.</Text>
);

export function ApproachToEquilibriumTool(): JSX.Element {
  const [witnessId, setWitnessId] = useState(WGS.id);
  const w = APPROACH_WITNESSES.find((x) => x.id === witnessId) ?? WGS;
  const [T, setT] = useState(WGS.T0);
  const [dTmag, setDTmag] = useState(50);
  const [shown, setShown] = useState<DirectionShown>("engine");

  //  A witness swap carries its own base temperature: 800 K is inside the
  //  reformer's window but is not its case, and a slider left behind would
  //  silently run the second case at the first one's condition.
  const onWitness = (id: string) => {
    const next = APPROACH_WITNESSES.find((x) => x.id === id);
    if (!next) return;
    setWitnessId(id);
    setT(next.T0);
  };

  const Tbase = Math.min(Math.max(T, w.Tmin), w.Tmax);

  //  The base run comes first: the direction is READ off it, exactly as the
  //  engine reads the direction off its own dT = 0 probe.
  const baseOv = useMemo(() => approachOverrides(Tbase), [Tbase]);
  const baseRun = useMethodRun(
    w.witness, baseOv, JSON.stringify([w.id, Tbase]), "choupoSolve");

  const rowOf = (r: typeof baseRun) => r.result?.kpis?.[w.unit] ?? null;
  const pick = (r: typeof baseRun, key: string): number | null => {
    const v = rowOf(r)?.[key];
    return typeof v === "number" && Number.isFinite(v) ? v : null;
  };

  const Q_kW = pick(baseRun, "Q_kW");
  const thermicity = thermicityOf(Q_kW);
  const engineSign = engineSignOf(thermicity);
  //  Undecidable -> + is the engine's announced default (approachDirection).
  const engineDir = engineSign === "negative" ? -1 : +1;
  const dT = (shown === "engine" ? engineDir : -engineDir) * dTmag;
  const Tshift = Tbase + dT;

  const shiftOv = useMemo(() => approachOverrides(Tshift), [Tshift]);
  const shiftRun = useMethodRun(
    w.witness, shiftOv, JSON.stringify([w.id, Tshift]), "choupoSolve");

  const metricBase = pick(baseRun, w.metricKpi);
  const metricShift = pick(shiftRun, w.metricKpi);

  const verdict = verdictOf(metricBase, metricShift, dT, w.moreIsMoreConverted);

  const busy = baseRun.busy || shiftRun.busy;
  const err = baseRun.err ?? shiftRun.err;

  const live: EngineRun = { mode: "live", case: w.witness, busy, runKey: `${w.id}:${Tbase}:${Tshift}` };

  // ---- the drawing: exactly the two points that were computed --------------
  //  No curve, no interpolation, no third point.  The axis spans the two
  //  evaluation temperatures and the two published values, so the arrow's
  //  direction is the only claim it makes and that claim is a subtraction.
  const chart = (() => {
    if (metricBase === null || metricShift === null) return null;
    const W = 460, H = 220, L = 66, Rr = 18, Tp = 18, B = 42;
    const tLo = Math.min(Tbase, Tshift), tHi = Math.max(Tbase, Tshift);
    const tSpan = tHi - tLo || 1;
    const vLo = Math.min(metricBase, metricShift);
    const vHi = Math.max(metricBase, metricShift);
    const vSpan = vHi - vLo || Math.max(vHi, 1e-6);
    const px = (t: number) =>
      L + ((t - (tLo - 0.25 * tSpan)) / (1.5 * tSpan)) * (W - L - Rr);
    const py = (v: number) =>
      H - B - ((v - (vLo - 0.25 * vSpan)) / (1.5 * vSpan)) * (H - Tp - B);
    const x0 = px(Tbase), y0 = py(metricBase);
    const x1 = px(Tshift), y1 = py(metricShift);
    return (
      <svg viewBox={`0 0 ${W} ${H}`} width="100%"
        preserveAspectRatio="xMidYMid meet" role="img"
        aria-label="the two computed equilibrium points">
        <line x1={L} y1={H - B} x2={W - Rr} y2={H - B}
          stroke={GRID} strokeWidth={1} />
        <line x1={L} y1={Tp} x2={L} y2={H - B} stroke={GRID} strokeWidth={1} />
        <text x={(W + L) / 2} y={H - 8} fontSize={11} fill={INK}
          textAnchor="middle">evaluation temperature [K]</text>
        <text x={12} y={Tp + 10} fontSize={11} fill={INK}>{w.metricKpi}</text>
        {dT !== 0 && (
          <line x1={x0} y1={y0} x2={x1} y2={y1} stroke={GRID}
            strokeWidth={1.5} strokeDasharray="4 3" />
        )}
        <circle cx={x0} cy={y0} r={5} fill="var(--mantine-color-blue-6)" />
        <circle cx={x1} cy={y1} r={5} fill="var(--mantine-color-orange-6)" />
        <text x={x0} y={y0 - 10} fontSize={10} fill={INK} textAnchor="middle">
          T = {Tbase.toFixed(0)} K
        </text>
        <text x={x1} y={y1 + 18} fontSize={10} fill={INK} textAnchor="middle">
          T {dT < 0 ? "−" : "+"} |ΔT| = {Tshift.toFixed(0)} K
        </text>
      </svg>
    );
  })();

  const controls = (
    <>
      <OriginMark of="assumption" set={["reactor temperature T", "approach magnitude |ΔT|", "direction shown"]} />
      <KnobSlider
        knob={{
          id: "T", label: "reactor temperature T, the physical one",
          min: w.Tmin, max: w.Tmax, step: 10, unit: "K",
          why: "The temperature at which the outlet stream leaves and at which the enthalpy is priced.  "
            + "A declared approach does not move it.",
        }}
        value={Tbase} onChange={setT} showWhy />
      <KnobSlider knob={DT_KNOB} value={dTmag} onChange={setDTmag} showWhy />
      <Text size="xs" fw={600} mt={4}>direction shown</Text>
      <SegmentedControl size="xs" fullWidth value={shown}
        onChange={(v) => setShown(v as DirectionShown)}
        data={[
          { value: "engine", label: "the engine's" },
          { value: "other", label: "the opposite" },
        ]} />
      <PanelNote>
        Two runs of <code>tutorials/{w.witness}</code> by <code>choupoSolve</code> in the browser: one at T and
        one at T ± |ΔT|, the sign read from the isothermal duty of the first run as the engine reads it from
        its own probe.  No temperatureApproach is written into a dictionary; the composition of the second
        run is that of a declared approach on this witness, and its temperature and duty are not.  The
        Q_kW shown is that of the first run and serves for its sign.  Case: {w.conditions}.
      </PanelNote>
    </>
  );

  const readout = (
    <Box>
      <Group gap="xs" wrap="wrap" mb={8}>
        <Badge variant="light" color="blue" tt="none">
          at T = {Tbase.toFixed(0)} K · {w.metricKpi} = {fmt(metricBase, 6)}
        </Badge>
        <Badge variant="light" color="orange" tt="none">
          at T {dT < 0 ? "−" : "+"} |ΔT| = {Tshift.toFixed(0)} K · {w.metricKpi} = {fmt(metricShift, 6)}
        </Badge>
        <Badge variant="light" color="gray" tt="none">
          Q_kW at T = {fmt(Q_kW, 3)} kW
        </Badge>
      </Group>
      <Text size="sm">
        {thermicity === null
          ? "The run published no duty, so the thermicity is not named."
          : (
            <>
              The isothermal duty of the engine is <b>{fmt(Q_kW, 3)} kW</b>
              {thermicity === "thermally neutral"
                ? <>: no heat crosses the boundary to hold T, the transformation is {thermicity}, the
                    thermicity decides no direction, and the engine takes T + |ΔT| and says so.</>
                : (
                  <>
                    : heat is {Q_kW !== null && Q_kW < 0 ? "removed" : "added"} to hold T, the
                    transformation is {thermicity}
                    {engineSign
                      ? <>, and the engine assigns T {engineSign === "positive" ? "+" : "−"} |ΔT|
                          {shown === "other" ? "; the figure shows the opposite direction." : "."}</>
                      : "."}
                  </>
                )}
            </>
          )}
      </Text>
      <Text size="sm" mt={6}>
        {verdict === null
          ? "The two runs are in progress."
          : verdict === "equilibrium"
            ? "ΔT = 0: the two runs are the same computation, and the outlet is true equilibrium."
            : verdict === "short"
              ? "This ΔT places the reported outlet short of the equilibrium at the physical T, as a bed in "
                + "service does and as the parameter is intended to do."
              : "This direction reports an outlet beyond the equilibrium that the same model computes at the "
                + "physical T.  The feed of both witnesses lies on the reactant side, and for a single "
                + "dominant reaction such an outlet is thermodynamically impossible."}
      </Text>
      {verdict === "beyond" && (
        <Alert color="yellow" variant="light" mt={8}
          title="Direction that the engine does not assign">
          A case declares only a magnitude and the engine assigns the sign from the thermicity shown above; a
          negative temperatureApproach stops the run with the key named.  A Gibbs reactor is given no
          reactions, so it reads the thermicity of the one extent it has, the transformation from its own
          feed to the equilibrium at T, solved once more before the shifted solve
          (<code>GibbsReactor::approachDirection</code>).  The figure shows the opposite direction because it
          runs the case at another temperature and declares no approach.
        </Alert>
      )}
    </Box>
  );

  const figureBench = (
    <Stack gap="xs" data-card="approach-figure">
      <Text size="xs" c={INK}>
        {w.label}: {w.reaction}.  The {w.metricLabel} at the physical temperature T and at the temperature of the
        chemistry T ± |ΔT|, one engine run each.  The drawing carries the two computed points; the
        dashed line joins them and is not the equilibrium curve.
      </Text>
      <SegmentedControl fullWidth value={witnessId} onChange={onWitness}
        data={APPROACH_WITNESSES.map((x) => ({ value: x.id, label: x.label }))} />
      {err && (
        <Alert color="red" variant="light" title="The engine stopped the run">
          <Text size="sm">{err}</Text>
        </Alert>
      )}
      <Box style={{ display: "grid", gap: 14, gridTemplateColumns: "minmax(200px, 250px) 1fr" }}>
        <Stack gap={8}>{controls}</Stack>
        <Box style={{ minWidth: 0 }}>
          <OriginMark of="engine" run={live}
            note="two runs of the named case by choupoSolve, at T and at the shifted temperature, with the feed temperature set equal to the reactor temperature" />
          {busy && (
            <Group gap="sm" wrap="nowrap" align="center" mb={6}>
              <Loader size="xs" />
              <Text size="xs" c="dimmed">two Gibbs minimizations in progress</Text>
            </Group>
          )}
          {chart}
          {readout}
        </Box>
      </Box>
    </Stack>
  );

  // ---- the worked examples: every number is read from the two runs ---------
  const rowBase = rowOf(baseRun);
  const rowShift = rowOf(shiftRun);
  const yKeys = rowBase
    ? Object.keys(rowBase).filter((k) => k.startsWith("y_") && typeof rowBase[k] === "number")
    : [];
  const lamKeys = rowBase
    ? Object.keys(rowBase).filter((k) => k.startsWith("lambda_") && typeof rowBase[k] === "number")
    : [];
  const N_in = pick(baseRun, "N_in_mol_s");
  const N_out = pick(baseRun, "N_out_mol_s");
  const ySum = rowBase ? yKeys.reduce((a, k) => a + (rowBase[k] as number), 0) : null;
  const ready = rowBase !== null && rowShift !== null && yKeys.length > 0;

  const exampleMin = (
    <Example n={1} title="Outlet of the Gibbs reactor at the physical temperature">
      <OriginMark of="engine" run={live} set={["reactor temperature T"]} />
      <OriginMark of="page" arithmetic="Σ y_i over the published mole fractions" />
      {rowBase && yKeys.length > 0 ? (
        <>
          <Text size="sm" data-example-min="">
            {w.label} at T = {Tbase.toFixed(0)} K and 1 bar: the feed carries {fmt(N_in, 4)} mol/s and the
            outlet {fmt(N_out, 4)} mol/s.  The mole fractions of the outlet gas are
            {" "}{yKeys.map((k) => `${k} = ${fmt(rowBase[k] as number, 6)}`).join(", ")}; they sum to
            {" "}{fmt(ySum, 9)}.  The element potentials of the solution, λ_j = π_j RT, are
            {" "}{lamKeys.length > 0
              ? lamKeys.map((k) => `${k.replace("lambda_", "λ_")} = ${fmt(rowBase[k] as number, 1)} J/mol`).join(", ")
              : "not published by the method used"}.
          </Text>
          <Text size="sm">
            The ratio of the outlet flow to the feed flow differs from 1 by the change in the number of moles
            of the transformation, which the element balance allows and no declared stoichiometry fixes.
          </Text>
        </>
      ) : WAIT}
    </Example>
  );

  const exampleShift = (
    <Example n={2} title="Composition at T and at the shifted temperature">
      <OriginMark of="engine" run={live} set={["reactor temperature T", "approach magnitude |ΔT|", "direction shown"]} />
      <OriginMark of="page" arithmetic="difference of the same published mole fraction in the two runs" />
      {ready ? (
        <>
          <Table.ScrollContainer minWidth={420}>
            <Table withTableBorder withColumnBorders fz="xs" data-example-shift="">
              <Table.Thead><Table.Tr>
                <Table.Th>species</Table.Th>
                <Table.Th>y at T = {Tbase.toFixed(0)} K</Table.Th>
                <Table.Th>y at {Tshift.toFixed(0)} K</Table.Th>
                <Table.Th>difference</Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                {yKeys.map((k) => {
                  const a = rowBase[k] as number;
                  const b = typeof rowShift![k] === "number" ? rowShift![k] as number : null;
                  return (
                    <Table.Tr key={k}>
                      <Table.Td>{k.replace("y_", "")}</Table.Td>
                      <Table.Td>{fmt(a, 6)}</Table.Td>
                      <Table.Td>{fmt(b, 6)}</Table.Td>
                      <Table.Td>{b === null ? "—" : fmt(b - a, 6)}</Table.Td>
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
          <Text size="sm">
            The outlet of a declared approach of {dTmag.toFixed(0)} K has the composition of the column
            at {Tshift.toFixed(0)} K; its enthalpy is that of this composition at {Tbase.toFixed(0)} K.  At ΔT = 0
            the two columns are the same run.
          </Text>
        </>
      ) : WAIT}
    </Example>
  );

  const exampleDirection = (
    <Example n={3} title="Thermicity read from the duty, and the direction assigned">
      <OriginMark of="engine" run={live} set={["reactor temperature T"]} />
      <OriginMark of="page" arithmetic="sign of the published Q_kW of the run with the feed at the reactor temperature; plus for a negative duty, minus for a positive one" />
      {Q_kW !== null && thermicity !== null ? (
        <Text size="sm" data-example-direction="">
          At T = {Tbase.toFixed(0)} K the isothermal duty of {w.label.toLowerCase()} is Q = {fmt(Q_kW, 3)} kW
          {thermicity === "thermally neutral"
            ? ", which decides no direction; the engine takes T + |ΔT| and announces the default."
            : <>, {Q_kW < 0 ? "negative" : "positive"}: heat is {Q_kW < 0 ? "removed" : "added"} to hold the
                temperature, the transformation is {thermicity}, and the engine evaluates the chemistry at
                {" "}T {engineSign === "positive" ? "+" : "−"} |ΔT|.</>}
          {metricBase !== null && metricShift !== null && dT !== 0
            ? <>  With {Math.abs(dT).toFixed(0)} K in the direction shown, {w.metricKpi} moves from
                {" "}{fmt(metricBase, 6)} to {fmt(metricShift, 6)}, an outlet {verdict === "short"
                  ? "short of" : verdict === "beyond" ? "beyond" : "at"} the equilibrium of the physical
                temperature.</>
            : null}
        </Text>
      ) : WAIT}
    </Example>
  );

  const slope = metricBase !== null && metricShift !== null && dT !== 0
    ? (metricShift - metricBase) / dT : null;
  const exampleSlope = (
    <Example n={4} title="Shortfall in composition for a given temperature approach">
      <OriginMark of="engine" run={live} set={["reactor temperature T", "approach magnitude |ΔT|", "direction shown"]} />
      <OriginMark of="page" arithmetic="δ = y(T + dT) − y(T); slope = δ/dT; ratio = y(T + dT)/y(T), with y the metric mole fraction of the witness" />
      {metricBase !== null && metricShift !== null ? (
        dT === 0 ? (
          <Text size="sm" data-example-slope="">At ΔT = 0 the two runs coincide and the shortfall is zero.</Text>
        ) : (
          <Text size="sm" data-example-slope="">
            {w.metricKpi} = {fmt(metricBase, 6)} at {Tbase.toFixed(0)} K and {fmt(metricShift, 6)} at
            {" "}{Tshift.toFixed(0)} K.  The change is δ = {fmt(metricShift - metricBase, 6)}, a mean slope of
            {" "}{fmt(slope, 6)} per K over the interval, and the ratio of the two mole fractions is
            {" "}{fmt(metricBase !== 0 ? metricShift / metricBase : null, 4)}.  The slope is the factor with
            which a temperature approach converts to a shortfall in composition, |δ| ≈ |dX_eq/dT| ΔT; it
            belongs to the reaction, the pressure and the composition of the case, and the ratio of mole
            fractions is a monotone stand-in for the fractional approach, not the fractional
            approach of the conversion.
          </Text>
        )
      ) : WAIT}
    </Example>
  );

  // ---- the chapter: one section per quantity or method, titled by it ----------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: APPROACH_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "gibbs-minimisation", title: APPROACH_STEPS[0]!.title,
      pieces: [bench(figureBench), { kind: "step", n: 1 }, bench(exampleMin)] },
    section("reactor-models", 2),
    section("temperature-approach", 3, bench(exampleShift)),
    section("direction", 4, bench(exampleDirection)),
    section("restrictions", 5),
    section("fractional-approach", 6, bench(exampleSlope)),
    section("beds-in-series", 7),
    section("published-values", 8, bench(
      <Text size="sm" data-syngas-link="">
        The gas a reformer makes, the ratio each product requires of it and the shift that adjusts that ratio are
        treated in the chapter{" "}
        <Anchor component="button" type="button" onClick={() => setActiveMethodTool("syngas")}>
          Synthesis gas: one gas, many products
        </Anchor>.
      </Text>)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Gibbs reactor and approach to equilibrium",
    question: APPROACH_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {w.label} at T = {Tbase.toFixed(0)} K: {w.metricKpi} = {fmt(metricBase, 4)}; at
          {" "}T {dT < 0 ? "−" : "+"} |ΔT| = {Tshift.toFixed(0)} K: {fmt(metricShift, 4)}.
        </Text>
        <OriginMark of="engine" run={live} />
      </Group>
    ),
    steps: APPROACH_STEPS, quiz: APPROACH_QUIZ, limits: APPROACH_LIMITS,
    blocks,
  };
  return <LessonDocument tool="approach-to-equilibrium" doc={doc} />;
}

export default ApproachToEquilibriumTool;

export { APPROACH_LIMITS, APPROACH_OPENING, APPROACH_QUIZ, APPROACH_STEPS };
