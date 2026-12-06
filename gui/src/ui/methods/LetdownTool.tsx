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
  LetdownTool -- the chapter "Large pressure letdown: throttling, flashing,
  choked flow and cavitation" (DEV.md 4c C64, commissioned by Vitor
  2026-10-11), a HANDBOOK CHAPTER with a live engine since C535
  (docs/design/c535-handbook-chapter.md): the opening paragraph, the figure
  and its controls drawn by the engine at once, one section per quantity or
  method, a worked example where each quantity is defined, optional problems,
  limits and sources.  Nothing waits for an answer.

  TWO CASES run in the browser:
    * letdown01 (choupoSolve): the green-ammonia separator liquid through
      two engine `valve`s (140 -> 20 bar -> the storage pressure, a control)
      and the loop purge through a third (140 -> 2 bar).  Every temperature,
      vapour fraction, density and volumetric flow on the page is that run's.
    * letdown02 (choupoProps): the purge's k = Cp/Cv, Z and Cp, and the
      vapour pressure of ammonia at the second throttle's inlet.
  The VALVE ARITHMETIC on those numbers is letdown.ts's (tested, shared with
  the control-valve chapter); the drawings are letdownDrawings.tsx's.  Nothing
  on this page types a fluid property.
\*---------------------------------------------------------------------------*/

import { caseComponentRecord } from "../../case/caseRecordRead.js";
import { useMemo, useState } from "react";

import { Alert, Anchor, Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun, type MethodRunState } from "../../case/methodRun.js";
import { tutorialByName } from "../../cases/tutorials.js";
import {
  FL_DEFAULT, LETDOWN_PROPS, LETDOWN_WITNESS, LINE_BORE_DEFAULT,
  PROPS_GAS_OP, PROPS_LIQUID_OP, SHIPPED_P_OUT, TURBINE_EFF_DEFAULT,
  XT_DEFAULT, cavitationIndex, chokedLiquidDrop, chokedLiquidOutletPressure,
  chokedPressureRatio, criticalPressureRatio, effectivePressureRatio,
  expansionFactor, flashFractionEstimate, hydraulicPower, idealExpander,
  levelDifference, lineVelocity, liquidCriticalRatioFactor, liquidRegime,
  nozzleFlowFraction, physicalVenaContracta, readProps, readValve,
  recordScalar, stagedDrop, stagesToAvoidVapour, storagePressureOverride,
  valveFlowFraction, venaContractaPressure, type ValveName, type ValveReading,
} from "./letdown.js";
import {
  BubbleCollapseDrawing, ChokedFlowChart, InstallationDrawing,
  RecoveryDrawing, SeriesDrawing, StagesDrawing, TrimsDrawing,
  ValveProfileDrawing,
} from "./letdownDrawings.js";
import {
  LETDOWN_LIMITS, LETDOWN_OPENING, LETDOWN_QUIZ, LETDOWN_SOURCES, LETDOWN_STEPS,
} from "./letdownLesson.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { KnobSlider, PanelNote } from "./knobPanel.js";
import { TexText } from "./lessonStep.js";
import { setActiveMethodTool } from "./registry.js";
import { OriginMark, type EngineRun } from "./origin.js";

const fx = (v: number | null | undefined, d: number): string =>
  typeof v === "number" && Number.isFinite(v) ? v.toFixed(d) : "—";
const bar = (pa: number | undefined, d = 2): string =>
  typeof pa === "number" ? fx(pa / 1e5, d) : "—";
const have = (...v: (number | null | undefined)[]): boolean =>
  v.every((x) => typeof x === "number" && Number.isFinite(x));

/** The molar gas constant [J/(mol K)], for the page's ideal-gas arithmetic. */
const R_GAS = 8.314462618;

const KNOB_GRID = {
  display: "grid", gap: 12,
  gridTemplateColumns: "repeat(auto-fit, minmax(min(200px, 100%), 1fr))",
} as const;
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;
const MONO = { size: "xs", ff: "monospace", style: { whiteSpace: "pre-wrap" } } as const;

/** A drawing with its caption: the caption is prose and lives OUT of the
 *  SVG, where it can reflow. */
function Figure({ children, caption }: { children: React.ReactNode; caption: React.ReactNode }): JSX.Element {
  return (
    <Box component="figure" m={0} mt={8} mb={8} style={{ minWidth: 0 }}>
      {children}
      <Text component="figcaption" size="xs" c="dimmed" mt={4}
        style={{ whiteSpace: "normal", overflowWrap: "anywhere", lineHeight: 1.35 }}>
        {caption}
      </Text>
    </Box>
  );
}

function Waiting({ runs, what }: { runs: MethodRunState[]; what: string }): JSX.Element | null {
  const err = runs.find((r) => r.err !== null)?.err ?? null;
  if (err !== null) {
    return (
      <Alert color="red" variant="light"
        title="The engine refused or failed — its message, verbatim">
        <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{err}</Text>
      </Alert>
    );
  }
  if (runs.some((r) => r.busy || r.result === null)) {
    return (
      <Group gap="sm" wrap="nowrap" align="center">
        <Loader size="xs" />
        <Text size="xs" c="dimmed">{what}</Text>
      </Group>
    );
  }
  return null;
}

/** A table in a box that may pan sideways on a phone. */
function PanTable({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder withColumnBorders fz="xs" mt={6}>
        {children}
      </Table>
    </Box>
  );
}

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

/** The liquid heat capacity of a record whose polynomial is a CONSTANT, or
 *  undefined -- a temperature-dependent one would need the engine's own
 *  integral, which this page will not imitate. */
function constantLiquidCp(raw: { [rel: string]: string } | undefined, comp: string): number | undefined {
  const body = caseComponentRecord(raw, comp);
  const m = body ? /liquidHeatCapacity\s*\{[^}]*coefficients\s*\(([^)]*)\)/.exec(body) : null;
  if (!m) return undefined;
  const c = m[1]!.trim().split(/\s+/).map(Number);
  return c.length === 1 && Number.isFinite(c[0]) ? c[0] : undefined;
}

// ---- The chapter -------------------------------------------------------------------

export function LetdownTool(): JSX.Element {
  const [P2, setP2] = useState(SHIPPED_P_OUT.ValveLP);
  const [D, setD] = useState(LINE_BORE_DEFAULT);
  const [xT, setXT] = useState(XT_DEFAULT);
  const [FL, setFL] = useState(FL_DEFAULT);
  const [n, setN] = useState(1);
  const [eta, setEta] = useState(TURBINE_EFF_DEFAULT);
  const overrides = useMemo(() => storagePressureOverride(P2), [P2]);
  const run = useMethodRun(LETDOWN_WITNESS, overrides, `P2=${P2}`, "choupoSolve");
  const props = useMethodRun(LETDOWN_PROPS, [], "shipped", "choupoProps");

  // ---- what the two runs published ----------------------------------------------
  const hp = readValve(run.result, "ValveHP");
  const lp = readValve(run.result, "ValveLP");
  const purge = readValve(run.result, "PurgeValve");
  const gas = readProps(props.result, PROPS_GAS_OP);
  const liq = readProps(props.result, PROPS_LIQUID_OP);
  const kpi = (unit: ValveName, key: string): number | undefined => {
    const v = run.result?.kpis?.[unit]?.[key];
    return typeof v === "number" && Number.isFinite(v) ? v : undefined;
  };
  const rawSolve = tutorialByName(LETDOWN_WITNESS)?.files.rawFiles;
  const rawProps = tutorialByName(LETDOWN_PROPS)?.files.rawFiles;
  const cpL = constantLiquidCp(rawSolve, "NH3");
  const lambda = recordScalar(rawSolve, "NH3", "HvapTb");
  const Pc = (recordScalar(rawProps, "NH3", "Pc") ?? NaN) * 1e5;
  const Pv = liq?.Psat_NH3 ?? NaN;
  const P1 = lp?.P_in ?? NaN;
  const k = gas?.k ?? NaN;
  const okLiq = have(Pv, P1);
  const okPc = okLiq && have(Pc);
  const Pvc = okLiq ? venaContractaPressure(P1, P2, FL) : NaN;
  const phys = okPc ? physicalVenaContracta(P1, P2, Pv, Pc, FL) : null;
  const FF = okPc ? liquidCriticalRatioFactor(Pv, Pc) : NaN;
  const regime = okLiq ? liquidRegime(P1, P2, Pv, FL) : null;

  // ---- the runs behind every example, and their marks ------------------------------
  const solveRun: EngineRun = {
    mode: "live", case: LETDOWN_WITNESS, busy: run.busy,
    responds: ["storage pressure"], runKey: `P2=${P2}`,
  };
  const propsRun: EngineRun = { mode: "live", case: LETDOWN_PROPS, busy: props.busy, runKey: "shipped" };
  const pending = (
    <Text size="sm" c="dimmed" data-example-pending="">
      The numbers of this example are read from the engine&apos;s run and appear when it has finished.
    </Text>
  );
  /** The origin marks of an example: the letdown run, optionally the property run, the page's arithmetic. */
  const marks = (arithmetic: string, set: readonly string[], withProps = false) => (
    <>
      <OriginMark of={["engine", "assumption"]} run={solveRun} set={set} />
      {withProps && <OriginMark of="engine" run={propsRun} />}
      <OriginMark of="page" arithmetic={arithmetic} />
    </>
  );

  // ---- the figure and its controls: first on the page ---------------------------------
  const rows: [string, (v: ValveReading) => string][] = [
    ["inlet pressure P1 [bar]", (v) => bar(v.P_in)],
    ["outlet pressure P2 [bar]", (v) => bar(v.P_out)],
    ["pressure ratio P1/P2", (v) => fx(v.P_in / v.P_out, 1)],
    ["inlet temperature T1 [K]", (v) => fx(v.T_in, 2)],
    ["outlet temperature T2 [K]", (v) => fx(v.T_out, 2)],
    ["vapour, molar fraction out", (v) => fx(v.vf, 5)],
    ["vapour, mass fraction out", (v) => fx(v.x_mass_out, 5)],
    ["density in [kg/m3]", (v) => fx(v.rho_in, 1)],
    ["density out, no slip [kg/m3]", (v) => fx(v.rho_out, 2)],
    ["volume ratio out/in", (v) => fx(v.volumeRatio, 2)],
  ];
  const benchCard = (
    <Box data-letdown-figure="">
      <OriginMark of={["engine", "assumption"]} run={solveRun}
        set={["storage pressure", "line bore", "F_L"]} />
      <OriginMark of="engine" run={propsRun} />
      <OriginMark of="page" arithmetic="the pressure at the vena contracta from F_L and the two pressures; the regime from its position against the vapour pressure" />
      <Box mt={8} style={KNOB_GRID}>
        <KnobSlider knob={{ id: "P2", label: "storage pressure, outlet of the second throttle",
          unit: "bar", min: 1.01325, max: 15, step: 0.05 }}
          value={P2 / 1e5} onChange={(v) => setP2(v * 1e5)} />
        <KnobSlider knob={{ id: "D", label: "line bore, both sides of each valve",
          unit: "mm", min: 25, max: 600, step: 5 }}
          value={D * 1000} onChange={(v) => setD(v / 1000)} />
        <KnobSlider knob={{ id: "FL", label: "F_L, pressure recovery factor of the valve",
          min: 0.5, max: 0.99, step: 0.01 }} value={FL} onChange={setFL} />
      </Box>
      <Box mt={8}><Waiting runs={[run, props]} what="the engine is solving the letdown" /></Box>
      {okLiq && (
        <Figure caption={<>Second throttle, {bar(P1)} bar to {bar(P2, 3)} bar, F_L = {fx(FL, 2)}.
          Top: a flow-up globe valve in section. Bottom: static pressure along the flow path
          (ordinate linear from zero; abscissa not to scale), with the vapour pressure of ammonia
          at the inlet temperature, {bar(Pv, 3)} bar (dashed). Circles: vapour; crosses: collapse.
          Regime: {regime === "neither" ? "neither cavitation nor flashing" : regime}
          {phys?.choked ? "; liquid flow choked, minimum drawn at F_F P_v" : ""}.</>}>
          <ValveProfileDrawing P1={P1} P2={P2} Pvc={phys ? phys.P_vc : Pvc} Pv={Pv}
            choked={phys?.choked ?? false} />
        </Figure>
      )}
      <PanTable>
        <Table.Thead>
          <Table.Tr><Table.Th>engine result</Table.Th><Table.Th>first throttle</Table.Th><Table.Th>second throttle</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map(([label, f]) => (
            <Table.Tr key={label}>
              <Table.Td>{label}</Table.Td>
              <Table.Td>{hp ? f(hp) : "—"}</Table.Td>
              <Table.Td>{lp ? f(lp) : "—"}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <PanelNote>
        Case {LETDOWN_WITNESS}, solved in the browser (choupoSolve); the storage pressure
        replaces the outlet pressure of the second valve, {bar(SHIPPED_P_OUT.ValveLP, 5)} bar as
        shipped. The vapour pressure is from case {LETDOWN_PROPS} (choupoProps). The default
        F_L = {FL_DEFAULT} is the keyword default of the open fluids library, not the value of any
        valve; F_L falls as a valve opens. The default bore is a round number.
      </PanelNote>
    </Box>
  );

  // ---- Example 1: the compressed liquid across the first throttle ----------------------
  const vHP = hp && have(hp.Q_in) ? hp.Q_in! / (hp.F * 1000) : undefined;   // m3/mol
  const dTinc = hp && have(vHP, cpL) ? vHP! * (hp.P_in - hp.P_out) / cpL! : undefined;
  const exampleFirst = (
    <Example n={1} title="Temperature change across the first throttle">
      {marks("v = Q_1/ṅ; the incompressible value v ΔP / c_p,L, with c_p,L from the NH3 record of the case", [])}
      {!hp ? pending : (
        <>
          <Text size="sm">
            The engine lets the separator liquid down from {bar(hp.P_in)} to {bar(hp.P_out)} bar:
            T_1 = {fx(hp.T_in, 2)} K, T_2 = {fx(hp.T_out, 2)} K, a change of {fx(hp.dT, 2)} K, with a
            molar vapour fraction of {fx(hp.vf, 5)} at the outlet.
          </Text>
          <Text {...MONO} data-example-arithmetic="">
            v = Q_1/ṅ = {have(vHP) ? (vHP! * 1e6).toFixed(2) : "—"} cm³/mol;  c_p,L = {fx(cpL, 1)} J/(mol K);
            {" "}v ΔP / c_p,L = {fx(dTinc, 2)} K
          </Text>
          <Text size="sm">
            The incompressible liquid of the textbook, with no thermal expansion and no gas released,
            would warm by {fx(dTinc, 2)} K. The engine&apos;s change comes from its enthalpy surface: the
            pressure term of a real liquid is reduced by its thermal expansion, and the dissolved gas
            that leaves solution takes heat from the liquid.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 2: the flashed fraction, hand estimate against the engine ----------------
  const est = lp && have(cpL, lambda) ? flashFractionEstimate(cpL!, lp.T_in, lp.T_out, lambda!) : NaN;
  const exampleFlash = (
    <Example n={2} title="Vapour fraction at the outlet of the second throttle">
      {marks("c_p,L (T_1 − T_2)/λ, with c_p,L and λ (HvapTb) from the NH3 record of the case", ["storage pressure"])}
      {!lp ? pending : (
        <>
          <Text size="sm">
            At a storage pressure of {bar(lp.P_out, 3)} bar the engine gives T_1 = {fx(lp.T_in, 2)} K,
            T_2 = {fx(lp.T_out, 2)} K and a molar vapour fraction of {fx(lp.vf, 5)} (mass
            fraction {fx(lp.x_mass_out, 5)}).
          </Text>
          <Text {...MONO} data-example-arithmetic="">
            c_p,L = {fx(cpL, 1)} J/(mol K);  λ = {fx(lambda, 0)} J/mol;
            {" "}x_fl ≈ c_p,L (T_1 − T_2)/λ = {fx(est, 5)};  estimate/engine = {fx(est / lp.vf, 3)}
          </Text>
          <Text size="sm">
            {okLiq && lp.P_out > Pv
              ? <>The outlet is above the vapour pressure of ammonia ({bar(Pv, 3)} bar): the vapour is
                mostly released gas, and the estimate, written for a pure liquid that flashes, does
                not apply.</>
              : <>The estimate is for pure ammonia with constant properties; the engine flashes the
                mixture, dissolved gases included, on the enthalpy surface of the package.</>}
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 3: volume and velocity -----------------------------------------------------
  const rhoL = kpi("ValveLP", "rho_L_out"), rhoV = kpi("ValveLP", "rho_V_out");
  const exampleVolume = (
    <Example n={3} title="Volumetric flow and velocity on both sides of each throttle">
      {marks("u = 4Q/(πD²) with the bore of the controls; ρ_L/ρ_V is a division", ["storage pressure", "line bore"])}
      {!(hp && lp) ? pending : (
        <>
          <PanTable>
            <Table.Thead>
              <Table.Tr><Table.Th>quantity</Table.Th><Table.Th>first throttle</Table.Th><Table.Th>second throttle</Table.Th></Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              <Table.Tr><Table.Td>volumetric flow in [m³/h]</Table.Td><Table.Td>{fx((hp.Q_in ?? NaN) * 3600, 1)}</Table.Td><Table.Td>{fx((lp.Q_in ?? NaN) * 3600, 1)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>volumetric flow out [m³/h]</Table.Td><Table.Td>{fx((hp.Q_out ?? NaN) * 3600, 1)}</Table.Td><Table.Td>{fx((lp.Q_out ?? NaN) * 3600, 1)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>volume ratio out/in</Table.Td><Table.Td>{fx(hp.volumeRatio, 2)}</Table.Td><Table.Td>{fx(lp.volumeRatio, 2)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>velocity in a {fx(D * 1000, 0)} mm bore, in [m/s]</Table.Td><Table.Td>{fx(lineVelocity(hp.Q_in ?? NaN, D), 2)}</Table.Td><Table.Td>{fx(lineVelocity(lp.Q_in ?? NaN, D), 2)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>velocity in a {fx(D * 1000, 0)} mm bore, out [m/s]</Table.Td><Table.Td>{fx(lineVelocity(hp.Q_out ?? NaN, D), 1)}</Table.Td><Table.Td>{fx(lineVelocity(lp.Q_out ?? NaN, D), 1)}</Table.Td></Table.Tr>
            </Table.Tbody>
          </PanTable>
          <Text {...MONO} data-example-arithmetic="">
            second throttle, outlet: ρ_L = {fx(rhoL, 1)} kg/m³;  ρ_V = {fx(rhoV, 3)} kg/m³;
            {" "}ρ_L/ρ_V = {have(rhoL, rhoV) ? fx(rhoL! / rhoV!, 0) : "—"}
          </Text>
          <Text size="sm">
            With a mass fraction of vapour of {fx(lp.x_mass_out, 4)} the outlet of the second throttle
            carries {fx(lp.volumeRatio, 1)} times the inlet volume. The velocities are homogeneous
            (no slip), in the bore set in the controls.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Examples 4 to 6: the purge gas ---------------------------------------------------------
  const rc = have(k) ? criticalPressureRatio(k) : NaN;
  const xch = have(k) ? chokedPressureRatio(k, xT) : NaN;
  const x = purge ? (purge.P_in - purge.P_out) / purge.P_in : NaN;
  const curves = useMemo(() => {
    if (!Number.isFinite(k)) return null;
    const xs = Array.from({ length: 201 }, (_, i) => i / 200);
    return {
      valve: xs.map((q) => [q, valveFlowFraction(q, k, xT)] as [number, number]),
      nozzle: xs.map((q) => [q, nozzleFlowFraction(q, k)] as [number, number]),
    };
  }, [k, xT]);
  const exampleNozzle = (
    <Example n={4} title="Critical pressure ratio of the purge gas">
      {marks("P*/P_1 = (2/(k+1))^(k/(k−1)) with the engine's k", [], true)}
      {!(gas && purge) ? pending : (
        <>
          <Text {...MONO} data-example-arithmetic="">
            k = {fx(k, 4)} (engine, ideal gas);  P*/P_1 = {fx(rc, 4)};
            {" "}P* = {fx(rc, 4)} × {bar(purge.P_in, 1)} = {bar(rc * purge.P_in, 1)} bar;  P_2 = {bar(purge.P_out, 1)} bar
          </Text>
          <Text size="sm">
            An ideal nozzle fed at {bar(purge.P_in, 1)} bar is choked for every back-pressure below
            {" "}{bar(rc * purge.P_in, 1)} bar. The purge is let down to {bar(purge.P_out, 1)} bar, a
            pressure ratio P_1/P_2 of {fx(purge.P_in / purge.P_out, 0)}.
          </Text>
        </>
      )}
    </Example>
  );
  const exampleGasValve = (
    <Example n={5} title="Purge letdown relative to the choke of a control valve">
      <OriginMark of={["engine", "assumption"]} run={propsRun} set={["x_T"]} />
      <OriginMark of="engine" run={solveRun} />
      <OriginMark of="page" arithmetic="the IEC 60534-2-1 relations, as the fluids library implements them, evaluated on this page with the engine's k" />
      <Box mt={8} style={KNOB_GRID}>
        <KnobSlider knob={{ id: "xT", label: "x_T, pressure-differential ratio factor at choked flow",
          min: 0.1, max: 0.95, step: 0.01 }} value={xT} onChange={setXT} />
      </Box>
      <Box mt={8}><Waiting runs={[props, run]} what="the engine is evaluating the purge gas" /></Box>
      {curves && (
        <Figure caption={<>Mass flow as a fraction of the choked flow, at a fixed inlet state and
          opening, against the pressure-drop ratio x = (P_1 − P_2)/P_1 (both axes dimensionless,
          0 to 1). Solid, blue: the valve at x_T = {fx(xT, 2)}. Dashed, orange: the ideal nozzle.
          The valve chokes at {xch > 1 - rc ? "a larger" : "a smaller"} pressure-drop ratio than
          the nozzle. Circle: the purge letdown. To the right of the dashed vertical lines the
          mass flow is constant.</>}>
          <ChokedFlowChart valve={curves.valve} nozzle={curves.nozzle}
            xCh={xch} xNozzle={1 - rc} xCase={Number.isFinite(x) ? x : null} />
        </Figure>
      )}
      <PanTable>
        <Table.Thead>
          <Table.Tr><Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>from</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          <Table.Tr><Table.Td>k = Cp/Cv of the purge</Table.Td><Table.Td>{fx(gas?.k, 4)}</Table.Td><Table.Td>engine, letdown02 (ideal gas)</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>nozzle chokes at x = 1 − P*/P1</Table.Td><Table.Td>{fx(1 - rc, 4)}</Table.Td><Table.Td>Example 4</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>valve chokes at x = F_γ x_T</Table.Td><Table.Td>{fx(xch, 4)}</Table.Td><Table.Td>page, x_T of the control</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>x of the purge letdown</Table.Td><Table.Td>{fx(x, 4)}</Table.Td><Table.Td>{bar(purge?.P_in, 0)} → {bar(purge?.P_out, 1)} bar</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>x_eff = min(x, F_γ x_T)</Table.Td><Table.Td>{have(x, k) ? fx(effectivePressureRatio(x, k, xT), 4) : "—"}</Table.Td><Table.Td>page</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Y at x_eff</Table.Td><Table.Td>{have(x, k) ? fx(expansionFactor(x, k, xT), 4) : "—"}</Table.Td><Table.Td>page</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>regime</Table.Td><Table.Td>{have(x, xch) ? (x >= xch ? "choked: the mass flow is at its limit" : "not choked") : "—"}</Table.Td><Table.Td /></Table.Tr>
        </Table.Tbody>
      </PanTable>
      <PanelNote>
        k from case {LETDOWN_PROPS} (choupoProps); the pressures of the purge valve from the
        letdown run. The default x_T = {XT_DEFAULT} is the keyword default of the open fluids
        library, not the value of any valve; the data sheet of a valve gives its own.
      </PanelNote>
    </Example>
  );
  const exampleJT = (
    <Example n={6} title="Temperature and volume change of the purge gas">
      {marks("ΔT/ΔP, the mean of the Joule-Thomson coefficient over the drop; ρ_1/ρ_2 is a division", [], true)}
      {!purge ? pending : (
        <>
          <Text size="sm">
            The engine throttles the purge from {bar(purge.P_in, 0)} to {bar(purge.P_out, 1)} bar:
            T_1 = {fx(purge.T_in, 2)} K, T_2 = {fx(purge.T_out, 2)} K, a change of {fx(purge.dT, 2)} K.
            The compressibility factor at the inlet is Z = {fx(gas?.Z, 4)}.
          </Text>
          <Text {...MONO} data-example-arithmetic="">
            ΔT/ΔP = {fx(purge.dT, 2)} K / ({bar(purge.P_out - purge.P_in, 0)} bar) = {fx(purge.dT / ((purge.P_out - purge.P_in) / 1e5), 4)} K/bar;
            {" "}ρ_1 = {fx(purge.rho_in, 2)} kg/m³;  ρ_2 = {fx(purge.rho_out, 3)} kg/m³;  Q_2/Q_1 = {fx(purge.volumeRatio, 1)}
          </Text>
          <Text size="sm">
            An ideal gas would leave at T_1. The mean coefficient is an average over the whole
            drop, not the local derivative at either end.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Examples 7 to 10: the liquid in the second throttle ---------------------------------------
  const exampleVenaContracta = (
    <Example n={7} title="Pressure at the vena contracta of the second throttle">
      {marks("P_vc = P_1 − (P_1 − P_2)/F_L²", ["storage pressure", "F_L"], true)}
      <Box mt={4} style={KNOB_GRID}>
        <KnobSlider knob={{ id: "P2b", label: "storage pressure (the control of the first figure)",
          unit: "bar", min: 1.01325, max: 15, step: 0.05 }}
          value={P2 / 1e5} onChange={(v) => setP2(v * 1e5)} />
      </Box>
      {!okLiq ? pending : (
        <>
          <Text {...MONO} data-example-arithmetic="">
            P_1 = {bar(P1)} bar;  T_1 = {fx(lp?.T_in, 2)} K;  P_2 = {bar(P2, 3)} bar;  F_L = {fx(FL, 2)};
            {" "}P_vc = {bar(P1)} − {bar(P1 - P2)}/{fx(FL * FL, 4)} = {bar(Pvc)} bar;  P_v = {bar(Pv, 3)} bar (engine)
          </Text>
          <Text size="sm">
            {phys?.choked
              ? <>The single-phase value lies below F_F P_v (Example 10): it is an extrapolation,
                nonphysical, and the flow is choked before it is reached.</>
              : Pvc <= Pv
                ? <>The minimum is below the vapour pressure: vapour forms at the vena contracta.</>
                : <>The minimum stays above the vapour pressure of ammonia.</>}
          </Text>
        </>
      )}
    </Example>
  );
  const exampleCavitation = (
    <Example n={8} title="Cavitation index of the second throttle">
      {marks("σ = (P_1 − P_v)/(P_1 − P_2)", ["storage pressure"], true)}
      {!okLiq ? pending : (
        <Text {...MONO} data-example-arithmetic="">
          σ = ({bar(P1)} − {bar(Pv, 3)})/({bar(P1)} − {bar(P2, 3)}) = {fx(cavitationIndex(P1, P2, Pv), 3)}
        </Text>
      )}
      <Text size="sm">
        The index approaches 1 as the outlet pressure approaches the vapour pressure and is below 1
        when the outlet is under it. The value at which a given valve starts to cavitate is its
        maker&apos;s.
      </Text>
    </Example>
  );
  const exampleRegime = (
    <Example n={9} title="Regime of the second throttle and the engine's outlet">
      {marks("the regime from the positions of P_vc and P_2 against P_v", ["storage pressure", "F_L"], true)}
      {!(okLiq && lp) ? pending : (
        <Text size="sm">
          At P_2 = {bar(P2, 3)} bar and F_L = {fx(FL, 2)}, with P_v = {bar(Pv, 3)} bar:{" "}
          <b>{regime === "neither" ? "neither cavitation nor flashing" : regime}</b>. The engine&apos;s
          outlet holds a molar vapour fraction of {fx(lp.vf, 5)} at {fx(lp.T_out, 2)} K, dissolved gas
          included.
        </Text>
      )}
    </Example>
  );
  const exampleLiquidChoke = (
    <Example n={10} title="Choked pressure drop of the second throttle">
      {marks("F_F, ΔP_max and P_2,ch from the relations of this section, with P_c from the NH3 record of the case", ["storage pressure", "F_L"], true)}
      {!okPc ? pending : (
        <>
          <Text {...MONO} data-example-arithmetic="">
            P_c = {bar(Pc)} bar;  F_F = 0.96 − 0.28 √(P_v/P_c) = {fx(FF, 4)};  F_F P_v = {bar(FF * Pv)} bar;
            {" "}ΔP_max = {fx(FL * FL, 4)} × ({bar(P1)} − {bar(FF * Pv)}) = {bar(chokedLiquidDrop(P1, Pv, Pc, FL))} bar;
            {" "}P_2,ch = {bar(chokedLiquidOutletPressure(P1, Pv, Pc, FL))} bar
          </Text>
          <Text size="sm">
            The drop taken is {bar(P1 - P2)} bar against a largest effective drop of
            {" "}{bar(chokedLiquidDrop(P1, Pv, Pc, FL))} bar: the liquid flow
            is {phys?.choked ? "choked" : "not choked"} at the storage pressure of the controls.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 11: stages ---------------------------------------------------------------------
  const stages = okLiq ? stagedDrop(P1, P2, n, FL) : [];
  const need = okLiq ? stagesToAvoidVapour(P1, P2, Pv, FL) : null;
  const exampleStages = (
    <Example n={11} title="The drop of the second throttle in stages of equal pressure ratio">
      {marks("the equal-ratio split and each stage's P_vc: this page's model of a staged trim", ["storage pressure", "F_L", "number of stages"], true)}
      <Box mt={4} style={KNOB_GRID}>
        <KnobSlider knob={{ id: "n", label: "number of stages", min: 1, max: 8, step: 1 }}
          value={n} onChange={(v) => setN(Math.max(1, Math.min(8, Math.round(v))))} />
      </Box>
      {okLiq && (
        <Figure caption={<>The drop of Example 7 (same F_L and storage pressure) in {n} stage{n > 1 ? "s" : ""} of
          equal pressure ratio. Each restriction has its own vena contracta; a circle marks a stage
          whose minimum reaches the vapour pressure (dashed).
          {P2 <= Pv ? <> The outlet is below the vapour pressure: the last stage flashes whatever
            the number of stages.</> : need !== null
            ? <> With these values {need} stage{need > 1 ? "s" : ""} keep every minimum above it.</>
            : <> No number of stages up to 20 keeps every minimum above it.</>}</>}>
          <StagesDrawing stages={stages} Pv={Pv} />
        </Figure>
      )}
      <PanTable>
        <Table.Thead>
          <Table.Tr><Table.Th>stage</Table.Th><Table.Th>in [bar]</Table.Th><Table.Th>out [bar]</Table.Th><Table.Th>P_vc [bar]</Table.Th><Table.Th>against P_v</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {stages.map((s) => (
            <Table.Tr key={s.i}>
              <Table.Td>{s.i}</Table.Td><Table.Td>{bar(s.P_in)}</Table.Td>
              <Table.Td>{bar(s.P_out)}</Table.Td>
              <Table.Td>{bar(s.P_vc)}{s.P_vc < 0 ? " (single-phase extrapolation)" : ""}</Table.Td>
              <Table.Td>{s.P_vc > Pv ? "above" : "at or below"}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
    </Example>
  );

  // ---- Examples 12 and 13: recovery, and the dissipated powers in decibels -------------------------
  const hyd = (v: ValveReading | null) =>
    v?.Q_in !== undefined ? hydraulicPower(v.Q_in, v.P_in - v.P_out) : NaN;
  const ex = purge && gas
    ? idealExpander(purge.F, gas.Cp_ig, purge.T_in, gas.k, purge.P_out / purge.P_in) : null;
  const pHP = hyd(hp), pLP = hyd(lp);
  //  The work an ideal gas dissipates in an isothermal throttle: n R T ln(P1/P2).
  const wThrottle = purge ? purge.F * 1000 * R_GAS * purge.T_in * Math.log(purge.P_in / purge.P_out) : NaN;
  const exampleRecovery = (
    <Example n={12} title="Power available to a turbine in place of each valve">
      {marks("Q_1 (P_1 − P_2) for the liquids; ṅ c_p T_1 [1 − (P_2/P_1)^((k−1)/k)] for the gas, ideal gas with the engine's c_p and k", ["storage pressure", "turbine efficiency"], true)}
      <Box mt={4} style={KNOB_GRID}>
        <KnobSlider knob={{ id: "eta", label: "turbine efficiency η", min: 0.3, max: 0.95, step: 0.01 }}
          value={eta} onChange={setEta} />
      </Box>
      <Figure caption={<>First ammonia throttle: the hydraulic power <TexText text={String.raw`\(Q_1 (P_1 - P_2)\)`} /> of
        the run. Top: a valve dissipates all of it (the enthalpy of the stream is unchanged; the
        availability is destroyed). Bottom: a power-recovery turbine of efficiency
        {" "}{fx(eta, 2)} delivers the blue part at its shaft.</>}>
        <RecoveryDrawing P_kW={pHP / 1000} eta={eta} />
      </Figure>
      <PanTable>
        <Table.Thead>
          <Table.Tr><Table.Th>stream</Table.Th><Table.Th>ideal [kW]</Table.Th><Table.Th>at the shaft, η [kW]</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          <Table.Tr><Table.Td>ammonia, first throttle</Table.Td><Table.Td>{fx(pHP / 1000, 1)}</Table.Td><Table.Td>{fx(eta * pHP / 1000, 1)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>ammonia, second throttle</Table.Td><Table.Td>{fx(pLP / 1000, 1)}</Table.Td><Table.Td>{fx(eta * pLP / 1000, 1)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>purge gas, ideal isentropic expander</Table.Td><Table.Td>{fx((ex?.W ?? NaN) / 1000, 1)}</Table.Td><Table.Td>{fx(eta * (ex?.W ?? NaN) / 1000, 1)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>purge gas: outlet temperature [K], ideal expander (formal) against throttle (engine)</Table.Td><Table.Td>{fx(ex?.T2s, 1)}</Table.Td><Table.Td>throttle: {fx(purge?.T_out, 1)}</Table.Td></Table.Tr>
        </Table.Tbody>
      </PanTable>
      <PanelNote>
        The liquid rows are the incompressible limit on the inlet volumetric flow of the run; a
        stream that flashes in the machine delivers less. The gas row is an ideal gas with the
        engine&apos;s Cp and k and the molar flow of the run. Its outlet temperature is a formal
        estimate (constant Cp and k, below the fitted range of the records, low enough for part of
        the purge to condense). The default efficiency, {TURBINE_EFF_DEFAULT}, is a round number.
      </PanelNote>
    </Example>
  );
  const noiseRows: [string, number][] = [
    ["ammonia, first throttle", pHP],
    ["ammonia, second throttle (flashing at the shipped storage pressure)", pLP],
    ["purge gas", wThrottle],
  ];
  const exampleNoise = (
    <Example n={13} title="Dissipated power of the three valves, as level differences">
      {marks("Q_1 (P_1 − P_2) for the liquids; ṅ R T_1 ln(P_1/P_2) for the gas (ideal gas, isothermal); 10 log10 of the ratio to the first throttle", ["storage pressure"])}
      <PanTable>
        <Table.Thead>
          <Table.Tr><Table.Th>valve</Table.Th><Table.Th>mechanical power dissipated [kW]</Table.Th><Table.Th>ΔL against the first throttle, equal acoustic fraction [dB]</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {noiseRows.map(([label, W]) => (
            <Table.Tr key={label}>
              <Table.Td>{label}</Table.Td><Table.Td>{fx(W / 1000, 1)}</Table.Td>
              <Table.Td>{fx(levelDifference(W, pHP), 1)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <PanelNote>
        The decibel column is the ratio of the dissipated powers and nothing more: it assumes that
        the same fraction of the dissipated power of each valve becomes sound. That fraction
        differs between a gas and a liquid and rises steeply with cavitation and with the Mach
        number of the jet; it is what the IEC 60534-8 methods compute, 8-3 for a gas and 8-4 for
        turbulent liquid flow and cavitation. IEC 60534-8-4 does not cover flashing, so the row of a
        flashing valve compares mechanical power only. The isentropic expander work of Example 12,
        {" "}{fx((ex?.W ?? NaN) / 1000, 1)} kW, is smaller than the {fx(wThrottle / 1000, 1)} kW the
        throttled gas dissipates. No sound level is given: none was computed.
      </PanelNote>
    </Example>
  );

  // ---- the chapter: one section per quantity or method, titled by it --------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, stepN: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: LETDOWN_STEPS.find((s) => s.n === stepN)!.title, pieces: [{ kind: "step", n: stepN }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "case", title: LETDOWN_STEPS.find((s) => s.n === 17)!.title,
      pieces: [bench(benchCard), { kind: "step", n: 17 }] },
    section("isenthalpic", 1, bench(exampleFirst)),
    section("flash-fraction", 2, bench(exampleFlash)),
    section("volume", 3, bench(exampleVolume)),
    section("choked-nozzle", 4, bench(exampleNozzle)),
    section("choked-valve", 5, bench(exampleGasValve)),
    section("joule-thomson", 6, bench(exampleJT)),
    section("vena-contracta", 7, bench(exampleVenaContracta)),
    section("cavitation", 8,
      bench(
        <Figure caption={<>Collapse of a cavitation bubble near a wall. Formed where the pressure
          of the jet is below the vapour pressure, the bubble grows; carried to where the pressure
          has recovered, it collapses asymmetrically, folding in from the side away from the wall
          and driving a thin jet of liquid at the metal. Schematic, not to scale.</>}>
          <BubbleCollapseDrawing />
        </Figure>,
      ),
      bench(exampleCavitation)),
    section("flashing", 9, bench(exampleRegime)),
    section("choked-liquid", 10, bench(exampleLiquidChoke)),
    section("staging", 11, bench(exampleStages)),
    section("trims", 12,
      bench(
        <Figure caption={<>Left, a drilled cage in section: the flow enters through many small
          holes in a sleeve around the plug, and the jets from opposite holes impinge on each other
          in the middle. Right, one disc of a tortuous-path stack seen from above: the passage from
          the rim to the bore turns through many right angles, each a small pressure drop.
          Schematics, not the design of any maker.</>}>
          <TrimsDrawing />
        </Figure>,
      )),
    section("installation", 13,
      bench(
        <>
          <Figure caption={<>One flashing letdown installed two ways. Top: the valve at the
            receiving drum; the long line carries liquid (solid) and the two-phase jet (dashed)
            enters the drum directly. Bottom: the valve at the source; the whole line carries the
            two-phase flow.</>}>
            <InstallationDrawing />
          </Figure>
          <Figure caption={<>A fixed restriction orifice in series with the control valve: the
            valve takes part of the drop (solid) instead of all of it (dotted). The orifice is
            sized for the normal flow and the valve keeps the control. It raises the back-pressure
            of the valve, which acts against cavitation; with a final pressure below the vapour
            pressure the two-phase transition moves to the orifice.</>}>
            <SeriesDrawing />
          </Figure>
        </>,
      )),
    section("recovery", 14, bench(exampleRecovery)),
    section("noise", 15, bench(exampleNoise)),
    section("blow-by", 16,
      bench(
        <Text size="sm" data-related-chapters="">
          Related chapters:{" "}
          <Anchor component="button" type="button"
            onClick={() => setActiveMethodTool("overpressure")}>
            Designing for overpressure
          </Anchor>{" "}
          (relief sizing, on the same choked-flow relations) and{" "}
          <Anchor component="button" type="button"
            onClick={() => setActiveMethodTool("pump-system")}>
            the pump and system curve
          </Anchor>{" "}
          (raising a pressure).
        </Text>,
      )),
    { id: "sources", title: "Sources, and how each was reached",
      pieces: [bench(
        <Box>
          {LETDOWN_SOURCES.map((s) => (
            <Box key={s.id} mt={6}>
              <Text size="sm">{s.cite}</Text>
              <Text size="xs" c="dimmed">{s.used}</Text>
            </Box>
          ))}
        </Box>,
      )] },
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Large pressure letdown: throttling, flashing, choked flow and cavitation",
    question: LETDOWN_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {lp
            ? <>Second throttle, {bar(lp.P_in)} to {bar(lp.P_out, 3)} bar: the stream leaves
              at {fx(lp.T_out, 2)} K, {fx(lp.T_out - lp.T_in, 2)} K from its inlet temperature,
              with {fx(lp.vf * 100, 2)} % of its moles as vapour and {fx(lp.volumeRatio, 1)} times
              its inlet volume.</>
            : <>The outlet state of the second throttle is read from the engine&apos;s run and
              appears when it has finished.</>}
        </Text>
        <OriginMark of={["engine", "assumption"]} run={solveRun} set={["storage pressure"]} />
      </Group>
    ),
    steps: LETDOWN_STEPS, quiz: LETDOWN_QUIZ, limits: LETDOWN_LIMITS,
    blocks,
  };
  return <LessonDocument tool="letdown" doc={doc} />;
}
