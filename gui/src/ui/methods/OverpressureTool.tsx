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
  OverpressureTool -- the EduTool `overpressure`, a handbook chapter (C535):
  relief scenarios, the pressure levels of a protected vessel, the devices,
  and the sizing equations for gas, liquid and fire, worked on fluid
  properties the engine computes (DEV.md 4c C61, commissioned 2026-10-11).

  Six worked examples stand where their quantity is defined:
    1  the pressure levels of a declared vessel (no engine run: the Code's
       arithmetic on the declared pressures), drawn first;
    2  the ammonia synthesis loop under a blocked outlet at 150 and 50 bar
       (Z and k from the relief01 witness, run at the relieving pressures);
    3  an acetone drum in a fire (the relieving temperature, latent heat, Z
       and k from the relief02 witness, run twice whenever the MAWP moves:
       once to find the boiling temperature at P1, once at it);
    4  the liquid equation: API 520's Example 5 reproduced, and a pump
       blocked into the drum;
    5  the comparison of Examples 3 and 4 on one drum: the largest area
       governs;
    6  the same heat vented two-phase, a restricted energy estimate;
    7  every cause of a column, an exchanger and a drum, recorded from the
       engine's reliefValve sizer (overpressureReliefTable.json, written by
       bin/curate/c645_relief_rows.py), and the column at five design
       pressures.

  CHART COLOURS.  The ladder takes the semantic inks (inkVar): info for the
  MAWP and the accumulation band, warning for the relieving pressure.  Every
  level is also named in the drawing and tabulated beside it, because colour
  alone is not identity.
\*---------------------------------------------------------------------------*/

import { useEffect, useMemo, useState } from "react";

import {
  Alert, Anchor, Box, Group, Loader, SegmentedControl, Table, Text, Title,
} from "@mantine/core";

import { useMethodRun, type MethodRunState } from "../../case/methodRun.js";
import { tutorialByName } from "../../cases/tutorials.js";
import { guideUrl, openGuide } from "../../help/guideLinks.js";
import { inkVar } from "../../theme/inks.js";
import { KnobField, KnobNumber, PanelNote } from "./knobPanel.js";
import { Tex } from "./lessonStep.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  OVERPRESSURE_LIMITS, OVERPRESSURE_OPENING, OVERPRESSURE_QUIZ, OVERPRESSURE_SOURCES,
  OVERPRESSURE_STEPS,
} from "./overpressureLesson.js";
import {
  ACCUMULATION, DESIGN_GUIDE_RELIEF, FIRE_COMPONENT, FIRE_DEFAULT_MAWP_BARG,
  FIRE_OP, FIRE_SHIPPED_T_K, LOOP_OPERATING, LOOP_OPS, PSI_PA, P_ATM_PA,
  RELIEF_ROWS, RELIEF_SWEEP, RELIEF_WITNESS_FIRE, RELIEF_WITNESS_LOOP, SET_LIMITS, WATER_REF_DENSITY,
  fireCoefficientSI, fireHeatInput, fireOverrides,
  fireRunState, fireVapourRate, gasArea, governingScenario, liquidArea,
  liquidMassFlow, loopGas, loopOverrides, maxAccumulatedGauge,
  preliminaryLadder, readPoint, recordScalar, relievingPressureAbs,
  sizedRows, specificGravity, ventMassFlow, type DeviceCase, type GasSizing, type LoopOp,
  type ReliefRow, type ReliefScenario,
} from "./overpressure.js";
import { setActiveMethodTool } from "./registry.js";
import { OriginMark, type OriginKind } from "./origin.js";

/** The fire example's other defaults: round numbers declared for the chapter. */
export const DEFAULT_WETTED_M2 = 40;
/** The pump flow of the liquid example [L/min]: a round number. */
export const DEFAULT_PUMP_L_MIN = 500;

const HUE_MAWP = inkVar.info;
const HUE_P1 = inkVar.warning;
const INK = "var(--mantine-color-dimmed)";
const TEXT = "var(--mantine-color-text)";
const FRAME = "var(--mantine-color-default-border)";

const fx = (v: number | null | undefined, d: number): string =>
  typeof v === "number" && Number.isFinite(v) ? v.toFixed(d) : "—";
const bar = (pa: number): string => fx(pa / 1e5, 2);
const IN2_MM2 = 645.16;

const KNOB_GRID = {
  display: "grid", gap: 12,
  gridTemplateColumns: "repeat(auto-fit, minmax(min(200px, 100%), 1fr))",
} as const;

/** A worked example, headed "Example n", standing where its quantity is defined. */
function Example({ n, title, origin, originNote, children }: {
  n: number; title: string; origin: OriginKind | readonly OriginKind[];
  originNote: string; children: React.ReactNode;
}): JSX.Element {
  return (
    <Box px="sm" py={8} data-example={n}
      style={{ border: `1px solid ${FRAME}`, borderRadius: 6, minWidth: 0 }}>
      <Title order={5}>Example {n}. {title}</Title>
      <Box my={4}><OriginMark of={origin} note={originNote} /></Box>
      <Box style={{ display: "flex", flexDirection: "column", gap: 8 }}>{children}</Box>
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

function CaseSelect({ value, onChange, allowFire = true }: {
  value: DeviceCase; onChange: (c: DeviceCase) => void; allowFire?: boolean;
}): JSX.Element {
  const data = [
    { value: "single", label: "one device" },
    { value: "multiple", label: "several" },
    ...(allowFire ? [{ value: "fire", label: "fire" }] : []),
  ];
  return (
    <KnobField label="which allowance">
      <SegmentedControl size="xs" fullWidth value={value} data={data}
        onChange={(v) => onChange(v as DeviceCase)} />
    </KnobField>
  );
}

// ---- Example 1: the pressure levels ------------------------------------------

function LadderDrawing({ op, mawp, p1g }: { op: number; mawp: number; p1g: number }): JSX.Element {
  const W = 360, H = 200, x0 = 104, x1 = 340, top = 14, bot = 186;
  const pMax = p1g * 1.08;
  const y = (p: number) => bot - (p / pMax) * (bot - top);
  const line = (p: number, label: string, color: string, dash?: string) => (
    <g>
      <line x1={x0} x2={x1} y1={y(p)} y2={y(p)} style={{ stroke: color }} strokeWidth={2}
        strokeDasharray={dash} />
      <text x={x0 - 6} y={y(p) + 4} textAnchor="end" fontSize={11} style={{ fill: TEXT }}>
        {label}
      </text>
    </g>
  );
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block", maxWidth: 520 }}
      role="img" aria-label={"Pressure levels: operating pressure, set "
        + "pressure at the MAWP, and the highest pressure allowed while the "
        + "device relieves, with the accumulation band between the last two"}>
      <rect x={x0} y={y(p1g)} width={x1 - x0} height={y(mawp) - y(p1g)}
        style={{ fill: HUE_MAWP }} opacity={0.18} />
      <line x1={x0} x2={x0} y1={top} y2={bot} style={{ stroke: INK }} strokeWidth={1} />
      <line x1={x0} x2={x1} y1={bot} y2={bot} style={{ stroke: INK }} strokeWidth={1} />
      {line(op, "operating", INK, "4 3")}
      {line(mawp, "set = MAWP", HUE_MAWP)}
      {line(p1g, "relieving", HUE_P1)}
      <text x={x0 - 6} y={bot + 4} textAnchor="end" fontSize={11} style={{ fill: INK }}>0 barg</text>
    </svg>
  );
}

interface LadderState {
  opBarg: number; setOpBarg: (v: number) => void;
  c: DeviceCase; setC: (c: DeviceCase) => void;
  mawpRatio: number; setMawpRatio: (v: number) => void;
}

function useLadder(): LadderState {
  const [opBarg, setOpBarg] = useState(10);
  const [c, setC] = useState<DeviceCase>("single");
  const [mawpRatio, setMawpRatio] = useState(1);
  return { opBarg, setOpBarg, c, setC, mawpRatio, setMawpRatio };
}

function LadderControls({ s }: { s: LadderState }): JSX.Element {
  return (
    <Box mt={8} style={KNOB_GRID}>
      <KnobNumber label="operating pressure [barg]" value={s.opBarg} min={0.1}
        max={300} step={0.5} decimals={2} onChange={s.setOpBarg} />
      <KnobNumber label="assumed MAWP ÷ design pressure" value={s.mawpRatio}
        min={1} max={1.5} step={0.01} decimals={2}
        onChange={(v) => s.setMawpRatio(Math.max(1, v))} />
      <CaseSelect value={s.c} onChange={s.setC} />
    </Box>
  );
}

function LadderExample({ s }: { s: LadderState }): JSX.Element {
  const opG = s.opBarg * 1e5;
  const ladder = preliminaryLadder(opG, Math.max(1, s.mawpRatio));
  const design = ladder.design;
  const mawp = ladder.mawp;
  const p1g = maxAccumulatedGauge(mawp, s.c);
  const a = ACCUMULATION[s.c];
  const floorWins = mawp + a.minPsi * PSI_PA > mawp * (1 + a.frac);
  return (
    <Example n={1} title="Pressure levels of a declared vessel" origin={["page", "reference", "assumption"]}
      originNote="the arithmetic of the section on pressure levels with the Design Guide's rule of thumb; the MAWP is declared; no engine run">
      <Box style={{ display: "grid", gap: 12,
        gridTemplateColumns: "repeat(auto-fit, minmax(min(280px, 100%), 1fr))" }}>
        <LadderDrawing op={opG} mawp={mawp} p1g={p1g} />
        <PanTable>
          <Table.Thead>
            <Table.Tr><Table.Th>level</Table.Th><Table.Th>barg</Table.Th><Table.Th>bar abs</Table.Th></Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            <Table.Tr><Table.Td>operating</Table.Td><Table.Td>{bar(opG)}</Table.Td><Table.Td>{bar(opG + P_ATM_PA)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>design pressure, preliminary (rule of thumb)</Table.Td><Table.Td>{bar(design)}</Table.Td><Table.Td>{bar(design + P_ATM_PA)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>MAWP — assumed, {fx(mawp / design, 2)} × design (not certified)</Table.Td><Table.Td>{bar(mawp)}</Table.Td><Table.Td>{bar(mawp + P_ATM_PA)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>set, first device — taken at the MAWP</Table.Td><Table.Td>{bar(ladder.set)}</Table.Td><Table.Td>{bar(ladder.set + P_ATM_PA)}</Table.Td></Table.Tr>
            {s.c === "multiple" && (
              <Table.Tr><Table.Td>highest set, additional devices</Table.Td><Table.Td>{bar(SET_LIMITS.additional * mawp)}</Table.Td><Table.Td>{bar(SET_LIMITS.additional * mawp + P_ATM_PA)}</Table.Td></Table.Tr>
            )}
            {s.c === "fire" && (
              <Table.Tr><Table.Td>highest set, a device for fire only</Table.Td><Table.Td>{bar(SET_LIMITS.fireSupplemental * mawp)}</Table.Td><Table.Td>{bar(SET_LIMITS.fireSupplemental * mawp + P_ATM_PA)}</Table.Td></Table.Tr>
            )}
            <Table.Tr><Table.Td>relieving, P1</Table.Td><Table.Td>{bar(p1g)}</Table.Td><Table.Td>{bar(p1g + P_ATM_PA)}</Table.Td></Table.Tr>
          </Table.Tbody>
        </PanTable>
      </Box>
      <PanelNote>
        No engine run.  The design pressure is the Design Guide&apos;s rule of
        thumb, max(1.1 × operating, operating + 1.7 bar), here {design > 1.1 * opG + 1 ? "the +1.7 bar floor" : "the 10 %"};
        it is a preliminary design pressure and no more.  The MAWP is an
        assumption about the built vessel, at least the design pressure (a
        ratio of 1 is the lowest it can be); a real one comes from the
        vessel&apos;s mechanical design and its code stamp, and nothing here
        certifies it.  The set pressure is taken at the MAWP.
        The accumulation is {Math.round(a.frac * 100)} %
        {a.minPsi > 0 ? ` or ${a.minPsi} psi, whichever is larger (here ${floorWins ? `the ${a.minPsi} psi floor` : `the ${Math.round(a.frac * 100)} %`})` : ""}.
      </PanelNote>
    </Example>
  );
}

// ---- Example 2: the loop gas under a blocked outlet --------------------------

function LoopExample(): JSX.Element {
  const [c, setC] = useState<DeviceCase>("single");
  const [Kd, setKd] = useState(0.975);
  const [Kb, setKb] = useState(1);
  const [disc, setDisc] = useState(false);
  const [P2bar, setP2bar] = useState(P_ATM_PA / 1e5);

  const P1 = useMemo(() => {
    const out = {} as Record<LoopOp, number>;
    for (const op of LOOP_OPS) {
      const opG = LOOP_OPERATING[op].P_Pa - P_ATM_PA;
      //  The MAWP assumed equal to the preliminary design pressure.
      out[op] = relievingPressureAbs(preliminaryLadder(opG).mawp, c);
    }
    return out;
  }, [c]);
  const run = useMethodRun(RELIEF_WITNESS_LOOP, loopOverrides(P1.loop150, P1.loop50),
    `case=${c}`, "choupoProps");
  const raw = tutorialByName(RELIEF_WITNESS_LOOP)?.files.rawFiles;
  const gas = useMemo(() => ({
    loop150: loopGas(raw, "loop150"), loop50: loopGas(raw, "loop50"),
  }), [raw]);

  const rows = LOOP_OPS.map((op) => {
    const pt = readPoint(run.result, op);
    const g = gas[op];
    const sizing: GasSizing | null = pt && g ? gasArea({
      W_kg_h: g.W_kg_h, T_K: pt.T, Z: pt.Z, M: g.M, k: pt.k,
      P1_kPa: pt.P / 1000, P2_kPa: P2bar * 100,
      Kd, Kb, Kc: disc ? 0.9 : 1,
    }) : null;
    return { op, pt, g, sizing };
  });
  const [a, b] = rows;
  const ratio = a?.sizing && b?.sizing ? b.sizing.A_mm2 / a.sizing.A_mm2 : NaN;
  const cell = (fn: (r: typeof rows[number]) => string) =>
    rows.map((r) => <Table.Td key={r.op}>{fn(r)}</Table.Td>);

  return (
    <Example n={2} title="Blocked outlet of the ammonia synthesis loop at 150 and at 50 bar"
      origin={["engine", "page", "reference"]}
      originNote="the fluid properties at the relieving state are a choupoProps run in the browser; the API 520 area is computed in this chapter from them">
      <Text size="sm">
        The converter feed of the two green-ammonia feasibility loops is
        relieved through one valve each.  The engine computes Z and k at each
        relieving state; the allowance, the discharge coefficient, a rupture
        disc upstream, the back-pressure factor and the back pressure are
        inputs.
      </Text>
      <Box style={KNOB_GRID}>
        <CaseSelect value={c} onChange={setC} allowFire={false} />
        <KnobNumber label="Kd, discharge coefficient" value={Kd} min={0.3}
          max={1} step={0.005} decimals={3} onChange={setKd} />
        <KnobNumber label="Kb, back-pressure factor" value={Kb} min={0.3}
          max={1} step={0.01} decimals={2} onChange={setKb} />
        <KnobField label="rupture disc upstream (Kc)">
          <SegmentedControl size="xs" fullWidth value={disc ? "disc" : "none"}
            data={[{ value: "none", label: "none (1.0)" },
                   { value: "disc", label: "disc (0.9)" }]}
            onChange={(v) => setDisc(v === "disc")} />
        </KnobField>
        <KnobNumber label="back pressure P2 [bar abs]" value={P2bar} min={P_ATM_PA / 1e5}
          max={40} step={0.5} decimals={3} onChange={setP2bar} />
      </Box>
      <Waiting runs={[run]} what="the engine is evaluating the loop gas at both relieving pressures" />
      <PanTable>
        <Table.Thead>
          <Table.Tr><Table.Th>quantity</Table.Th><Table.Th>150 bar loop</Table.Th><Table.Th>50 bar loop</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          <Table.Tr><Table.Td>operating pressure [bar abs]</Table.Td>{cell((r) => bar(LOOP_OPERATING[r.op].P_Pa))}</Table.Tr>
          <Table.Tr><Table.Td>MAWP, assumed = preliminary design pressure [barg]</Table.Td>{cell((r) => bar(preliminaryLadder(LOOP_OPERATING[r.op].P_Pa - P_ATM_PA).mawp))}</Table.Tr>
          <Table.Tr><Table.Td>relieving pressure P1 [bar abs]</Table.Td>{cell((r) => bar(P1[r.op]))}</Table.Tr>
          <Table.Tr><Table.Td>relieving temperature T [K]</Table.Td>{cell((r) => fx(r.pt?.T, 2))}</Table.Tr>
          <Table.Tr><Table.Td>relieving rate W [kg/h] — declared hypothesis: the compressor&apos;s nominal flow (the converter feed) whatever the back pressure</Table.Td>{cell((r) => fx(r.g?.W_kg_h, 0))}</Table.Tr>
          <Table.Tr><Table.Td>molar mass M (records) [kg/kmol]</Table.Td>{cell((r) => fx(r.g?.M, 3))}</Table.Tr>
          <Table.Tr><Table.Td>Z (engine, SRK)</Table.Td>{cell((r) => fx(r.pt?.Z, 4))}</Table.Tr>
          <Table.Tr><Table.Td>k = Cp/Cv (engine, ideal gas)</Table.Td>{cell((r) => fx(r.pt?.k, 4))}</Table.Tr>
          <Table.Tr><Table.Td>critical ratio P_cf/P1 against P2/P1</Table.Td>{cell((r) => r.sizing ? `${fx(r.sizing.rc, 3)} vs ${fx(r.sizing.r, 3)}` : "—")}</Table.Tr>
          <Table.Tr><Table.Td>flow regime</Table.Td>{cell((r) => r.sizing?.regime ?? "—")}</Table.Tr>
          <Table.Tr><Table.Td>{"C or F2"}</Table.Td>{cell((r) => fx(r.sizing?.coefficient, 5))}</Table.Tr>
          <Table.Tr><Table.Td><b>required area A [mm2]</b></Table.Td>{cell((r) => fx(r.sizing?.A_mm2, 0))}</Table.Tr>
          <Table.Tr><Table.Td>required area A [in2]</Table.Td>{cell((r) => fx(r.sizing ? r.sizing.A_mm2 / IN2_MM2 : NaN, 2))}</Table.Tr>
        </Table.Tbody>
      </PanTable>
      <Text size="sm">
        {Number.isFinite(ratio)
          ? <>At 50 bar the valve needs {ratio.toFixed(2)} times the area it
              needs at 150 bar.  The two loops do not relieve the same flow (W
              row): the lower-pressure loop circulates more gas, so the ratio is
              the product of a flow ratio and a pressure ratio, and every
              kilogram also passes the orifice at a third of the pressure.
              Under this hypothesis lowering the pressure enlarges the required
              area, the same trade the chapter on process safety finds in the
              inventory.  The comparison is one of sizing arithmetic under one
              hypothesis, not of the two loops&apos; relief systems, whose rates
              would follow from each compressor&apos;s curve at the relieving
              pressure (section on blocked outlets).</>
          : "—"}
      </Text>
      <PanelNote>
        Runs tutorials/{RELIEF_WITNESS_LOOP} with choupoProps in the browser,
        moving only each operation&apos;s pressure to the relieving pressure
        above.  The relieving rate is the converter feed each
        operation carries as its composition (the plants&apos; converged
        PreheatedFeed, copied), priced with the records&apos; molar masses.
        That rate is a declared hypothesis: the recycle compressor&apos;s
        nominal flow, taken whatever the pressure it pushes against.  A real
        compressor&apos;s delivery into a blocked outlet is set by its curve,
        its antisurge recycle, its trips and the loop&apos;s topology, none of
        which is modeled.  The MAWP is assumed equal to the Design Guide&apos;s
        preliminary design pressure.  Kd 0.975 and Kc 0.9 are API
        520&apos;s preliminary values as the open fluids implementation
        carries them; Kb is an input.
      </PanelNote>
    </Example>
  );
}

// ---- Example 3: the fire case --------------------------------------------------

export interface FireOutcome {
  Q_W: number; lambda_J_kg: number; W_kg_h: number;
  /** The required area, null until the run is at the relieving state. */
  A_mm2: number | null;
  P1_Pa: number;
}

function FireExample({ mawpBarg, setMawp, onOutcome }: {
  mawpBarg: number; setMawp: (v: number) => void;
  onOutcome: (o: FireOutcome | null) => void;
}): JSX.Element {
  const raw = tutorialByName(RELIEF_WITNESS_FIRE)?.files.rawFiles;
  const M = recordScalar(raw, FIRE_COMPONENT, "MW") ?? NaN;
  const [A, setA] = useState(DEFAULT_WETTED_M2);
  const [F, setF] = useState(1);
  const [adequate, setAdequate] = useState(true);
  const [Kd, setKd] = useState(0.975);
  const [P2bar, setP2bar] = useState(P_ATM_PA / 1e5);
  const P1 = relievingPressureAbs(mawpBarg * 1e5, "fire");
  //  The temperature the witness is evaluated at.  It starts at the one the
  //  witness ships (its own boiling temperature at the default MAWP) and is
  //  moved to each run's T_bubble, so the numbers drawn belong to the
  //  relieving state.
  const [Tstate, setTstate] = useState(FIRE_SHIPPED_T_K);
  const run = useMethodRun(RELIEF_WITNESS_FIRE, fireOverrides(P1, Tstate),
    `P=${P1},T=${Tstate}`, "choupoProps");
  const pt = readPoint(run.result, FIRE_OP, `Hvap_${FIRE_COMPONENT}`);
  const Tb = pt?.T_bubble;
  const { atState, nextT } = fireRunState(pt, Tstate, P1);
  useEffect(() => {
    if (nextT !== null) setTstate(nextT);
  }, [nextT]);

  const Q = fireHeatInput(A, F, adequate);
  const lambda = atState && pt?.Hvap !== undefined ? pt.Hvap / (M / 1000) : NaN;
  const Wkg_s = fireVapourRate(Q, lambda);
  const W = Wkg_s * 3600;
  const sizing = atState && pt ? gasArea({
    W_kg_h: W, T_K: pt.T, Z: pt.Z, M, k: pt.k, P1_kPa: P1 / 1000,
    P2_kPa: P2bar * 100, Kd, Kb: 1, Kc: 1,
  }) : null;
  const Afire = sizing ? sizing.A_mm2 : null;
  useEffect(() => {
    onOutcome(Number.isFinite(W)
      ? { Q_W: Q, lambda_J_kg: lambda, W_kg_h: W, A_mm2: Afire, P1_Pa: P1 }
      : null);
  }, [Q, lambda, W, Afire, P1, onOutcome]);

  return (
    <Example n={3} title="An acetone drum in a pool fire"
      origin={["engine", "page", "reference", "assumption"]}
      originNote="the boiling state and its properties are the engine's run in the browser; the API 521 heat input and the API 520 area are computed in this chapter; the MAWP and the wetted area are declared round numbers">
      <Text size="sm">
        A drum of acetone in a pool fire relieves through a valve set at its
        MAWP with the fire allowance of 21 %.  The MAWP fixes the relieving
        pressure; the engine finds the boiling temperature at that pressure,
        then evaluates the latent heat, Z and k there.
      </Text>
      <Box style={KNOB_GRID}>
        <KnobNumber label="assumed MAWP = set pressure [barg]" value={mawpBarg} min={0.5}
          max={30} step={0.5} decimals={2} onChange={setMawp} />
        <KnobNumber label="wetted area A_wet [m2]" value={A} min={1} max={500}
          step={5} decimals={1} onChange={setA} />
        <KnobNumber label="environment factor F" value={F} min={0.05} max={1}
          step={0.05} decimals={3} onChange={setF} />
        <KnobField label="drainage and fire-fighting">
          <SegmentedControl size="xs" fullWidth value={adequate ? "yes" : "no"}
            data={[{ value: "yes", label: "adequate" },
                   { value: "no", label: "inadequate" }]}
            onChange={(v) => setAdequate(v === "yes")} />
        </KnobField>
        <KnobNumber label="Kd, discharge coefficient" value={Kd} min={0.3}
          max={1} step={0.005} decimals={3} onChange={setKd} />
        <KnobNumber label="back pressure P2 [bar abs]" value={P2bar} min={P_ATM_PA / 1e5}
          max={30} step={0.25} decimals={3} onChange={setP2bar} />
      </Box>
      <Box>
        <Waiting runs={[run]} what="the engine is evaluating acetone at the relieving pressure" />
        {!atState && typeof Tb === "number" && run.err === null && (
          <Text size="xs" c="dimmed">re-running at the boiling temperature the engine just found…</Text>
        )}
      </Box>
      <PanTable>
        <Table.Thead>
          <Table.Tr><Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>from</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          <Table.Tr><Table.Td>relieving pressure P1 [bar abs]</Table.Td><Table.Td>{bar(P1)}</Table.Td><Table.Td>pressure levels, fire allowance</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>relieving temperature [K]</Table.Td><Table.Td>{atState ? fx(Tb, 2) : "—"}</Table.Td><Table.Td>engine, T_bubble</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>latent heat [kJ/mol]</Table.Td><Table.Td>{atState ? fx((pt?.Hvap ?? NaN) / 1000, 3) : "—"}</Table.Td><Table.Td>engine, Hvap_{FIRE_COMPONENT}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>latent heat λ [kJ/kg]</Table.Td><Table.Td>{fx(lambda / 1000, 1)}</Table.Td><Table.Td>÷ M = {fx(M, 3)} kg/kmol (record)</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>fire heat input Q̇ [kW]</Table.Td><Table.Td>{fx(Q / 1000, 1)}</Table.Td><Table.Td>{fx(fireCoefficientSI(adequate) / 1000, 2)} kW × F × <Tex mode="inline" src={"A^{0.82}"} /></Table.Td></Table.Tr>
          <Table.Tr><Table.Td>vapor to relieve W [kg/h]</Table.Td><Table.Td>{fx(W, 0)}</Table.Td><Table.Td>Q̇ / λ</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Z</Table.Td><Table.Td>{atState ? fx(pt?.Z, 4) : "—"}</Table.Td><Table.Td>engine, SRK vapor root</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>k = Cp/Cv</Table.Td><Table.Td>{atState ? fx(pt?.k, 4) : "—"}</Table.Td><Table.Td>engine, ideal gas</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>regime</Table.Td><Table.Td>{sizing?.regime ?? "—"}</Table.Td><Table.Td>{sizing ? `P_cf/P1 ${fx(sizing.rc, 3)}, P2/P1 ${fx(sizing.r, 3)}` : ""}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td><b>required area A [mm2]</b></Table.Td><Table.Td><b>{fx(sizing?.A_mm2, 0)}</b></Table.Td><Table.Td>gas equation, critical or subcritical</Table.Td></Table.Tr>
        </Table.Tbody>
      </PanTable>
      <PanelNote>
        Runs tutorials/{RELIEF_WITNESS_FIRE} with choupoProps in the browser,
        setting its pressure to P1 and then its temperature to the
        boiling temperature that run reports, so every engine number above
        belongs to the relieving state.  The MAWP of {FIRE_DEFAULT_MAWP_BARG} barg
        and the {DEFAULT_WETTED_M2} m2 of wetted surface are round numbers
        declared for the example, not a drum anybody built.  The fire coefficient is API
        521&apos;s US-customary one converted to SI; the record&apos;s
        vapor pressure is fitted to {"507.6"} K, so a MAWP whose boiling
        temperature passes it is an extrapolation the engine announces.
      </PanelNote>
    </Example>
  );
}

// ---- Example 4: the liquid equation ----------------------------------------------

export interface LiquidOutcome { W_kg_h: number; A_mm2: number; P1_Pa: number }

function LiquidExample({ mawpBarg, onOutcome }: {
  mawpBarg: number; onOutcome: (o: LiquidOutcome | null) => void;
}): JSX.Element {
  const raw = tutorialByName(RELIEF_WITNESS_FIRE)?.files.rawFiles;
  const M = recordScalar(raw, FIRE_COMPONENT, "MW") ?? NaN;
  const Vliq = recordScalar(raw, FIRE_COMPONENT, "Vliq") ?? NaN;
  const G = specificGravity(M, Vliq);
  const [Q, setQ] = useState(DEFAULT_PUMP_L_MIN);
  //  API 520 Part I, Example 5 (10th ed.), as fluids reproduces it.
  const ex5 = liquidArea({ Q_L_min: 6814, G: 0.9 * 999 / WATER_REF_DENSITY,
    P1_kPag: 1.1 * 1724, P2_kPag: 0.2 * 1724, Kd: 0.65, Kw: 0.97, Kc: 1, Kv: 1 });
  //  The pump is a blocked outlet, not a fire: the single-device allowance
  //  on the same drum's assumed MAWP.
  const p1g = maxAccumulatedGauge(mawpBarg * 1e5, "single");
  const p1 = p1g / 1000;
  const pump = liquidArea({ Q_L_min: Q, G, P1_kPag: p1, P2_kPag: 0,
    Kd: 0.65, Kw: 1, Kc: 1, Kv: 1 });
  const Wpump = liquidMassFlow(Q, G);
  useEffect(() => {
    onOutcome(Number.isFinite(pump) && Number.isFinite(Wpump)
      ? { W_kg_h: Wpump, A_mm2: pump, P1_Pa: p1g + P_ATM_PA } : null);
  }, [pump, Wpump, p1g, onOutcome]);
  return (
    <Example n={4} title="The liquid equation: the standard's example, and a pump blocked into the drum"
      origin={["page", "reference", "assumption"]}
      originNote="the standard's own worked example, recomputed in this chapter; no engine run">
      <Box style={KNOB_GRID}>
        <KnobNumber label="pump flow into the full drum [L/min]" value={Q}
          min={10} max={10000} step={50} decimals={0} onChange={setQ} />
      </Box>
      <PanTable>
        <Table.Thead>
          <Table.Tr><Table.Th>case</Table.Th><Table.Th>Q [L/min]</Table.Th><Table.Th>G</Table.Th><Table.Th>p1 − p2 [kPa]</Table.Th><Table.Th>Kd · Kw</Table.Th><Table.Th>A [mm2]</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          <Table.Tr><Table.Td>API 520 Example 5, its first pass with Kv = 1 (3066 mm2 there)</Table.Td><Table.Td>6814</Table.Td><Table.Td>0.900</Table.Td><Table.Td>{fx(0.9 * 1724, 1)}</Table.Td><Table.Td>0.65 · 0.97</Table.Td><Table.Td>{fx(ex5, 0)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>a pump blocked into the acetone drum, one device (cold liquid: hypothesis)</Table.Td><Table.Td>{fx(Q, 0)}</Table.Td><Table.Td>{fx(G, 3)}</Table.Td><Table.Td>{fx(p1, 1)}</Table.Td><Table.Td>0.65 · 1</Table.Td><Table.Td>{fx(pump, 0)}</Table.Td></Table.Tr>
        </Table.Tbody>
      </PanTable>
      <PanelNote>
        No engine run.  The first row is the standard&apos;s own worked
        example (a 2000 SSU oil, whose viscosity correction is taken as 1
        as in the first pass of the example); the area is the one the
        open fluids implementation reproduces.  The second row relieves a pump
        at the acetone drum&apos;s assumed MAWP of {fx(mawpBarg, 2)} barg plus
        the single-device allowance ({fx(p1g / 1e5, 2)} barg), to atmosphere,
        with the specific gravity from the record&apos;s liquid molar volume
        at 25 °C (Vliq = {fx(Vliq * 1e6, 1)} cm3/mol), a record value and not
        a density the engine computed at the pump&apos;s temperature.  The
        equation holds only while the liquid stays liquid in the valve
        (section on the liquid valve); that is a declared hypothesis here, not
        a checked one: the pump delivers cold acetone, far below its boiling
        point at the outlet pressure.  The drum&apos;s own liquid, at its
        boiling point, would flash.
      </PanelNote>
    </Example>
  );
}

// ---- Example 5: which scenario governs -------------------------------------------

function GoverningExample({ fire, liquid, mawpBarg }: {
  fire: FireOutcome | null; liquid: LiquidOutcome | null; mawpBarg: number;
}): JSX.Element {
  const scenarios: ReliefScenario[] = [
    { id: "fire", W_kg_h: fire?.W_kg_h ?? NaN, A_mm2: fire?.A_mm2 ?? null, method: "vapour" },
    { id: "pump", W_kg_h: liquid?.W_kg_h ?? NaN, A_mm2: liquid?.A_mm2 ?? null, method: "liquid" },
    { id: "hotLiquid", W_kg_h: NaN, A_mm2: null, method: "twoPhase" },
  ];
  const ready = fire?.A_mm2 != null && liquid !== null;
  const gov = governingScenario(scenarios);
  const LABEL: Record<string, string> = {
    fire: "external fire: acetone vapor",
    pump: "pump blocked in: cold liquid (hypothesis)",
    hotLiquid: "the drum's own boiling liquid, relieved as liquid",
  };
  const P1 = (id: string): string =>
    id === "fire" ? bar(fire?.P1_Pa ?? NaN)
      : id === "pump" ? bar(liquid?.P1_Pa ?? NaN) : "—";
  const verdict = (id: string): string =>
    gov.unsized.includes(id) ? "two-phase: needs a method this chapter lacks"
      : !ready ? "—"
      : id === gov.byArea ? "governs (largest area)"
      : "";
  return (
    <Example n={5} title="The governing cause of the acetone drum" origin={["page", "engine"]}
      originNote="the areas of Examples 3 and 4, compared in this chapter">
      <Text size="sm">
        The fire of Example 3 and the pump row of Example 4 are two causes on
        one drum, at its assumed MAWP of {fx(mawpBarg, 2)} barg, each sized at
        its own relieving pressure and in its own phase.  The device is sized
        for the larger area, whichever cause moves more mass.
      </Text>
      <PanTable>
        <Table.Thead>
          <Table.Tr><Table.Th>cause</Table.Th><Table.Th>P1 [bar abs]</Table.Th><Table.Th>W [kg/h]</Table.Th><Table.Th>required A [mm2]</Table.Th><Table.Th>verdict</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {scenarios.map((s) => (
            <Table.Tr key={s.id}>
              <Table.Td>{LABEL[s.id]}</Table.Td>
              <Table.Td>{P1(s.id)}</Table.Td>
              <Table.Td>{fx(s.W_kg_h, 0)}</Table.Td>
              <Table.Td>{s.A_mm2 === null ? "not sized" : fx(s.A_mm2, 0)}</Table.Td>
              <Table.Td>{verdict(s.id)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="sm">
        {ready && gov.byArea !== null
          ? (gov.byArea === gov.byFlow
              ? <>Here the cause with the most mass also needs the larger area;
                  the ordering depends on the pump flow and on the wetted area.</>
              : <>The {gov.byFlow === "pump" ? "pump" : "fire"} moves more mass,
                  and the {gov.byArea === "fire" ? "fire" : "pump"} needs the
                  larger valve: a kilogram of vapor needs far more area than a
                  kilogram of liquid.</>)
          : "—"}
      </Text>
      <PanelNote>
        No engine run beyond the two examples it reads.  The third row is
        listed and left out of the comparison: a liquid at its boiling point
        flashes in the valve (section on the liquid valve), so the single-phase
        equations cannot size it, and a valve sized on the other two rows is
        not sized for it.  The engine&apos;s reliefValve sizer applies the same
        largest-area rule.
      </PanelNote>
    </Example>
  );
}

// ---- Example 6: the two-phase multiplier ------------------------------------------

function TwoPhaseExample({ fire }: { fire: FireOutcome | null }): JSX.Element {
  const [x, setX] = useState(0.1);
  const W = fire ? ventMassFlow(fire.Q_W, fire.lambda_J_kg, x) * 3600 : NaN;
  return (
    <Example n={6} title="The heat of Example 3 vented two-phase" origin={["page", "engine"]}
      originNote="the heat input and latent heat of Example 3 put through the restricted energy estimate of this section">
      <Box style={KNOB_GRID}>
        <KnobNumber label="vapor mass fraction x of what leaves" value={x}
          min={0.01} max={1} step={0.01} decimals={3} onChange={(v) => setX(Math.min(1, Math.max(0.01, v)))} />
      </Box>
      <PanTable>
        <Table.Thead>
          <Table.Tr><Table.Th>what leaves</Table.Th><Table.Th>mass to vent, restricted energy estimate [kg/h]</Table.Th><Table.Th>× the all-vapor vent</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          <Table.Tr><Table.Td>all vapor (Example 3)</Table.Td><Table.Td>{fx(fire?.W_kg_h, 0)}</Table.Td><Table.Td>1</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>a mixture with x = {fx(x, 3)}</Table.Td><Table.Td>{fx(W, 0)}</Table.Td><Table.Td>{fx(1 / x, 1)}</Table.Td></Table.Tr>
        </Table.Tbody>
      </PanTable>
      <PanelNote>
        The heat input and latent heat of Example 3 are put through the
        restricted estimate of latent-heat removal only to show the factor
        1/x; a fire on a solvent drum is not a runaway, and the result is
        not a vent size.  Under the estimate&apos;s hypotheses the power is
        fixed, no gas is made, and the liquid leaving carries no enthalpy and
        does not flash on the way out; a real vent breaks each of them, and
        the liquid it discharges takes reacting mass with it.  The area that
        mass needs is the omega method&apos;s question, which lies outside
        this chapter.
      </PanelNote>
    </Example>
  );
}

// ---- Example 7: every cause of three items, recorded ------------------------------

const VALVES: readonly { id: string; name: string }[] = [
  { id: "column17/psv_shell", name: "column shell, set at 2 barg" },
  { id: "hx/psv_tube", name: "exchanger, tube side, set at 1 barg" },
  { id: "hx/psv_shell", name: "exchanger, shell side, set at 3 barg" },
  { id: "FuelDrum/psv", name: "fuel drum, set at 5 barg" },
];
const CAUSE: Record<string, string> = {
  "coolingFailure/distillate": "condenser fails", "blockedOutlet/bottoms": "bottoms line blocked",
  "blockedOutlet/distillate": "distillate line blocked", "blockedOutlet/hotOut": "nitrogen outlet blocked",
  "tubeRupture/coldShell": "one tube broken", "thermalExpansion/coldShell": "water shut in and heated",
  "controlValveFailure/Purge": "regulator fully open", "blockedOutlet/FuelGas": "gas outlet blocked",
};
const causeOf = (r: ReliefRow): string => CAUSE[`${r.cause}/${r.stream}`] ?? r.cause;
/** Whole numbers from 1000 up, n significant digits below. */
const sig = (v: number, n = 3): string =>
  v >= 1000 ? Math.round(v).toLocaleString("en-US").replace(/,/g, "\u202f") : String(Number(v.toPrecision(n)));

/** The required areas on a logarithmic axis, one line per cause, grouped by valve. */
function AreaChart(): JSX.Element {
  const x0 = 210, x1 = 500, rowH = 22, headH = 26;
  const x = (A: number) => x0 + ((Math.log10(A) + 1) / 5) * (x1 - x0);
  let y = 30;
  const groups = VALVES.map((v) => {
    const head = y + 14;
    y += headH;
    const rows = sizedRows(v.id).map((r) => { const at = y + rowH / 2; y += rowH; return { r, at }; });
    y += 6;
    return { v, head, rows };
  });
  const H = y + 22, W = 720;
  return (
    <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block", minWidth: 600, maxWidth: 820 }}
        role="img" aria-label={"Required relief area of each cause on a logarithmic axis: "
          + VALVES.map((v) => `${v.name}: ${sizedRows(v.id).map((r) => `${causeOf(r)} ${sig(r.A!)} mm2`).join(", ")}`).join("; ")}>
        {[0.1, 1, 10, 100, 1000, 10000].map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={24} y2={H - 20} style={{ stroke: FRAME }} strokeWidth={1} />
            <text x={x(t)} y={H - 6} textAnchor="middle" fontSize={11} style={{ fill: INK }}>{t.toLocaleString("en-US").replace(/,/g, "\u202f")}</text>
          </g>
        ))}
        <text x={x0} y={14} fontSize={11} style={{ fill: INK }}>required area, mm² (each line is ten times the last)</text>
        <text x={612} y={14} textAnchor="end" fontSize={11} style={{ fill: INK }}>flow, kg/h</text>
        <text x={W - 6} y={14} textAnchor="end" fontSize={11} style={{ fill: INK }}>area, mm²</text>
        {groups.map(({ v, head, rows }) => (
          <g key={v.id}>
            <text x={4} y={head} fontSize={12} fontWeight={600} style={{ fill: TEXT }}>{v.name}</text>
            {rows.map(({ r, at }, i) => (
              <g key={causeOf(r)}>
                <text x={16} y={at + 4} fontSize={12} style={{ fill: TEXT }}>{causeOf(r)}</text>
                <circle cx={x(r.A!)} cy={at} r={6} strokeWidth={2}
                  style={{ stroke: r.phase === "liquid" ? HUE_MAWP : HUE_P1,
                    fill: i === 0 ? (r.phase === "liquid" ? HUE_MAWP : HUE_P1) : "var(--mantine-color-body)" }} />
                <text x={612} y={at + 4} textAnchor="end" fontSize={12} style={{ fill: TEXT }}>{sig(r.W!)}</text>
                <text x={W - 6} y={at + 4} textAnchor="end" fontSize={12} fontWeight={i === 0 ? 700 : 400} style={{ fill: TEXT }}>{sig(r.A!)}</text>
              </g>
            ))}
          </g>
        ))}
      </svg>
      <Group gap="md" mt={4}>
        <Text size="xs"><span style={{ color: HUE_P1 }}>●</span> gas or vapor</Text>
        <Text size="xs"><span style={{ color: HUE_MAWP }}>●</span> liquid</Text>
        <Text size="xs">filled: the cause that governs its valve</Text>
      </Group>
    </Box>
  );
}

function RecordedExample(): JSX.Element {
  const one = (valve: string, cause: string): ReliefRow =>
    RELIEF_ROWS.find((r) => r.valve === valve && r.cause === cause && r.A !== undefined)!;
  const rupture = one("hx/psv_tube", "tubeRupture"), gas = one("hx/psv_tube", "blockedOutlet");
  const trapped = one("hx/psv_shell", "thermalExpansion"), open = one("FuelDrum/psv", "controlValveFailure");
  const lo = RELIEF_SWEEP[0]!, hi = RELIEF_SWEEP[RELIEF_SWEEP.length - 1]!;
  const not = RELIEF_ROWS.filter((r) => r.valve === "column17/psv_shell" && r.status === "NOT DECLARED").length;
  return (
    <Example n={7} title="Eight causes on four valves" origin={["engine"]}
      originNote="recorded runs of the shipped cases column17b_relief_scenarios, heatExchanger06b_relief_scenarios and letdown02_regulator_fails_open; nothing runs in the browser">
      <AreaChart />
      <Text size="sm">
        The order by flow is not the order by area.  On the tube side of the exchanger the water of one broken
        tube is {fx(rupture.W! / gas.W!, 1)} times the mass of the nitrogen and needs {fx(100 * rupture.A! / gas.A!, 0)} % of the area.  The
        broken tube is a hole of 4 cm²: water behind {fx(trapped.P1! - rupture.P1!, 1)} bar leaves it at about 20 m/s, less the
        0.61 of a sharp edge, which is five liters in each second.
      </Text>
      <Text size="sm">
        The water shut in the shell asks for {sig(trapped.A!, 2)} mm², less than any valve that is made.  The finding is
        that the smallest valve must be there: a full, closed shell gains several bar for each degree.  Behind the
        regulator the load is {sig(open.W!)} kg/h, more than twice the normal flow, and the process does not decide it: the valve
        that was bought does.
      </Text>
      <Text size="sm">
        The same column built for other design pressures, with the same failed condenser:
      </Text>
      <PanTable>
        <Table.Thead>
          <Table.Tr><Table.Th>design pressure [barg]</Table.Th><Table.Th>relieving pressure [bar abs]</Table.Th><Table.Th>latent heat [kJ/mol]</Table.Th><Table.Th>load [kg/h]</Table.Th><Table.Th>area [mm²]</Table.Th><Table.Th>the bottoms would boil at [K]</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {RELIEF_SWEEP.map((r) => (
            <Table.Tr key={r.design}>
              <Table.Td>{r.design}</Table.Td><Table.Td>{fx(r.P1, 2)}</Table.Td><Table.Td>{fx(r.lambda / 1000, 1)}</Table.Td>
              <Table.Td>{sig(r.W)}</Table.Td><Table.Td>{sig(r.A)}</Table.Td><Table.Td>{fx(r.bottomsT, 0)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="sm">
        From {lo.design} to {hi.design} barg the load rises by {fx(100 * (hi.W / lo.W - 1), 0)} %, because a kilogram of vapor needs less heat, and
        the area falls to {fx(100 * hi.A / lo.A, 0)} % of what it was, because the vapor is denser and has more pressure behind it.  The
        steam of the reboiler arrives at {fx(lo.steamT, 0)} K.  In every row the bottoms would have to be hotter than that to
        boil, so the reboiler would stop before the relief valve reached its full flow: each load is an upper bound.
      </Text>
      <PanelNote>
        The two blocked liquid outlets of the column are at their boiling point at 1 atm, the back pressure, so they do
        not flash in the valve.  The column&apos;s table also rules out a failed feed valve, with its reason, and lists {not} causes as
        not declared: a fire, a broken tube and a liquid shut in.  Nobody has judged them for this exercise, and a real study would have to.
      </PanelNote>
    </Example>
  );
}

// ---- The chapter --------------------------------------------------------------------

export function OverpressureTool(): JSX.Element {
  const [fire, setFire] = useState<FireOutcome | null>(null);
  const [liquid, setLiquid] = useState<LiquidOutcome | null>(null);
  //  ONE drum, so ONE assumed MAWP for the liquid row and the fire example.
  const [drumMawp, setDrumMawp] = useState(FIRE_DEFAULT_MAWP_BARG);
  const lad = useLadder();
  const opG = lad.opBarg * 1e5;
  const ladder = preliminaryLadder(opG, Math.max(1, lad.mawpRatio));
  const p1g = maxAccumulatedGauge(ladder.mawp, lad.c);

  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const title = (n: number): string => OVERPRESSURE_STEPS.find((s) => s.n === n)!.title;
  const sourcesNode = (
    <Box>
      {OVERPRESSURE_SOURCES.map((s) => (
        <Box key={s.id} mt={6}>
          <Text size="sm">{s.cite}</Text>
          <Text size="xs" c="dimmed">{s.used}</Text>
        </Box>
      ))}
    </Box>
  );
  const crossReference = (
    <Text size="sm">
      The cooling-failure scenario, the accumulation and the criticality classes
      for which this vent is the barrier are treated in the chapter on{" "}
      <Anchor component="button" type="button"
        onClick={() => setActiveMethodTool("process-safety")}>
        process safety: inherent safety and layers of protection
      </Anchor>.
    </Text>
  );

  //  The figure and its controls stand first: its top is on the first screen.
  const blocks: LessonBlock[] = [
    { id: "pressure-levels", title: title(6),
      pieces: [bench(<LadderControls s={lad} />), bench(<LadderExample s={lad} />), { kind: "step", n: 6 }] },
    { id: "devices", title: title(7), pieces: [{ kind: "step", n: 7 }] },
    { id: "governing-scenario", title: title(1), pieces: [{ kind: "step", n: 1 }] },
    { id: "blocked-outlet", title: title(2), pieces: [{ kind: "step", n: 2 }] },
    { id: "external-fire", title: title(3), pieces: [{ kind: "step", n: 3 }] },
    { id: "cooling-failure", title: title(4), pieces: [{ kind: "step", n: 4 }] },
    { id: "other-causes", title: title(5), pieces: [{ kind: "step", n: 5 }] },
    { id: "gas-critical", title: title(8), pieces: [{ kind: "step", n: 8 }] },
    { id: "gas-subcritical", title: title(9),
      pieces: [{ kind: "step", n: 9 }, bench(<LoopExample />),
        bench(<FireExample mawpBarg={drumMawp} setMawp={setDrumMawp} onOutcome={setFire} />)] },
    { id: "liquid-valve", title: title(10),
      pieces: [{ kind: "step", n: 10 },
        bench(<LiquidExample mawpBarg={drumMawp} onOutcome={setLiquid} />)] },
    { id: "standard-orifice", title: title(11),
      pieces: [{ kind: "step", n: 11 },
        bench(<GoverningExample fire={fire} liquid={liquid} mawpBarg={drumMawp} />)] },
    { id: "disposal", title: title(12), pieces: [{ kind: "step", n: 12 }] },
    { id: "two-phase-venting", title: title(13),
      pieces: [{ kind: "step", n: 13 }, bench(<TwoPhaseExample fire={fire} />)] },
    { id: "accumulation-and-vent", title: title(14),
      pieces: [{ kind: "step", n: 14 }, bench(crossReference)] },
    { id: "every-cause", title: title(15), pieces: [{ kind: "step", n: 15 }, bench(<RecordedExample />)] },
    { id: "sources", title: "Sources and how each was reached", pieces: [bench(sourcesNode)] },
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Overpressure: scenarios, devices and relief sizing",
    question: OVERPRESSURE_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          The declared vessel: operating {fx(lad.opBarg, 2)} barg, MAWP {bar(ladder.mawp)} barg,
          relieving pressure P1 = {bar(p1g + P_ATM_PA)} bar abs.
        </Text>
        <OriginMark of={["page", "assumption"]} arithmetic="the Design Guide's design-pressure rule, the MAWP declared, and the accumulation of the pressure-vessel code" />
      </Group>
    ),
    steps: OVERPRESSURE_STEPS, quiz: OVERPRESSURE_QUIZ, limits: OVERPRESSURE_LIMITS,
    blocks,
  };
  const alerts = (
    <Alert color="gray" variant="light" title="Scope">
      <Text size="sm">
        The Design Guide chapter{" "}
        <Anchor component="button" type="button"
          onClick={() => openGuide(guideUrl("designGuide", DESIGN_GUIDE_RELIEF))}>
          Pressure relief, flare &amp; safety basics
        </Anchor>{" "}
        is the orientation this chapter expands, and its disclaimer holds
        here: nothing in this chapter is a design for a real plant.
      </Text>
    </Alert>
  );
  return <LessonDocument tool="overpressure" doc={doc} alerts={alerts} />;
}
