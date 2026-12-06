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
  CompressorChoiceTool -- the chapter "Compressor selection" (C510; a handbook
  chapter with a live engine since C535, docs/design/c535-handbook-chapter.md).
  The chapter is DATA (compressorChoiceLesson.ts), the arithmetic is
  compressorChoiceMath.ts's, the drawings compressorChoiceDrawings.tsx's.

  FORM.  `form: "handbook"`: the opening paragraph is the summary; the
  selection chart and its controls come first, drawn from the engine's sheet at
  once; one section per quantity or method; nine worked examples where their
  quantity is defined; problems last.  Nothing waits for an answer.

  WHAT IS THE ENGINE'S.  Two live runs (choupoSolve in the browser): the air
  machine of the staged-design witness and the make-up compressor of the
  ammonia plant witness (the two constants of compression.ts).  From their
  design sheets the page reads each duty (actual inlet flow, ratio), the
  SELECTION CHART the engine selected from (the C510 export), the sections,
  the impellers, the limits applied, the driver and the list of defaulted
  inputs with their pages.  Example 8 re-runs the air machine at the total
  flow an anti-surge valve makes it pass, and again at the suction temperature
  of an uncooled recycle.  The reference plant's four compressors (Example 2)
  are a RECORDED run (compressorChoicePlant.ts), marked so.
  WHAT IS THE PAGE'S, marked so: the point-in-region rule (held to the
  engine's own pick), the gas swap, the specific speed at stated speeds, the
  staging at one exponent, the driver-limited pressure, the mass balance of
  the recycle.  AUTHORED: the service table.  SET BY THE READER: the duty
  point, the vessel's pressure, the surge flow and the shut-off head (the
  engine holds no characteristic map).
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { Alert, Anchor, Badge, Box, Button, Group, Loader, SegmentedControl, Slider, Stack,
  Table, Text, Title } from "@mantine/core";

import { findDesignSheet } from "../../case/designSheet.js";
import { useMethodRun, type MethodRunState } from "../../case/methodRun.js";
import {
  COMPRESSION_REAL_UNIT, COMPRESSION_REAL_WITNESS, COMPRESSION_UNIT, COMPRESSION_WITNESS,
  maxStageRatio, readCompressionSheet, staged, type CompressionSheet,
} from "./compression.js";
import {
  antiSurge, driverCeilingRatio, eligible, enginePick, m3hFromCfm, readChart, readDuty,
  shutOffRatio, suctionMix, swapGas, type DutyRead,
} from "./compressorChoiceMath.js";
import { PLANT_COMPRESSORS, PLANT_RECORD, PLANT_RUN } from "./compressorChoicePlant.js";
import { MachineChart, RecycleBar } from "./compressorChoiceDrawings.js";
import {
  CC_LIMITS, CC_OPENING, CC_QUIZ, CC_STEPS, ENGINE_COMMON, GRID, GRID_MACHINES, GRID_QUESTIONS,
  TYPE_DEFAULTS, type Favour, type GridQuestionId,
} from "./compressorChoiceLesson.js";
import { KnobSlider, PanelNote } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark, type EngineRun } from "./origin.js";
import { setActiveMethodTool } from "./registry.js";


/** The feed the air witness declares (0/feed): the page scales it for Example 8. */
export const AIR_FEED_KMOL_H = { N2: 360.0, O2: 95.0 } as const;
export const AIR_FEED_T = 298.15;

const KNOB_GRID = {
  display: "grid", gap: 12,
  gridTemplateColumns: "repeat(auto-fit, minmax(min(200px, 100%), 1fr))",
} as const;

const fx = (v: number | null | undefined, d: number): string =>
  typeof v === "number" && Number.isFinite(v) ? v.toFixed(d) : "—";

function PanTable({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder withColumnBorders fz="xs" mt={6}>{children}</Table>
    </Box>
  );
}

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
      <Alert color="red" variant="light" title="The engine reported an error: its message, verbatim">
        <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{err}</Text>
      </Alert>
    );
  }
  if (runs.some((r) => r.busy || r.result === null)) {
    return (
      <Group gap="sm" wrap="nowrap" align="center" data-cc-waiting="">
        <Loader size="xs" />
        <Text size="xs" c="dimmed">{what}</Text>
      </Group>
    );
  }
  return null;
}

/** A slider on a logarithmic scale: `value` is the true quantity. */
function LogSlider({ label, value, min, max, onChange, unit, digits = 0 }: {
  label: string; value: number; min: number; max: number; unit?: string; digits?: number;
  onChange: (v: number) => void;
}): JSX.Element {
  return (
    <Box style={{ minWidth: 0 }}>
      <Text size="xs" fw={600}>{label}: {fx(value, digits)}{unit ? ` ${unit}` : ""}</Text>
      <Slider size="xs" mt={6} min={Math.log10(min)} max={Math.log10(max)} step={0.01}
        value={Math.log10(Math.min(max, Math.max(min, value)))}
        scale={(v) => Math.pow(10, v)} label={null}
        onChange={(v) => onChange(Math.pow(10, v))} aria-label={label} />
    </Box>
  );
}

interface RunSheets {
  sheet: CompressionSheet | { error: string } | null;
  compressor: ReturnType<typeof findDesignSheet> | null;
  duty: DutyRead | { error: string } | null;
  driverKW: number | null;
}

function readRun(run: MethodRunState, unit: string): RunSheets {
  if (!run.result) return { sheet: null, compressor: null, duty: null, driverKW: null };
  const sheet = readCompressionSheet(run.result.designFiles, unit);
  const ds = findDesignSheet(run.result.designFiles, unit, "compressor");
  const duty = "error" in sheet ? sheet : readDuty(ds?.compressor ?? null, sheet);
  const dv = ds?.sizing.find((s) => s.key === "driverRating")?.value;
  return { sheet, compressor: ds, duty, driverKW: typeof dv === "number" ? dv : null };
}

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;
const MONO = { size: "xs", ff: "monospace", style: { whiteSpace: "pre-wrap", overflowWrap: "anywhere" } } as const;

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, card, children }: {
  n: number; title: string; card?: string; children: React.ReactNode;
}): JSX.Element {
  return (
    <Box p="xs" data-example={n} {...(card ? { "data-cc-card": card } : {})} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

/** A sizing key of a design sheet, or undefined. */
const sz = (ds: ReturnType<typeof findDesignSheet> | null, key: string): number | undefined =>
  ds?.sizing.find((s) => s.key === key)?.value;

/** The shaft speeds of Example 5: a two-pole motor on a 50 Hz supply turns at
 *  60 x 50 = 3000 rev/min; a speed-increasing gear of ratio 2, 4 or 8 follows. */
const MOTOR_SPEED_RPM = 60 * 50;
const GEAR_RATIOS = [1, 2, 4, 8] as const;

const FAVOUR_COLOR: Record<Favour, string> = { favoured: "teal", neutral: "gray", against: "orange" };

export function CompressorChoiceTool(): JSX.Element {
  // ---- the runs ---------------------------------------------------------------
  const air = useMethodRun(COMPRESSION_WITNESS, [], "shipped", "choupoSolve");
  const plant = useMethodRun(COMPRESSION_REAL_WITNESS, [], "shipped", "choupoSolve");
  const A = useMemo(() => readRun(air, COMPRESSION_UNIT), [air.result]);          // eslint-disable-line react-hooks/exhaustive-deps
  const P = useMemo(() => readRun(plant, COMPRESSION_REAL_UNIT), [plant.result]); // eslint-disable-line react-hooks/exhaustive-deps
  const dutyA = A.duty && !("error" in A.duty) ? A.duty : null;
  const dutyP = P.duty && !("error" in P.duty) ? P.duty : null;
  const sheetA = A.sheet && !("error" in A.sheet) ? A.sheet : null;
  const sheetP = P.sheet && !("error" in P.sheet) ? P.sheet : null;
  const chart = readChart(A.compressor?.compressor ?? null);
  const runAir: EngineRun = { mode: "live", case: COMPRESSION_WITNESS, busy: air.busy };
  const runBoth: EngineRun = { mode: "live", case: `${COMPRESSION_WITNESS} and ${COMPRESSION_REAL_WITNESS}`, busy: air.busy || plant.busy };
  const runRecorded: EngineRun = { mode: "recorded", case: PLANT_RUN.case, commit: PLANT_RUN.engineCommit };

  // ---- state ------------------------------------------------------------------
  const [machineOf, setMachineOf] = useState<"air" | "plant">("air");
  const [dutyPt, setDutyPt] = useState<{ cfm: number; ratio: number } | null>(null);
  const [ceilingMachine, setCeilingMachine] = useState<"positive" | "centrifugal">("positive");
  const [vesselBar, setVesselBar] = useState(14);
  const [shutOff, setShutOff] = useState(1.1);
  const [demand, setDemand] = useState(0.5);
  const [surgeFrac, setSurgeFrac] = useState(0.7);
  const [margin, setMargin] = useState(0.1);
  const [cooled, setCooled] = useState<"cooled" | "uncooled">("uncooled");

  const pending = <Waiting runs={[air, plant]} what="the engine is running the air machine and the ammonia plant" />;
  const pendingAir = <Waiting runs={[air]} what="the engine is running the air machine" />;

  // ---- the selection chart and its controls (first screen) ---------------------
  const duty = dutyPt ?? (dutyA ? { cfm: dutyA.cfm, ratio: dutyA.ratio } : { cfm: 1e3, ratio: 5 });
  const pick = !("error" in chart) ? enginePick(chart, duty.cfm, duty.ratio) : null;
  const elig = !("error" in chart) ? eligible(chart, duty.cfm, duty.ratio) : [];
  const atEngine = dutyA !== null && !dutyPt;
  const chartCard = (
    <Box data-cc-card="chart">
      <OriginMark of={["engine", "reference", "assumption"]} run={runAir} set={["actual inlet flow", "overall pressure ratio"]}
        note="the regions are the engine's, published in its design sheet from Brown 2005 Fig 1-2 (p.3); the duty point is set by the reader; the diamonds are a recorded run" />
      {"error" in chart ? (
        air.result !== null ? (
          <Alert color="orange" variant="light" mt={8} data-cc-nochart="">
            The engine&apos;s sheet carries no selection chart: {chart.error}.
          </Alert>
        ) : <Box mt={8}>{pendingAir}</Box>
      ) : (
        <>
          <Box mt={8} style={KNOB_GRID}>
            <LogSlider label="actual inlet flow" value={duty.cfm} min={1e2} max={1e6} unit="cfm"
              onChange={(v) => setDutyPt({ cfm: v, ratio: duty.ratio })} />
            <LogSlider label="overall pressure ratio" value={duty.ratio} min={1.05} max={200} digits={2}
              onChange={(v) => setDutyPt({ cfm: duty.cfm, ratio: v })} />
            <Stack gap={4} justify="flex-end">
              <Group gap={6}>
                <Button size="xs" variant="light" disabled={!dutyA}
                  onClick={() => dutyA && setDutyPt({ cfm: dutyA.cfm, ratio: dutyA.ratio })}>duty of the air machine</Button>
                <Button size="xs" variant="light" disabled={!dutyP}
                  onClick={() => dutyP && setDutyPt({ cfm: dutyP.cfm, ratio: dutyP.ratio })}>duty of the make-up compressor</Button>
              </Group>
            </Stack>
          </Box>
          <Figure caption={<>Compressor selection chart. Abscissa: actual inlet flow, cfm at suction conditions, logarithmic. Ordinate: overall
            pressure ratio, logarithmic. The regions are those the engine selects from (the figure of Brown 2005 as the engine reads it, good to
            about 3 % of an edge). Circle: the duty point ({fx(duty.cfm, 0)} cfm = {fx(m3hFromCfm(duty.cfm), 0)} m³/h, ratio {fx(duty.ratio, 2)}),
            moved by dragging or by the two controls. A region that holds the point is drawn heavy; the engine&apos;s selection carries a star.
            Diamonds: the four compressors of the reference ammonia plant, a recorded run (Example 2).</>}>
            <MachineChart regions={chart.regions} duty={duty} picked={pick?.machine ?? null} eligible={elig}
              onMove={(cfm, ratio) => setDutyPt({ cfm, ratio })}
              points={PLANT_COMPRESSORS.map((p) => ({ name: p.name, cfm: p.cfm, ratio: p.ratio }))} />
          </Figure>
          <Text size="sm" data-cc-pick="">
            {elig.length === 0
              ? <>No region holds this point. </>
              : <>Regions that hold the point: <b>{elig.join(", ")}</b>. </>}
            {pick && pick.how === "region" && elig.length > 1 && (
              <>Two regions overlap here; the engine takes the first in its list, <b>{pick.machine}</b>, a convention of the engine (the source gives no tie-break). </>
            )}
            {pick && pick.how === "region" && elig.length === 1 && <>Selection by the engine&apos;s rule: <b>{pick.machine}</b>. </>}
            {pick && pick.how === "belowChart" && (
              <>The ratio is below the chart&apos;s lowest edge, where the figure draws nothing: the engine takes the first type whose flow range holds the flow, <b>{pick.machine}</b> (a booster or circulator duty). </>
            )}
            {pick && pick.how === "outside" && (
              <>The point is outside every region; the engine takes <b>reciprocating</b>, the only type that reaches the highest ratios. </>
            )}
            {pick && pick.how === "beyondFlow" && (
              <>Above 10⁶ cfm the engine stops and asks for the type and the parallel trains to be declared. </>
            )}
            {atEngine && A.compressor?.compressor && (
              <>For the air machine&apos;s own duty the engine&apos;s sheet says: “{A.compressor.compressor.selection}”.</>
            )}
          </Text>
        </>
      )}
      <PanelNote>
        The chart is read from the design sheet of {COMPRESSION_WITNESS} (`compressor {"{ chart ( … ) }"}`); the point-in-region rule and
        the fall-backs are the page&apos;s copy of the engine&apos;s rule, and a test holds them to the engine&apos;s own selection.
      </PanelNote>
    </Box>
  );

  // ---- Example 1: two duties of the engine on the chart ------------------------
  const pickOf = (d: DutyRead | null) => (d && !("error" in chart) ? enginePick(chart, d.cfm, d.ratio) : null);
  const exampleDuties = (
    <Example n={1} title="Two duties of the engine on the chart" card="duty">
      <OriginMark of={["engine", "page"]} run={runBoth}
        arithmetic="1 m³/s = 2118.88 cfm; the page's selection is its copy of the engine's rule applied to the engine's flow and ratio" />
      {pending}
      <PanTable>
        <Table.Thead>
          <Table.Tr><Table.Th>from the engine&apos;s design sheets</Table.Th><Table.Th>air machine</Table.Th><Table.Th>make-up compressor, ammonia plant</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          <Table.Tr><Table.Td>actual inlet flow [m³/h]</Table.Td><Table.Td>{fx(dutyA?.m3h, 0)}</Table.Td><Table.Td>{fx(dutyP?.m3h, 0)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>actual inlet flow [cfm]</Table.Td><Table.Td>{fx(dutyA?.cfm, 0)}</Table.Td><Table.Td>{fx(dutyP?.cfm, 0)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>suction pressure [bar abs]</Table.Td><Table.Td>{fx(dutyA ? dutyA.P1 / 1e5 : undefined, 2)}</Table.Td><Table.Td>{fx(dutyP ? dutyP.P1 / 1e5 : undefined, 2)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>discharge pressure [bar abs]</Table.Td><Table.Td>{fx(dutyA ? dutyA.P2 / 1e5 : undefined, 2)}</Table.Td><Table.Td>{fx(dutyP ? dutyP.P2 / 1e5 : undefined, 2)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>overall pressure ratio</Table.Td><Table.Td>{fx(dutyA?.ratio, 2)}</Table.Td><Table.Td>{fx(dutyP?.ratio, 2)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>molar mass [kg/kmol]</Table.Td><Table.Td>{fx(dutyA?.MW, 2)}</Table.Td><Table.Td>{fx(dutyP?.MW, 2)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>mass flow [kg/s]</Table.Td><Table.Td>{fx(dutyA?.mdot, 3)}</Table.Td><Table.Td>{fx(dutyP?.mdot, 3)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>type the engine selected</Table.Td><Table.Td>{A.compressor?.compressor?.machine ?? "—"}</Table.Td><Table.Td>{P.compressor?.compressor?.machine ?? "—"}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>type by the page&apos;s copy of the rule</Table.Td><Table.Td>{pickOf(dutyA)?.machine ?? "—"}</Table.Td><Table.Td>{pickOf(dutyP)?.machine ?? "—"}</Table.Td></Table.Tr>
        </Table.Tbody>
      </PanTable>
      {P.compressor?.compressor && (
        <Text size="sm">
          The sheet of the make-up compressor says: “{P.compressor.compressor.selection}”.
        </Text>
      )}
    </Example>
  );

  // ---- Example 2: the recorded plant points ------------------------------------
  const examplePlant = (
    <Example n={2} title="Four compressors of the reference ammonia plant (recorded run)">
      <OriginMark of={["engine", "page"]} run={runRecorded}
        arithmetic="the last column is the page's copy of the engine's rule applied to the recorded flow and ratio, on the chart the live air run publishes" />
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>unit</Table.Th><Table.Th>actual inlet flow [cfm]</Table.Th><Table.Th>[m³/h]</Table.Th><Table.Th>overall ratio</Table.Th>
            <Table.Th>staged shaft power [kW]</Table.Th><Table.Th>type the engine named</Table.Th><Table.Th>type by the page&apos;s rule</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {PLANT_COMPRESSORS.map((p) => (
            <Table.Tr key={p.name} data-cc-plant={p.name}>
              <Table.Td>{p.name}</Table.Td><Table.Td>{fx(p.cfm, 0)}</Table.Td><Table.Td>{fx(m3hFromCfm(p.cfm), 0)}</Table.Td>
              <Table.Td>{fx(p.ratio, 2)}</Table.Td><Table.Td>{fx(p.powerShaftKW, 0)}</Table.Td><Table.Td>{p.machine}</Table.Td>
              <Table.Td>{!("error" in chart) ? (enginePick(chart, p.cfm, p.ratio).machine ?? "—") : "—"}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="sm">
        All four lie in or below the centrifugal region. The recycle compressor has the lowest ratio and the lowest power of the four: it
        circulates the loop against its pressure drop only, a duty below the chart&apos;s lowest edge, which the engine assigns by flow range alone.
      </Text>
      <PanelNote>Recorded {PLANT_RUN.date}: {PLANT_RECORD}</PanelNote>
    </Example>
  );

  // ---- Example 3: one volume and ratio, two gases --------------------------------
  const base = machineOf === "air" ? dutyA : dutyP;
  const other = machineOf === "air" ? dutyP : dutyA;
  const swap = base && other ? swapGas(base, other) : null;
  const exampleSwap = (
    <Example n={3} title="One volume flow and ratio, two gases">
      <OriginMark of={["engine", "page"]} run={runBoth}
        arithmetic="ṁ = P₁ M Q / (Z R T₁);  H = (Z R_s T₁/m)(r^m − 1);  W_s = (1 + μ) ṁ H / η_p, one section, with the other gas's M, n, Z and η_p from its own sheet" />
      {pending}
      <Box>
        <Text size="xs" fw={600}>Duty taken (volume flow, ratio and suction state)</Text>
        <SegmentedControl size="xs" fullWidth mt={4} value={machineOf}
          onChange={(v) => setMachineOf(v as "air" | "plant")} aria-label="whose duty"
          data={[{ value: "air", label: "of the air machine" },
                 { value: "plant", label: "of the make-up compressor" }]} />
      </Box>
      {base && other && swap && (
        <>
          <PanTable>
            <Table.Thead>
              <Table.Tr><Table.Th>at {fx(base.m3h, 0)} m³/h, ratio {fx(base.ratio, 2)}</Table.Th><Table.Th>its own gas (engine, stage 1)</Table.Th><Table.Th>the other gas (page, one section)</Table.Th></Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              <Table.Tr><Table.Td>molar mass [kg/kmol]</Table.Td><Table.Td>{fx(base.MW, 2)}</Table.Td><Table.Td>{fx(other.MW, 2)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>polytropic exponent n</Table.Td><Table.Td>{fx(base.n, 3)}</Table.Td><Table.Td>{fx(other.n, 3)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>mass flow [kg/s]</Table.Td><Table.Td>{fx(base.mdot, 3)}</Table.Td><Table.Td>{fx(swap.mdot, 3)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>head [kJ/kg]</Table.Td><Table.Td>{fx(base.head1 / 1000, 1)} (stage 1 of {base.nStages})</Table.Td><Table.Td>{fx(swap.head / 1000, 1)} (whole ratio)</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>shaft power [kW]</Table.Td><Table.Td>{fx(base.powerShaft, 0)} (staged design)</Table.Td><Table.Td>{fx(swap.power, 0)} (one section)</Table.Td></Table.Tr>
            </Table.Tbody>
          </PanTable>
          <Text size="sm" data-cc-swap="">
            The mass flow changes by a factor of {fx(Math.max(swap.mdot / base.mdot, base.mdot / swap.mdot), 1)}, in proportion to the molar
            mass; the volume flow and the ratio, which place the duty on the chart, are unchanged. The two heads and the two powers of the
            table are not on the same basis (the engine&apos;s are of its staged, intercooled design; the page&apos;s of one uncooled section) and
            are not to be compared with each other.
          </Text>
        </>
      )}
      <PanelNote>
        The other gas is taken at the first machine&apos;s suction pressure and temperature, with its own exponent, compressibility and
        efficiency from its sheet.
      </PanelNote>
    </Example>
  );

  // ---- the two tables of section 3 ----------------------------------------------
  const typesTable = (
    <Box data-cc-card="types">
      <OriginMark of={["engine", "reference"]}
        note="the constants of the engine's compressor design (src/postProcessing/sizing/CompressorDesign.cpp), each with the page of Brown (2005) the engine cites for it; a test holds this table to the C++" />
      <PanTable>
        <Table.Thead>
          <Table.Tr><Table.Th>type</Table.Th><Table.Th>principle</Table.Th><Table.Th>efficiency taken</Table.Th><Table.Th>mechanical loss</Table.Th>
            <Table.Th>discharge-temperature limit</Table.Th><Table.Th>ratio of one stage</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {TYPE_DEFAULTS.map((t) => (
            <Table.Tr key={t.machine} data-cc-type={t.machine}>
              <Table.Td><b>{t.machine}</b></Table.Td>
              <Table.Td>{t.principle}</Table.Td>
              <Table.Td>{t.eta !== null ? `${fx(t.eta, 2)} ${t.etaKind}` : `${t.etaKind}, from a curve`}: {t.etaSource}</Table.Td>
              <Table.Td>{fx(t.mech * 100, 0)} %: {t.mechSource}</Table.Td>
              <Table.Td>{t.Tmax !== null ? `${fx(t.Tmax, 1)} K (${fx(t.Tmax - 273.15, 1)} °C): ` : ""}{t.TmaxSource}</Table.Td>
              <Table.Td>{t.rStageMax !== null ? `${fx(t.rStageMax, 2)}: ` : ""}{t.rStageSource}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <PanelNote>
        Common to every type: intercooler pressure drop {fx(ENGINE_COMMON.coolerDropFraction * 100, 0)} % of the absolute pressure at its
        entrance and not less than {fx(ENGINE_COMMON.coolerDropMinPa / 1000, 1)} kPa (2 psi; p.200); driver at {fx(ENGINE_COMMON.driverMargin * 100, 0)} %
        of the staged shaft power (p.307); at most {ENGINE_COMMON.maxStages} sections. Page numbers are those of Brown (2005) as the engine cites them.
      </PanelNote>
    </Box>
  );
  const gridTable = (
    <Box data-cc-card="grid">
      <Group gap={6}>
        <Badge size="sm" variant="light" color="orange" data-cc-authored="">authored, not computed</Badge>
        <Text size="xs" c="dimmed">
          Service characteristics by type. Written for this chapter in its own words, from general practice; no source was read for any
          cell, and a maker&apos;s quotation overrules every one.
        </Text>
      </Group>
      <Stack gap="sm" mt="sm">
        {GRID_QUESTIONS.map((q) => (
          <Box key={q.id} px="sm" py={8} data-cc-grid-row={q.id} style={CARD}>
            <Text size="sm" fw={600}>{q.ask}</Text>
            {GRID_MACHINES.map((m) => {
              const cell = GRID[q.id as GridQuestionId][m];
              return (
                <Group key={m} gap={8} mt={4} wrap="nowrap" align="flex-start">
                  <Badge size="xs" variant="light" color={FAVOUR_COLOR[cell.favour]} w={92} style={{ flexShrink: 0 }}
                    data-cc-cell={`${q.id}:${m}`}>{cell.favour === "favoured" ? "usual choice" : cell.favour === "against" ? "against" : "neutral"}</Badge>
                  <Text size="xs" style={{ minWidth: 0 }}><b>{m}.</b> {cell.why}</Text>
                </Group>
              );
            })}
          </Box>
        ))}
      </Stack>
    </Box>
  );

  // ---- Example 4: impellers per section -----------------------------------------
  const impRows = (label: string, R: RunSheets, s: CompressionSheet | null) => {
    const Hi = sz(R.compressor, "headPerImpeller");
    return { label, machine: R.compressor?.compressor?.machine, MW: s?.MW, Hi, sheet: s,
      elements: s ? s.stages.map((_, i) => sz(R.compressor, `stage${i + 1}_elements`)) : [],
      total: sz(R.compressor, "nElements"), casings: sz(R.compressor, "nCasings") };
  };
  const impA = impRows("air machine", A, sheetA), impP = impRows("make-up compressor", P, sheetP);
  const exampleImpellers = (
    <Example n={4} title="Impellers per section, air and a hydrogen-nitrogen mixture">
      <OriginMark of={["engine", "page"]} run={runBoth}
        arithmetic="z = H / H_i for each section, beside the whole number the engine's sheet prints (rounded up; a fraction under 0.2 dropped)" />
      {pending}
      {[impA, impP].map((r) => r.sheet && (
        <Box key={r.label} data-cc-impellers={r.label}>
          <Text size="sm">
            <b>{r.label}</b> ({r.machine ?? "—"}; molar mass {fx(r.MW, 2)} kg/kmol)
            {r.Hi !== undefined
              ? <>: head per impeller {fx(r.Hi / 1000, 2)} kJ/kg; {fx(r.total, 0)} impellers in {fx(r.casings, 0)} casing(s).</>
              : <>: the sheet prints a head per impeller for the centrifugal type only.</>}
          </Text>
          {r.Hi !== undefined && (
            <Text {...MONO} data-example-arithmetic="">
              {r.sheet.stages.map((s, i) =>
                `section ${i + 1}: H = ${fx(s.head / 1000, 2)} kJ/kg;  H/H_i = ${fx(s.head / r.Hi!, 2)};  engine: ${fx(r.elements[i], 0)} impellers`).join("\n")}
            </Text>
          )}
        </Box>
      ))}
    </Example>
  );

  // ---- Example 5: specific speed at stated speeds --------------------------------
  const HiA = impA.Hi;
  const Q1 = dutyA ? dutyA.m3h / 3600 : null;
  const exampleSpeed = (
    <Example n={5} title="Specific speed of the first impeller of the air machine at stated shaft speeds">
      <OriginMark of={["engine", "page", "assumption"]} run={runAir}
        arithmetic="ω = 2πN/60;  N_s = ω Q^(1/2) / H_i^(3/4), with Q in m³/s and H_i in J/kg"
        assumed="the shaft speeds: a two-pole motor on a 50 Hz supply (60 × 50 = 3000 rev/min) and speed-increasing gears of ratio 2, 4 and 8" />
      {pendingAir}
      {Q1 !== null && HiA !== undefined ? (
        <>
          <Text size="sm">
            From the engine&apos;s sheet: inlet flow Q = {fx(Q1, 3)} m³/s; head per impeller H_i = {fx(HiA, 0)} J/kg.
          </Text>
          <PanTable>
            <Table.Thead><Table.Tr><Table.Th>gear ratio</Table.Th><Table.Th>N [rev/min]</Table.Th><Table.Th>ω [rad/s]</Table.Th><Table.Th>N_s [–]</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              {GEAR_RATIOS.map((g) => {
                const N = MOTOR_SPEED_RPM * g, w = 2 * Math.PI * N / 60;
                return (
                  <Table.Tr key={g} data-cc-ns={g}>
                    <Table.Td>{g}</Table.Td><Table.Td>{fx(N, 0)}</Table.Td><Table.Td>{fx(w, 1)}</Table.Td>
                    <Table.Td>{fx(w * Math.sqrt(Q1) / Math.pow(HiA, 0.75), 3)}</Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </PanTable>
          <Text size="sm">
            N_s is proportional to the speed and to the square root of the volume flow. The later impellers of a section take a smaller
            volume, and so run at a lower specific speed on the same shaft.
          </Text>
        </>
      ) : air.result !== null && (
        <Text size="sm">The sheet of the air machine prints no head per impeller, so no specific speed is computed.</Text>
      )}
    </Example>
  );

  // ---- Example 6: the number of sections -----------------------------------------
  const mA = dutyA ? (dutyA.n - 1) / dutyA.n : null;
  const exampleSections = (
    <Example n={6} title="Sections of the air machine from its discharge-temperature limit">
      <OriginMark of={["engine", "page"]} run={runAir}
        arithmetic="for N = 1 to 4: equal section ratios with the cooler drops, T₂ = T₁ r_i^m at the exponent of the engine's stage 1 for every section; the single-section limit is (T_max/T₁)^(1/m)" />
      {pendingAir}
      {dutyA && sheetA && mA !== null && (
        <>
          <Text size="sm">
            The engine&apos;s sheet: limit {fx(sheetA.TdischargeLimit, 1)} K; {sheetA.nStages} sections at a ratio of {fx(sheetA.rStage, 3)} each;
            hottest discharge {fx(sheetA.TdischargeMax, 1)} K.
            {A.compressor?.compressor?.limiting ? <> Its reason, verbatim: “{A.compressor.compressor.limiting}”.</> : null}
          </Text>
          <Text {...MONO} data-example-arithmetic="">
            m = (n − 1)/n = {fx(mA, 4)} (n = {fx(dutyA.n, 4)});  largest ratio of one section from {fx(dutyA.T1, 2)} K:
            {" "}({fx(sheetA.TdischargeLimit, 1)}/{fx(dutyA.T1, 2)})^(1/m) = {fx(maxStageRatio(dutyA.T1, sheetA.TdischargeLimit, mA), 2)};
            {" "}overall ratio required: {fx(dutyA.ratio, 2)}.
          </Text>
          <PanTable>
            <Table.Thead>
              <Table.Tr><Table.Th>sections N (page)</Table.Th><Table.Th>ratio of each</Table.Th><Table.Th>hottest discharge [K]</Table.Th>
                <Table.Th>within the limit</Table.Th><Table.Th>shaft power [kW]</Table.Th></Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {[1, 2, 3, 4].map((N) => {
                const s = staged({ N, Tcool: dutyA.Tcool, T1: dutyA.T1, P1: dutyA.P1, P2: dutyA.P2, n: dutyA.n, Z: dutyA.Z,
                  MW: dutyA.MW, mdot: dutyA.mdot, etaP: dutyA.etaP, mech: dutyA.mech });
                return (
                  <Table.Tr key={N} data-cc-sections={N}>
                    <Table.Td>{N}{N === sheetA.nStages ? " (the engine's)" : ""}</Table.Td><Table.Td>{fx(s.rStage, 3)}</Table.Td>
                    <Table.Td>{fx(s.Tmax, 1)}</Table.Td><Table.Td>{s.Tmax <= sheetA.TdischargeLimit ? "yes" : "no"}</Table.Td>
                    <Table.Td>{fx(s.Wshaft / 1000, 0)}</Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </PanTable>
          <Text size="sm">
            The engine&apos;s staged shaft power is {fx(sheetA.powerShaft, 0)} kW and the flowsheet unit&apos;s single adiabatic pass
            {" "}{fx(sheetA.singlePassPower, 0)} kW with a discharge at {fx(sheetA.singlePassTout, 1)} K. The page&apos;s rows hold the exponent and the
            compressibility of stage 1 for every section; the engine evaluates each section with the package, so its figures can differ from these.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 7: the highest pressure against a closed outlet -------------------
  const driverKW = A.driverKW;
  const positive = dutyA && driverKW !== null ? driverCeilingRatio(dutyA, driverKW) : null;
  const shut = dutyA ? shutOffRatio(dutyA, shutOff) : null;
  const ceilRatio = ceilingMachine === "positive" ? positive : shut;
  const ceilP = dutyA && ceilRatio !== null ? ceilRatio * dutyA.P1 : null;
  const vesselPa = vesselBar * 1e5;
  const exceeds = ceilP !== null && ceilP > vesselPa;
  const exampleCeiling = (
    <Example n={7} title="Highest discharge pressure of the air machine against a closed outlet" card="ceiling">
      <OriginMark of={["engine", "page", "assumption"]} run={runAir}
        set={["design pressure of the vessel", "shut-off head over design head"]}
        arithmetic="positive displacement: the overall ratio at which the staged shaft power equals the driver rating, by bisection; centrifugal: r_s = r [(1 + k (r₁^m − 1))^(1/m) / r₁]^N"
        assumed="the efficiency stays at its design value; the suction state is unchanged; a shut-off head k times the design head" />
      <SegmentedControl size="xs" fullWidth value={ceilingMachine}
        onChange={(v) => setCeilingMachine(v as "positive" | "centrifugal")} aria-label="type of machine"
        data={[{ value: "positive", label: "positive displacement (driver-limited)" },
               { value: "centrifugal", label: "centrifugal (shut-off head)" }]} />
      <Box style={KNOB_GRID}>
        <KnobSlider knob={{ id: "vessel", label: "design pressure of the vessel after the machine", unit: "bar abs", min: 2, max: 60, step: 0.5 }}
          value={vesselBar} onChange={setVesselBar} />
        {ceilingMachine === "centrifugal" && (
          <KnobSlider knob={{ id: "k", label: "shut-off head over design head", min: 1, max: 1.5, step: 0.01 }}
            value={shutOff} onChange={setShutOff} />
        )}
      </Box>
      {pendingAir}
      {dutyA && ceilRatio !== null && ceilP !== null && (
        <Box data-cc-ceiling="">
          <PanTable>
            <Table.Thead><Table.Tr><Table.Th>air machine</Table.Th><Table.Th>value</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              <Table.Tr><Table.Td>suction [bar abs]</Table.Td><Table.Td>{fx(dutyA.P1 / 1e5, 2)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>design discharge [bar abs]</Table.Td><Table.Td>{fx(dutyA.P2 / 1e5, 2)} (ratio {fx(dutyA.ratio, 2)})</Table.Td></Table.Tr>
              {ceilingMachine === "positive" && (
                <Table.Tr><Table.Td>driver rating, from the sheet [kW]</Table.Td><Table.Td>{fx(driverKW, 0)}</Table.Td></Table.Tr>
              )}
              <Table.Tr><Table.Td>highest overall ratio</Table.Td><Table.Td>{fx(ceilRatio, 2)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>highest discharge pressure [bar abs]</Table.Td><Table.Td>{fx(ceilP / 1e5, 1)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>flow delivered at that pressure [kg/s]</Table.Td><Table.Td>{ceilingMachine === "centrifugal" ? "0 (shut-off)" : fx(dutyA.mdot, 3)}</Table.Td></Table.Tr>
            </Table.Tbody>
          </PanTable>
          <Text size="sm" mt={8} data-cc-verdict={exceeds ? "exceeds" : "within"}>
            {exceeds
              ? <>Against a closed outlet this machine alone takes the vessel to {fx(ceilP / 1e5, 1)} bar, above its design pressure of {fx(vesselBar, 1)} bar.
                {ceilingMachine === "positive"
                  ? <> A relief valve is required, sized for the machine&apos;s whole flow, {fx(dutyA.mdot, 3)} kg/s ({fx(dutyA.mdot * 3600, 0)} kg/h), at its set pressure.</>
                  : <> The delivery falls to zero as the machine nears shut-off, but a vessel designed below the shut-off pressure still needs a relief device; the flow to relieve is treated in the chapter on overpressure.</>}</>
              : <>The highest pressure this machine reaches, {fx(ceilP / 1e5, 1)} bar, is below the vessel&apos;s design pressure of {fx(vesselBar, 1)} bar: on these assumptions the machine alone cannot overpressure it. Other causes of overpressure remain.</>}
          </Text>
          <Text size="xs" mt={6}>
            Relief sizing and the other causes of overpressure:{" "}
            <Anchor component="button" type="button" onClick={() => setActiveMethodTool("overpressure")}>Overpressure</Anchor>.
          </Text>
        </Box>
      )}
      <PanelNote>
        The engine&apos;s own staging ({dutyA?.nStages ?? "—"} sections) at the exponent n = {fx(dutyA?.n, 3)} of its stage 1. The casing and rod-load
        limits of a real machine are left out of the limit.
      </PanelNote>
    </Example>
  );

  // ---- Example 8: the anti-surge recycle -----------------------------------------
  const kp = (r: MethodRunState): { power: number; Tin: number; Tout: number } | null => {
    const k = r.result?.kpis?.[COMPRESSION_UNIT];
    return k && Number.isFinite(k["W_shaft_kW"]) ? { power: k["W_shaft_kW"]!, Tin: k["T_in"]!, Tout: k["T_out"]! } : null;
  };
  const sd = kp(air);
  const rec = antiSurge(demand, surgeFrac, margin);
  const floor = Math.min(1, surgeFrac * (1 + margin));
  const feedOverrides = (f: number, T: number) => ([
    { file: "0/feed", key: "N2", value: AIR_FEED_KMOL_H.N2 * f, unit: "kmol/h" },
    { file: "0/feed", key: "O2", value: AIR_FEED_KMOL_H.O2 * f, unit: "kmol/h" },
    { file: "0/feed", key: "T", value: T, unit: "K" },
  ]);
  const totalKey = rec.total.toFixed(4);
  const runC = useMethodRun(COMPRESSION_WITNESS, feedOverrides(rec.total, AIR_FEED_T), `cool:${totalKey}`, "choupoSolve");
  const cooledOut = kp(runC);
  const Tmix = cooledOut ? suctionMix(rec.share, AIR_FEED_T, cooledOut.Tout) : AIR_FEED_T;
  const hotKey = `hot:${totalKey}:${Tmix.toFixed(2)}`;
  const runH = useMethodRun(COMPRESSION_WITNESS, feedOverrides(rec.total, cooledOut ? Tmix : AIR_FEED_T), hotKey, "choupoSolve");
  const hotOut = kp(runH);
  const chosen = cooled === "cooled" ? cooledOut : hotOut;
  const perKg = (s: { power: number } | null): number | null =>
    s && sd && demand > 0 ? (s.power / sd.power) / demand : null;
  const runRecycle: EngineRun = {
    mode: "live", case: COMPRESSION_WITNESS, busy: runC.busy || runH.busy, runKey: hotKey,
    responds: ["flow the plant takes", "surge flow", "margin above surge"],
  };
  const exampleRecycle = (
    <Example n={8} title="Power and discharge temperature of the air machine on anti-surge recycle" card="recycle">
      <OriginMark of={["engine", "page", "assumption"]} run={runRecycle}
        set={["flow the plant takes", "surge flow", "margin above surge", "cooled or hot recycle"]}
        arithmetic="Q_t = max(Q_d, f_s (1 + μ_s) Q_des);  φ = (Q_t − Q_d)/Q_t;  T_mix = (1 − φ) T_f + φ T_out;  energy per kilogram delivered = (W/W_des)/(Q_d/Q_des)"
        assumed="a surge flow at the set fraction of the design flow (the engine holds no characteristic map); a constant heat capacity in the mixing" />
      <Box style={KNOB_GRID}>
        <KnobSlider knob={{ id: "demand", label: "flow the plant takes, share of design", min: 0.1, max: 1, step: 0.05 }}
          value={demand} onChange={setDemand} />
        <KnobSlider knob={{ id: "surge", label: "surge flow, share of design", min: 0.4, max: 0.9, step: 0.05 }}
          value={surgeFrac} onChange={setSurgeFrac} />
        <KnobSlider knob={{ id: "margin", label: "margin kept above surge", min: 0, max: 0.3, step: 0.05 }}
          value={margin} onChange={setMargin} />
      </Box>
      <SegmentedControl size="xs" fullWidth value={cooled}
        onChange={(v) => setCooled(v as "cooled" | "uncooled")} aria-label="recycle cooling"
        data={[{ value: "cooled", label: "recycle cooled to the fresh gas's temperature" },
               { value: "uncooled", label: "recycle returns hot" }]} />
      <Waiting runs={[air, runC, ...(rec.share > 0 ? [runH] : [])]} what="the engine is compressing the total flow" />
      <Figure caption={<>Flow through the machine as a share of its design flow. The plant takes {fx(demand * 100, 0)} %; the surge floor is
        {" "}{fx(floor * 100, 0)} % ({fx(surgeFrac * 100, 0)} % plus a margin of {fx(margin * 100, 0)} %); the machine passes {fx(rec.total * 100, 0)} %,
        and {fx(rec.recycle * 100, 0)} % of the design flow ({fx(rec.share * 100, 0)} % of what it passes) goes through the recycle valve.</>}>
        <RecycleBar demand={demand} total={rec.total} floor={floor} />
      </Figure>
      {sd && cooledOut && (
        <PanTable>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>from the engine&apos;s single pass</Table.Th><Table.Th>design</Table.Th>
              <Table.Th>this demand, recycle cooled</Table.Th><Table.Th>this demand, recycle hot</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            <Table.Tr><Table.Td>flow through the machine [share of design]</Table.Td><Table.Td>1.00</Table.Td><Table.Td>{fx(rec.total, 2)}</Table.Td><Table.Td>{fx(rec.total, 2)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>suction temperature [K]</Table.Td><Table.Td>{fx(sd.Tin, 1)}</Table.Td><Table.Td>{fx(cooledOut.Tin, 1)}</Table.Td><Table.Td>{fx(hotOut?.Tin, 1)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>shaft power [kW]</Table.Td><Table.Td>{fx(sd.power, 0)}</Table.Td><Table.Td>{fx(cooledOut.power, 0)}</Table.Td><Table.Td>{fx(hotOut?.power, 0)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>power in proportion to the demand [kW]</Table.Td><Table.Td>{fx(sd.power, 0)}</Table.Td><Table.Td>{fx(sd.power * demand, 0)}</Table.Td><Table.Td>{fx(sd.power * demand, 0)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>discharge temperature [K]</Table.Td><Table.Td>{fx(sd.Tout, 1)}</Table.Td><Table.Td>{fx(cooledOut.Tout, 1)}</Table.Td><Table.Td>{fx(hotOut?.Tout, 1)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>energy per kilogram delivered, against design</Table.Td><Table.Td>1.00</Table.Td><Table.Td>{fx(perKg(cooledOut), 2)}</Table.Td><Table.Td>{fx(perKg(hotOut), 2)}</Table.Td></Table.Tr>
          </Table.Tbody>
        </PanTable>
      )}
      {chosen && sd && (
        <Text size="sm" data-cc-recycle-line="">
          With the recycle {cooled === "cooled" ? "cooled to the fresh gas's temperature" : "returning hot"}, the machine draws {fx(chosen.power, 0)} kW
          to deliver {fx(demand * 100, 0)} % of the flow, {fx(chosen.power / (sd.power * demand), 2)} times the power in proportion to the demand,
          and the discharge is at {fx(chosen.Tout, 0)} K against {fx(sd.Tout, 0)} K at the design point.
          {cooled === "uncooled" && hotOut && cooledOut && (
            <> The suction temperature of the hot run ({fx(hotOut.Tin, 1)} K) is computed from the discharge of the cooled run, one step of the iteration;
              the hot run&apos;s own discharge is {fx(hotOut.Tout - cooledOut.Tout, 1)} K above that, so the iteration is not converged and the true discharge is higher still.</>
          )}
        </Text>
      )}
      {rec.share > 0 && runH.result?.log.includes("could not be SIZED") && (
        <Alert color="orange" variant="light" data-cc-hot-failed="">
          With the recycle returning hot, the engine&apos;s staged design of this machine could not keep every discharge within the
          case&apos;s temperature limit, and the engine said so (its message is in the run&apos;s log): the single pass above is still solved,
          but a machine with a hot recycle cannot be designed on the same staging.
        </Alert>
      )}
      <PanelNote>
        Runs {COMPRESSION_WITNESS} with its feed flow scaled to the total the machine passes (nitrogen and oxygen in their declared ratio)
        and, in the hot case, its feed temperature set to the mixed suction temperature. The power is the engine&apos;s single adiabatic pass
        at the isentropic efficiency the case declares; the sizes of the staged design are not read here.
      </PanelNote>
    </Example>
  );

  // ---- Example 9: the datasheet ---------------------------------------------------
  const cA = A.compressor?.compressor ?? null;
  const exampleSheet = (
    <Example n={9} title="Design sheet of the air machine, as the run wrote it">
      <OriginMark of="engine" run={runAir} />
      {pendingAir}
      {sheetA && cA && dutyA && (
        <Box data-cc-datasheet="">
          <PanTable>
            <Table.Thead><Table.Tr><Table.Th>service and machine</Table.Th><Table.Th>value</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              <Table.Tr><Table.Td>molar mass [kg/kmol]; mass flow [kg/s]</Table.Td><Table.Td>{fx(sheetA.MW, 2)}; {fx(sheetA.mdot, 3)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>actual inlet flow [m³/h]</Table.Td><Table.Td>{fx(dutyA.m3h, 0)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>suction: T [K], P [bar abs]</Table.Td><Table.Td>{fx(sheetA.Tin, 2)}, {fx(sheetA.Pin / 1e5, 2)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>discharge pressure [bar abs]; overall ratio</Table.Td><Table.Td>{fx(sheetA.Pout / 1e5, 2)}; {fx(cA.overallRatio, 2)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>type ({cA.machineBy})</Table.Td><Table.Td>{cA.machine}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>sections; intercoolers ({cA.stagesBy})</Table.Td><Table.Td>{cA.stages}; {cA.intercoolers}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>hottest discharge [K]; limit [K]</Table.Td><Table.Td>{fx(sheetA.TdischargeMax, 1)}; {fx(sheetA.TdischargeLimit, 1)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>impellers; casings</Table.Td><Table.Td>{fx(impA.total, 0)}; {fx(impA.casings, 0)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>gas power; shaft power [kW]</Table.Td><Table.Td>{fx(sheetA.powerGas, 1)}; {fx(sheetA.powerShaft, 1)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>duty of the intercoolers [kW]</Table.Td><Table.Td>{fx(sheetA.Qintercoolers, 1)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>driver ({cA.driver}): rating [kW]</Table.Td><Table.Td>{fx(A.driverKW, 1)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>flowsheet unit, single adiabatic pass [kW]</Table.Td><Table.Td>{fx(sheetA.singlePassPower, 1)}</Table.Td></Table.Tr>
            </Table.Tbody>
          </PanTable>
          <PanTable>
            <Table.Thead>
              <Table.Tr><Table.Th>section</Table.Th><Table.Th>ratio</Table.Th><Table.Th>T in [K]</Table.Th><Table.Th>T out [K]</Table.Th><Table.Th>P in [bar]</Table.Th>
                <Table.Th>P out [bar]</Table.Th><Table.Th>Z mean</Table.Th><Table.Th>n</Table.Th><Table.Th>η_p</Table.Th><Table.Th>head [kJ/kg]</Table.Th>
                <Table.Th>shaft power [kW]</Table.Th><Table.Th>impellers</Table.Th></Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {sheetA.stages.map((s, i) => (
                <Table.Tr key={i} data-cc-stage={i + 1}>
                  <Table.Td>{i + 1}</Table.Td><Table.Td>{fx(s.ratio, 3)}</Table.Td><Table.Td>{fx(s.Tin, 1)}</Table.Td><Table.Td>{fx(s.Tout, 1)}</Table.Td>
                  <Table.Td>{fx(s.Pin / 1e5, 3)}</Table.Td><Table.Td>{fx(s.Pout / 1e5, 3)}</Table.Td><Table.Td>{fx(s.Zavg, 4)}</Table.Td>
                  <Table.Td>{fx(s.n, 4)}</Table.Td><Table.Td>{fx(s.etaPoly, 3)}</Table.Td><Table.Td>{fx(s.head / 1000, 2)}</Table.Td>
                  <Table.Td>{fx(s.power, 1)}</Table.Td><Table.Td>{fx(impA.elements[i], 0)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </PanTable>
          <Text size="sm" mt={8}>
            Driver rating over staged shaft power: {fx(A.driverKW !== null ? A.driverKW / sheetA.powerShaft : undefined, 2)}.
            Selection, verbatim: “{cA.selection}”. Sections: “{cA.limiting}”.
          </Text>
          {cA.sources.length > 0 && (
            <>
              <Text size="xs" fw={600} mt={8}>Inputs the case did not declare, with the source the engine gives for each</Text>
              <PanTable>
                <Table.Tbody>
                  {cA.sources.map((s) => (
                    <Table.Tr key={s.key}><Table.Td>{s.key}</Table.Td><Table.Td>{s.source}</Table.Td></Table.Tr>
                  ))}
                </Table.Tbody>
              </PanTable>
            </>
          )}
          {cA.declared.length > 0 && <Text size="xs" mt={6}>Declared by the case: {cA.declared.join(", ")}.</Text>}
        </Box>
      )}
    </Example>
  );
  const related = (
    <Text size="sm">
      Related chapters:{" "}
      <Anchor component="button" type="button" onClick={() => setActiveMethodTool("compression")}>compression of a gas</Anchor>{" "}
      (the work of the stages once the type is chosen),{" "}
      <Anchor component="button" type="button" onClick={() => setActiveMethodTool("overpressure")}>overpressure</Anchor>{" "}
      (the relief a closed outlet requires) and{" "}
      <Anchor component="button" type="button" onClick={() => setActiveMethodTool("pump-system")}>pump and system curve</Anchor>{" "}
      (the corresponding selection for a liquid).
    </Text>
  );

  // ---- the chapter: one section per quantity or method, titled by it ------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: CC_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The chart stands before its own text: its top is on the first screen.
    { id: "chart", title: CC_STEPS[0]!.title,
      pieces: [bench(chartCard), { kind: "step", n: 1 }, bench(exampleDuties), bench(examplePlant)] },
    section("duty", 2, bench(exampleSwap)),
    section("types", 3, bench(typesTable), bench(gridTable)),
    section("impellers", 4, bench(exampleImpellers), bench(exampleSpeed)),
    section("sections", 5, bench(exampleSections)),
    section("operating-limits", 6),
    section("closed-outlet", 7, bench(exampleCeiling)),
    section("anti-surge", 8, bench(exampleRecycle)),
    section("datasheet", 9, bench(exampleSheet), bench(related)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Compressor selection",
    question: CC_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {dutyA
            ? <>The air machine of the engine&apos;s run: {fx(dutyA.cfm, 0)} cfm ({fx(dutyA.m3h, 0)} m³/h) at a pressure ratio of
              {" "}{fx(dutyA.ratio, 2)}{A.compressor?.compressor?.machine ? <>; the engine selected: {A.compressor.compressor.machine}, in {A.compressor.compressor.stages} sections</> : null}.</>
            : <>The duty of the air machine (inlet flow, ratio and the type selected) is read from the engine&apos;s run and appears when it has finished.</>}
        </Text>
        <OriginMark of="engine" run={runAir} />
      </Group>
    ),
    steps: CC_STEPS, quiz: CC_QUIZ, limits: CC_LIMITS,
    blocks,
  };
  return <LessonDocument tool="compressor-choice" doc={doc} />;
}
