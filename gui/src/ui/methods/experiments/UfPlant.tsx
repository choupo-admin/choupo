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
  The plant room of the ultrafiltration chapter (C702 slice S4): the same
  operation at the scale of the industrial problem, 1000 L of polymer and
  salt, concentrated to C* and then washed at constant volume.  Inputs, the
  report's route beside the total-time optimum, four figures of the run, the
  decision (UfDecision.tsx), the cost sheet and problems 5 to 12.

  THE ENGINE'S SIDE is one run of one case (diafilter05, C709): a vessel that
  concentrates and then washes when its recipe turns the water on.  The times,
  volumes, concentrations, fluxes and salt are that run's, live
  (ufPlantLive.ts) or recorded (ufPlantEngine.ts); the page's quadrature of the
  gel law is kept beside them as a HAND CHECK (marked) and answers no input.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { Box, Group, NumberInput, SegmentedControl, SimpleGrid, Stack, Table, Text, Title } from "@mantine/core";

import { OriginMark } from "../origin.js";
import { useUfBenchRun } from "./useUfBenchRun.js";
import { ENGINE_PLANT, engineTimes, type EnginePlantRun, type EnginePoint } from "./ufPlantEngine.js";
import { RECORDED_INPUTS, declaredArea, threeInstants, useUfPlantEngine, type LiveInputs } from "./ufPlantLive.js";
import type { EngineRun } from "../originKinds.js";
import { DecisionSection } from "./UfDecision.js";
import { PALETTE, Plot, CARD, type Problem, type Series } from "./UfBench.js";
import { RUN, cgOverE, declaredCg, declaredK, permeanceThroughOrigin, plateauPoints, totalTimeFactor, type UfRun } from "./ufBenchModel.js";
import {
  BLANK_COST, PROTOCOL, WHAT_IF_RS, chooseCD, costSheet, defaultInputs, meanFluxConcentrationTime, meanSaltRejection,
  carriedOptimum, plantDiavolumes, plantPlan, plantProfile, polymerLoss, saltAfter, sensitivityToRs, timesAtArea, totalTimeAtArea,
  type CdReading, type CostInputs, type CostPart, type PlantInputs,
} from "./ufPlantModel.js";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const g2 = sig(2), g3 = sig(3), g4 = sig(4), g5 = sig(5);
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

const READINGS: { value: CdReading; label: string }[] = [
  { value: "total", label: "C* of the total time" },
  { value: "cgOverE", label: "c_g/e (the report)" },
  { value: "parabola", label: "parabola (protocol)" },
  { value: "typed", label: "typed" },
];

function useNumber(init: number): [number | string, (v: number | string) => void, number] {
  const [v, set] = useState<number | string>(init);
  return [v, set, typeof v === "number" ? v : Number(String(v).replace(",", "."))];
}

// ---- 1. the plant -----------------------------------------------------------------------

/** The reader's controls and the engine run they drive, shared by the plant section and the cost sheet. */
function usePlantState(run: ReturnType<typeof useUfBenchRun>) {
  const [csf, setCsf, sf] = useNumber(PROTOCOL.csf_ppm);
  const [Rs, setRs, rs] = useNumber(RECORDED_INPUTS.Rs);
  const [Sp, setSp, sp] = useNumber(0);
  const [H, setH, h] = useNumber(PROTOCOL.budget_h);
  const [reading, setReading] = useState<CdReading>("cgOverE");
  const [typed, setTyped, typedN] = useNumber(60);
  const cg = declaredCg(run.run);
  const hand: PlantInputs = { ...PROTOCOL, csf_ppm: sf, Rs: rs, budget_h: h, margin: PROTOCOL.margin, extraN: 0 };
  const valid = [sf, rs, sp, h, typedN].every(Number.isFinite) && sf > 0.01 && sf < PROTOCOL.cs0_ppm && rs >= 0 && rs < 0.95 && sp >= 0 && sp < 0.5 && h > 0.1
    && plantDiavolumes(hand) > 1 && (reading !== "typed" || (typedN > PROTOCOL.C0_gL && typedN < cg * 0.97));
  // C_D by the chosen reading and the area by the report's hand design: DECLARED ARITHMETIC (the engine is then run there).
  const CD = valid ? Math.min(chooseCD(reading, hand, typedN, run.run), cg * 0.97) : NaN;
  const [costVals, setCostVals] = useState<Record<string, number | string>>({});
  const li: LiveInputs | null = valid && CD > PROTOCOL.C0_gL
    ? { CD_gL: CD, csf_ppm: sf, Rs: rs, sievePEG: sp, area_m2: declaredArea(CD, sf, h) } : null;
  const eng = useUfPlantEngine(li);
  return { csf, setCsf, sf, Rs, setRs, rs, Sp, setSp, sp, H, setH, h, reading, setReading, typed, setTyped, typedN, cg, hand, valid, CD, li, eng, run, costVals, setCostVals };
}
type PlantState = ReturnType<typeof usePlantState>;

const STATE_WORDS: Record<string, string> = {
  recorded: "recorded run shown; the live run has not answered (yet)",
  running: "the engine is running",
  live: "live run of the engine",
  recordedOnly: "recorded run",
  error: "no run for these inputs",
};

function PlantSection({ st }: { st: PlantState }): JSX.Element {
  const { run, eng, valid, cg } = st;
  // The run on the page and the inputs it was made at: the reader's, except when only the recorded run can be shown.
  const li = eng.inputs;
  const hand: PlantInputs = li ? { ...st.hand, csf_ppm: li.csf_ppm, Rs: li.Rs } : st.hand;
  const k = declaredK(run.run);
  const numIn = (label: string, v: number | string, set: (x: number | string) => void, step: number, min: number, unit: string, max?: number) => (
    <NumberInput label={label} value={v} onChange={set} step={step} min={min} max={max} size="xs" w={150} decimalScale={4}
      rightSection={<Text size="xs">{unit}</Text>} rightSectionWidth={44} />
  );
  const e = eng.run;
  const T = e ? { t_conc_h: e.t_conc_s / 3600, t_DF_h: e.t_DF_s / 3600, t_total_h: (e.t_conc_s + e.t_DF_s) / 3600 } : null;
  const prof = useMemo(() => (e && li ? plantProfile({ ...hand, V0_L: e.points[0]!.V_L, C0_gL: e.points[0]!.C_gL, cs0_ppm: e.points[0]!.cs_ppm }, li.CD_gL, li.area_m2, run.run) : null),
    [e, li, st.hand, run.run]);
  const tEnd = T ? Math.max(T.t_total_h, prof?.[prof.length - 1]?.t_h ?? 0) * 1.02 : 1;
  const Cs = valid ? chooseCD("total", hand, 0, run.run) : NaN;
  return (
    <Stack gap="sm" data-uf-plant="">
      <Group gap={8} wrap="wrap" align="center">
        <Text size="sm">
          {valid ? "The batch is the case's charge: about 1000 L at 5 g/L of polymer and 1000 ppm of salt." : "Check the inputs: N must exceed 1."}{" "}
          One vessel and one run of the engine (diafilter05): it concentrates to C_D, and then its recipe turns the wash water on and holds the level.
          The recipe carries a time, not a concentration, so the page works out beforehand when C_D is reached and shows the C_D the engine reached.  Every
          time, volume, concentration, flux and salt below is from that run.  The film coefficient k = {g4(k)} L/(m² h) and c_g = {g4(cg)} g/L are the case's.  The columns marked "hand check" are the
          page's quadrature of the same gel law, kept to be compared with the engine; it answers no input by itself.
        </Text>
        <OriginMark of={["engine", "page", "assumption"]} run={eng.origin}
          arithmetic="hand check: t_conc = (m/(A k)) ∫ dC/(C² ln(c_g/C)), t_DF = (m/(A k)) N/(C_D ln(c_g/C_D)), N = ln(c_s0/c_sf)/(1-R_s); declared sizing: the area of the report's route (R_s = 0) for the budget at C_D, the time at which the recipe turns the water on and the end time given to the engine"
          note="C_D, the area and the two times are declared arithmetic that decides where the engine is run; nothing shown is read from it except the hand-check columns"
          assumed="the course's industrial problem: 1000 L at 5 g/L, salt from 1000 ppm, 8 h budget, 20 % margin on the area" />
      </Group>
      <Text size="sm" data-plant-status={eng.state}>
        <b>{STATE_WORDS[eng.state]}</b>{eng.err ? `: ${eng.err}` : ""}.{" "}
        {li && e ? `Area ${g4(li.area_m2)} m² (the report's hand design for ${g3(eng.state === "recordedOnly" ? PROTOCOL.budget_h : st.h)} h at C_D = ${g4(li.CD_gL)} g/L).` : ""}
      </Text>
      <Group gap="md" align="flex-end" wrap="wrap">
        {numIn("Salt, target", st.csf, st.setCsf, 5, 0.01, "ppm")}
        {numIn("Salt rejection, R_s", st.Rs, st.setRs, 0.05, 0, "", 0.95)}
        {numIn("Polymer sieving", st.Sp, st.setSp, 0.01, 0, "", 0.5)}
        {numIn("Time budget", st.H, st.setH, 0.5, 0.1, "h")}
      </Group>
      <Group gap="xs" wrap="wrap" align="center">
        <SegmentedControl size="xs" data={READINGS} value={st.reading} onChange={(v) => st.setReading(v as CdReading)} />
        {st.reading === "typed" && numIn("C_D, typed", st.typed, st.setTyped, 5, PROTOCOL.C0_gL, "g/L", cg * 0.97)}
      </Group>
      <Text size="xs" c="dimmed">
        R_s = 0.01 is the case's declared NaCl sieving 0.99 (the engine's observed rejection comes out at {g3(ENGINE_PLANT.R_obs_NaCl)}); a polymer sieving above 0
        is written into the dict and the engine counts the polymer lost.  The "parabola" reading uses the protocol's three plateau points of the bench.
      </Text>
      {e && T && li ? (
        <EngineTable e={e} li={li} hand={hand} T={T} origin={eng.origin} run={run.run} />
      ) : (
        <Text size="sm" c="dimmed" data-plant-waiting="">{eng.state === "error" ? "No engine numbers for these inputs." : "The engine is running; the numbers appear when the run has finished."}</Text>
      )}
      {e && li && <Instants e={e} asked={li.CD_gL} origin={eng.origin} />}
      {e && T && prof && li && (
        <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
          <Plot id="plant-volume" xlabel="time, h" ylabel="retentate volume, L" xr={[0, tEnd]} yr={[0, Math.max(...e.points.map((p) => p.V_L), prof[0]!.V_L) * 1.05]}
            series={[engineSeries(e, "VE", "V(t), engine", PALETTE[0]!, "V_L"), { key: "V", label: "V(t), hand check", color: PALETTE[0]!, line: true, dash: true, pts: prof.map((p) => ({ x: p.t_h, y: p.V_L })) }]}
            vlines={[{ x: T.t_conc_h, label: "water on", color: PALETTE[2]!, dash: true }]} />
          <Plot id="plant-concentration" xlabel="time, h" ylabel="polymer concentration, g/L" xr={[0, tEnd]} yr={[0, Math.max(...e.points.map((p) => p.C_gL)) * 1.1]}
            series={[engineSeries(e, "CE", "C(t), engine", PALETTE[1]!, "C_gL"), { key: "C", label: "C(t), hand check", color: PALETTE[1]!, line: true, dash: true, pts: prof.map((p) => ({ x: p.t_h, y: p.C_gL })) }]}
            vlines={[{ x: T.t_conc_h, label: "water on", color: PALETTE[2]!, dash: true }]} />
          <Plot id="plant-flux" xlabel="time, h" ylabel="flux J_v, L/(m² h)" xr={[0, tEnd]} yr={[0, Math.max(...e.points.map((p) => p.J_LMH)) * 1.1]}
            series={[engineSeries(e, "JE", "J_v(t), engine", PALETTE[3]!, "J_LMH"), { key: "J", label: "J_v(t), hand check", color: PALETTE[3]!, line: true, dash: true, pts: prof.map((p) => ({ x: p.t_h, y: p.J_LMH })) }]}
            vlines={[{ x: T.t_conc_h, label: "water on", color: PALETTE[2]!, dash: true }]} />
          <Plot id="plant-salt" xlabel="diavolumes of washing, n" ylabel="salt in the retentate, ppm" xr={[0, Math.max(e.diavolumes, 1) * 1.2]} yr={[0, e.points[0]!.cs_ppm * 1.05]}
            series={[
              { key: "SE", label: "engine", color: PALETTE[6 % PALETTE.length]!, line: true, pts: e.points.filter((p) => p.stage === "DF").map((p) => ({ x: p.diavolumes, y: p.cs_ppm })) },
              { key: "SH", label: `hand check: exp[-(1-R_s) n], R_s = ${g3(hand.Rs)}`, color: PALETTE[0]!, line: true, dash: true,
                pts: Array.from({ length: 41 }, (_, j) => { const n = (Math.max(e.diavolumes, 1) * 1.2 * j) / 40; return { x: n, y: saltAfter(e.points.find((p) => p.stage === "DF")!.cs_ppm, hand.Rs, n) }; }) },
              { key: "target", label: `target ${g3(hand.csf_ppm)} ppm`, color: "var(--mantine-color-text)", line: true, dash: true, pts: [{ x: 0, y: hand.csf_ppm }, { x: Math.max(e.diavolumes, 1) * 1.2, y: hand.csf_ppm }] },
            ]} vlines={[{ x: e.diavolumes, label: `N = ${g3(e.diavolumes)} (engine)`, color: PALETTE[5]!, dash: true }]} />
        </SimpleGrid>
      )}
      {valid && Number.isFinite(Cs) && (
        <Text size="sm" data-plant-optimum="">
          Hand check of the optimum: C* = c_g exp(-N/(N-1)) = {g4(Cs)} g/L with N = {g4(plantDiavolumes(hand))} (the reading "C* of the total time" sends the engine there);
          c_g/e = {g4(cgOverE(cg))} g/L is its limit for a very large N.
        </Text>
      )}
    </Stack>
  );
}

const engineSeries = (e: EnginePlantRun, key: string, label: string, color: string, col: "V_L" | "C_gL" | "J_LMH"): Series =>
  ({ key, label, color, line: true, pts: e.points.map((p) => ({ x: p.t_h, y: p[col] })) });

/** The vessel at three instants of the one run: the charge, the switch and the end. */
function Instants({ e, asked, origin }: { e: EnginePlantRun; asked: number; origin: EngineRun }): JSX.Element {
  const { start, at, end } = threeInstants(e);
  const row = (label: string, f: (p: EnginePoint) => string): JSX.Element => (
    <Table.Tr key={label}><Table.Td>{label}</Table.Td><Table.Td>{f(start)}</Table.Td><Table.Td>{f(at)}</Table.Td><Table.Td>{f(end)}</Table.Td></Table.Tr>
  );
  return (
    <Stack gap={4} data-plant-instants="">
      <Group gap={8} align="center">
        <Text size="sm" fw={600}>The vessel at the start, at the switch and at the end</Text>
        <OriginMark of={["engine"]} run={origin} note="one run; the state of the switch is the run's own arc1 values, since the trajectory has a row each 60 s and none there" />
      </Group>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs">
          <Table.Thead><Table.Tr><Table.Th>quantity</Table.Th><Table.Th>start</Table.Th><Table.Th>switch: water on</Table.Th><Table.Th>end</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {row("clock, h", (p) => g4(p.t_h))}
            {row("volume in the vessel, L", (p) => g4(p.V_L))}
            {row("polymer, g/L", (p) => g5(p.C_gL))}
            {row("salt, ppm", (p) => g4(p.cs_ppm))}
            {row("flux J_v, L/(m² h)", (p) => g4(p.J_LMH))}
            {row("permeate so far, L", (p) => g4(p.V_perm_L))}
            {row("wash water so far, L", (p) => g4(p.V_perm_L > at.V_perm_L ? p.V_perm_L - at.V_perm_L : 0))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed" data-plant-switch="">
        The switch changes one number, the make-up over the permeate, from 0 to 1.  The vessel holds {g4(at.V_L)} L at {g5(at.C_gL)} g/L of polymer just
        before it and just after it (asked: {g5(asked)} g/L; the recipe turns the water on at a whole second), and from there on the volume and the flux stand
        still while the salt leaves.
      </Text>
    </Stack>
  );
}

/** The engine's run, stage by stage, beside the hand check at the same inputs (the quadrature the engine is compared with). */
function EngineTable({ e, li, hand, T, origin, run }: {
  e: EnginePlantRun; li: LiveInputs; hand: PlantInputs; origin: EngineRun; run: UfRun;
  T: { t_conc_h: number; t_DF_h: number; t_total_h: number };
}): JSX.Element {
  const p0 = e.points[0]!;
  const design: PlantInputs = { ...hand, V0_L: p0.V_L, C0_gL: p0.C_gL, cs0_ppm: p0.cs_ppm, csf_ppm: hand.csf_ppm, Rs: e.R_obs_NaCl, extraN: 0 };
  const h = timesAtArea(design, li.CD_gL, li.area_m2, run);
  const handN = plantDiavolumes(design), m = design.C0_gL * design.V0_L;
  // With the wall at c_g the permeate carries S c_g of polymer: S = 0 leaves m/C_D.
  const out = li.sievePEG * declaredCg(run), handVr = (design.V0_L * (design.C0_gL - out)) / (li.CD_gL - out);
  const handLoss = (out * threeInstants(e).end.V_perm_L) / m;
  const lossEngine = (1 - e.recovery_PEG) * 100;
  const rows3: [string, string, string][] = [
    ["C_D at the switch, g/L (the hand check stands at the one asked)", g5(threeInstants(e).at.C_gL), g5(li.CD_gL)],
    ["t concentration, h", g4(T.t_conc_h), g4(h.t_conc_h)],
    ["t washing, h", g4(T.t_DF_h), g4(h.t_DF_h)],
    ["t total, h (budget " + g3(hand.budget_h) + " h)", g4(T.t_total_h), g4(h.t_conc_h + h.t_DF_h)],
    ["N, diavolumes", g4(e.diavolumes), g4(handN)],
    ["V_r at the switch, L", g4(e.V_r_L), g4(handVr)],
    ["VCF", g4(e.VCF), g4(design.V0_L / handVr)],
    ["wash water, L", g4(e.V_DF_L), g4(handN * handVr)],
    ["permeate of the concentration, L", g4(p0.V_L - e.V_r_L), g4(design.V0_L - handVr)],
    ["salt at the end, ppm", g4(e.points[e.points.length - 1]!.cs_ppm), g4(hand.csf_ppm)],
    ["observed salt rejection R_s (engine) / used by the hand check", g4(e.R_obs_NaCl), g4(design.Rs)],
    ["polymer lost to the permeate, %", g3(lossEngine), out > 0 ? `${g3(handLoss * 100)} (S c_g times the permeate, over m)` : "0"],
    ["salt kept by the wash, actual / ideal", `${g4(e.washoutActual)} / ${g4(e.washoutIdeal)}`, "ideal = exp[-(1-R) N], a hand law"],
  ];
  return (
    <Stack gap={4} data-plant-engine="">
      <Group gap={8} align="center">
        <Text size="sm" fw={600}>The engine's run, area {g4(e.area_m2)} m², TMP {g3(e.TMP_bar)} bar, C_D = {g4(li.CD_gL)} g/L</Text>
        <OriginMark of={["engine"]} run={origin} note="batchDiafilter with the gel law, one run; its recipe changes diafiltrateRatio from 0 to 1" />
      </Group>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs">
          <Table.Thead><Table.Tr><Table.Th>quantity</Table.Th><Table.Th>engine</Table.Th><Table.Th>hand check (quadrature, same inputs)</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{rows3.map(([a, b, c]) => <Table.Tr key={a}><Table.Td>{a}</Table.Td><Table.Td>{b}</Table.Td><Table.Td>{c}</Table.Td></Table.Tr>)}</Table.Tbody>
        </Table>
      </Box>
      {out > 0 && (
        <Text size="xs" c="dimmed" data-plant-sieving="">
          The hand check of the two times keeps all the polymer.  Here the wall stands at c_g and the permeate carries S c_g = {g3(out)} g/L of polymer, so
          the engine's vessel concentrates less mass and its times are shorter.
        </Text>
      )}
    </Stack>
  );
}

// ---- 2. the cost sheet -----------------------------------------------------------------------

type CostKey = keyof CostInputs;
const COST_FIELDS: { part: string; key: CostKey; label: string; unit: string; step: number }[] = [
  { part: "equipment", key: "Cref_EUR", label: "C_ref, equipment of the reference size", unit: "EUR", step: 1000 },
  { part: "equipment", key: "Aref_m2", label: "A_ref, reference area", unit: "m²", step: 1 },
  { part: "equipment", key: "n_exp", label: "n, scale exponent", unit: "", step: 0.05 },
  { part: "equipment", key: "capitalCharge_perYr", label: "yearly charge on the equipment", unit: "1/yr", step: 0.01 },
  { part: "membranes", key: "membrane_EUR_m2", label: "membrane price", unit: "EUR/m²", step: 10 },
  { part: "membranes", key: "membraneLife_yr", label: "membrane life", unit: "yr", step: 0.5 },
  { part: "energy", key: "Pf_bar", label: "feed pressure, P_f", unit: "bar", step: 0.5 },
  { part: "energy", key: "QfOverA_LMH", label: "feed flow per area, Q_f/A", unit: "L/(m² h)", step: 100 },
  { part: "energy", key: "eta", label: "pump efficiency, η", unit: "", step: 0.05 },
  { part: "energy", key: "elec_EUR_kWh", label: "electricity price", unit: "EUR/kWh", step: 0.01 },
  { part: "water", key: "water_EUR_m3", label: "water price", unit: "EUR/m³", step: 0.1 },
  { part: "labour", key: "labour_EUR_h", label: "labor rate", unit: "EUR/h", step: 1 },
  { part: "labour", key: "labour_h_cycle", label: "labor per cycle", unit: "h", step: 1 },
  { part: "labour", key: "cycles_perYr", label: "cycles per year", unit: "", step: 10 },
];

/** What the reader has typed in the sheet; a factor not typed is NaN. */
function costInputsOf(vals: Readonly<Record<string, number | string>>): CostInputs {
  const c: CostInputs = { ...BLANK_COST };
  for (const f of COST_FIELDS) {
    const v = vals[f.key];
    (c as unknown as Record<string, number>)[f.key] = v === undefined || v === "" ? NaN : Number(v);
  }
  return c;
}

function CostSection({ st }: { st: PlantState }): JSX.Element {
  const e = st.eng.run, li = st.eng.inputs;
  const base = li ? plantPlan(st.hand, li.CD_gL, st.run.run) : null;
  // the plan of the page's current run: the area is the declared sizing with its margin; time and diafiltrate are the engine's.
  const plan = {
    ...(base ?? plantPlan(st.hand, st.cg * 0.3, st.run.run)),
    A_m2: li ? li.area_m2 * (1 + PROTOCOL.margin) : NaN,
    t_total_h: e ? (e.t_conc_s + e.t_DF_s) / 3600 : NaN,
    water_L: e ? e.V_DF_L : NaN,
    m_g: e ? e.points[0]!.C_gL * e.points[0]!.V_L : NaN,
  };
  const vals = st.costVals, setVals = st.setCostVals, c = costInputsOf(vals);
  const sheet = costSheet(plan, c);
  const parts: CostPart[] = ["equipment", "membranes", "energy", "water", "labour"];
  return (
    <Stack gap="sm" data-uf-cost="">
      <Group gap={8} wrap="wrap" align="center">
        <Text size="sm">
          Five parts of the cost per kilogram of polymer, on the plant of the run above ({g4(plan.A_m2)} m² built, {g4(plan.t_total_h)} h per cycle and {g4(plan.water_L / 1000)} m³ of diafiltrate per cycle, both from the engine run).  The page offers no value for any factor: each is the student's to enter and to justify, and
          the page only does the arithmetic and says which part dominates and where equipment equals membranes.
        </Text>
        <OriginMark of={["page", "assumption"]}
          arithmetic="equipment = charge C_ref (A/A_ref)^n; membranes = price A/life; energy = (Q_f P_f/(36 η)) t price per cycle; water = N V_r price; labor = rate h per cycle; all per year; cost = sum / (m cycles)"
          assumed="every factor is typed by the reader; none is a default of the page" />
      </Group>
      <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing="xs">
        {COST_FIELDS.map((f) => (
          <NumberInput key={f.key} label={`${f.part}: ${f.label}`} size="xs" value={vals[f.key] ?? ""} step={f.step} min={0} decimalScale={4}
            onChange={(v) => setVals((s) => ({ ...s, [f.key]: v }))} rightSection={<Text size="xs">{f.unit}</Text>} rightSectionWidth={f.unit ? 56 : undefined} />
        ))}
      </SimpleGrid>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-cost-table="">
          <Table.Thead><Table.Tr><Table.Th>part</Table.Th><Table.Th>EUR per year</Table.Th><Table.Th>share</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {parts.map((p) => (
              <Table.Tr key={p}><Table.Td>{p}{sheet.dominant === p ? " (dominant)" : ""}</Table.Td><Table.Td>{g4(sheet.perYear[p])}</Table.Td><Table.Td>{sheet.shares ? `${g3(sheet.shares[p] * 100)} %` : "—"}</Table.Td></Table.Tr>
            ))}
            <Table.Tr><Table.Td>total</Table.Td><Table.Td>{g4(sheet.total_EUR_yr)}</Table.Td><Table.Td>{sheet.perKg !== null ? `${g3(sheet.perKg)} EUR/kg` : "—"}</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" data-cost-crossover="">
        {sheet.crossover_m2 !== null
          ? `Equipment and membranes cost the same per year at A = ${g3(sheet.crossover_m2)} m²; below it the equipment costs more than the membranes, above it the membranes cost more.`
          : "The crossover area needs the four equipment factors and the two membrane factors, with n below 1."}
        {Number.isFinite(sheet.pumpPower_kW) ? `  Pump power ${g3(sheet.pumpPower_kW)} kW, ${g3(sheet.energy_kWh_cycle)} kWh per cycle.` : ""}
        {sheet.perKg !== null ? "  The figure of the section before this one now shows the cost per kilogram against C_D." : ""}
      </Text>
    </Stack>
  );
}

// ---- 3. problems 5 to 12 ----------------------------------------------------------------------

export function ufPlantProblems(run: UfRun = RUN): Problem[] {
  const base = defaultInputs(run), report: PlantInputs = { ...base, Rs: 0 };
  const cg = declaredCg(run), k = declaredK(run);
  const CdE = chooseCD("cgOverE", report, 0, run), CdT = chooseCD("total", report, 0, run);
  const pE = plantPlan(report, CdE, run), pT = plantPlan(report, CdT, run);
  const N0 = plantDiavolumes(report), N2 = plantDiavolumes({ ...report, Rs: 0.2 }), Nm = plantDiavolumes(base);
  const I = totalTimeFactor(cg, 0, report.C0_gL, CdE);
  const shortcut = meanFluxConcentrationTime(report, CdE, pE.A_req_m2, run);
  const sens = sensitivityToRs(report, WHAT_IF_RS, run);
  const carried = sens.filter((r) => r.Rs > 0).map((r) => ({ Rs: r.Rs, A: r.A_total_m2, o: carriedOptimum({ ...report, Rs: r.Rs }, run) }));
  const lossN = polymerLoss(0.99, pE.VCF, N0);
  const tested = plateauPoints(run).map((p) => p.C);
  // half the cross-flow velocity: k goes as v^b, b declared for the two regimes of a channel
  const slow = [{ b: 1 / 3, name: "1/3, laminar flow" }, { b: 0.8, name: "0.8, turbulent flow" }].map((r) => ({ ...r, k: k * 0.5 ** r.b, A: pE.A_req_m2 * 2 ** r.b, h: (PROTOCOL.budget_h * 2 ** r.b) / (1 + PROTOCOL.margin) }));
  const Lp = permeanceThroughOrigin(run).Lp;
  return [
    { n: 5, title: "Diavolumes from 1000 to 20 ppm",
      statement: `The salt of the ${PROTOCOL.V0_L} L batch must fall from ${PROTOCOL.cs0_ppm} to ${PROTOCOL.csf_ppm} ppm by washing at constant volume.  How many diavolumes at the measured rejection, and at R_s = 0.2?  Draw the washout curve.`,
      lines: [
        `N = ln(c_s0/c_sf)/(1 - R_s) = ln(${PROTOCOL.cs0_ppm / PROTOCOL.csf_ppm})/(1 - R_s): ${g3(N0)} at R_s = 0 (the report), ${g3(Nm)} at the engine's mean rejection ${g3(meanSaltRejection(run) * 100)} %, ${g3(N2)} at R_s = 0.2.`,
        `The salt left after n diavolumes is c_s0 exp[-(1 - R_s) n]: ${g3(saltAfter(PROTOCOL.cs0_ppm, 0, N0))} ppm after ${g3(N0)}; with two extra diavolumes as the safety factor of the technical brief, ${g3(saltAfter(PROTOCOL.cs0_ppm, 0, N0 + 2))} ppm.`,
        `The engine's wash of the concentrate (the second stage of the recorded run) reaches ${g4(ENGINE_PLANT.points[ENGINE_PLANT.points.length - 1]!.cs_ppm)} ppm after ${g4(ENGINE_PLANT.diavolumes)} diavolumes at the observed rejection ${g4(ENGINE_PLANT.R_obs_NaCl)}; it keeps ${g4(ENGINE_PLANT.washoutActual)} of the salt it began with, and the ideal law at that rejection gives ${g4(ENGINE_PLANT.washoutIdeal)}: during the wash the flux does not move, so the rejection does not either.`,
      ],
      error: "Counting diavolumes on the starting volume instead of the volume at C_D, or forgetting that a rejection of 0.2 costs a quarter more washing." },
    { n: 6, title: "Membrane area for 8 h, the two stages apart",
      statement: `Find the area that concentrates ${PROTOCOL.V0_L} L from ${PROTOCOL.C0_gL} g/L to C_D and washes it within ${PROTOCOL.budget_h} h, integrating the concentration stage numerically, and compare with the mean-flux shortcut.`,
      lines: [
        `m = C_0 V_0 = ${g4(pE.m_g)} g.  With the report's C_D = c_g/e = ${g4(CdE)} g/L: V_r = m/C_D = ${g4(pE.Vr_L)} L, VCF = ${g4(pE.VCF)}.`,
        `The integral of dC/(C² ln(c_g/C)) from ${PROTOCOL.C0_gL} to C_D is ${g4(I)} L/g (Simpson).  A = (m I + N V_r)/(k t) = (${g4(pE.m_g * I)} + ${g4(N0 * pE.Vr_L)})/(${g4(k)} × ${PROTOCOL.budget_h}) = ${g4(pE.A_req_m2)} m², the report's 5.07 m²; with the margin of ${PROTOCOL.margin * 100} %, ${g4(pE.A_m2)} m².`,
        `At C* = c_g exp(-N/(N-1)) = ${g4(CdT)} g/L the same budget needs ${g4(pT.A_req_m2)} m²: the report's c_g/e is the optimum of the washing alone.`,
        `The mean-flux shortcut (permeate volume over A times the mean of the end fluxes) gives t_conc = ${g4(shortcut)} h against the integral's ${g4(pE.t_conc_h)} h: ${g3(((shortcut - pE.t_conc_h) / pE.t_conc_h) * 100)} %.  The shortcut is the page's reading of the protocol's, stated here so that its error can be seen.`,
      ],
      error: "Using the flux at C_0 for the whole concentration, or the flux at C_D for the whole washing and the concentration alike." },
    { n: 7, title: "Total time",
      statement: "For the area of Problem 6, give the time of each stage and the total, and the total at the area built with the margin.",
      lines: [
        `At the area for the budget: t_conc = ${g4(pE.t_conc_h)} h (${g3((pE.t_conc_h / pE.t_total_h) * 100)} %), t_DF = ${g4(pE.t_DF_h)} h (${g3((pE.t_DF_h / pE.t_total_h) * 100)} %), total ${g4(pE.t_total_h)} h; the report prints 5.1 h, 2.9 h and 8.0 h.`,
        `At the area built (${g4(pE.A_m2)} m²) the same cycle takes ${g4(totalTimeAtArea(report, CdE, pE.A_m2, run))} h: the margin is spare time, or spare capacity if the membrane fouls.`,
        `The engine's recorded run of the design gives t_conc = ${g4(engineTimes().t_conc_h)} h, t_DF = ${g4(engineTimes().t_DF_h)} h, total ${g4(engineTimes().t_total_h)} h at ${g4(ENGINE_PLANT.area_m2)} m²; the page's quadrature above is the hand check.  The concentration is the same to ${g3(Math.abs(engineTimes().t_conc_h / pE.t_conc_h - 1) * 100)} %; the wash is ${g3((engineTimes().t_DF_h / pE.t_DF_h - 1) * 100)} % longer because the run goes on to ${g4(ENGINE_PLANT.points[ENGINE_PLANT.points.length - 1]!.cs_ppm)} ppm, ${g4(ENGINE_PLANT.diavolumes)} diavolumes instead of ${g4(N0)}.`,
      ],
      error: "Adding the stage times at two different areas." },
    { n: 8, title: "Sensitivity of the area to the salt rejection",
      statement: `Repeat Problem 6 for R_s = 0.2, 0.3 and 0.6, with ${PROTOCOL.cs0_ppm} ppm of salt when the washing begins, as the protocol assumes.  Say how much of the change is the washing and how much the optimum moving.  Then drop the assumption: a membrane that holds salt back also concentrates it in the first stage.  What does that do to the area?`,
      lines: [
        ...sens.map((r) => `R_s = ${g3(r.Rs)}: N = ${g3(r.N)}, C* = ${g3(r.Cstar)} g/L, area ${g3(r.A_total_m2)} m² at C*, ${g3(r.A_cgE_m2)} m² at c_g/e.`),
        "The washing term of the area grows with N because each diavolume adds time to the same area (at a fixed C_D it is M N / (C_D J t_b), whatever the duration of the concentration; the washing is the shorter stage in the base case); C* rises with N toward c_g/e, which is the second effect: split the change as [A(N2, C1) - A(N1, C1)] + [A(N2, C2) - A(N2, C1)], the first term at the old transition concentration and the second the effect of re-optimizing (not positive if C1 stays admissible and the optimum is global).  At a high N the two columns converge.  These are hypothetical membranes of the protocol's Fig. 2.",
        "Without the assumption: the salt balance of the first stage is d(c_s V) = (1 - R_s) c_s dV, so the washing begins at c_s0 (C_D/C_0)^R_s and N = [ln(c_s0/c_sf) + R_s ln(C_D/C_0)]/(1 - R_s).  N now grows with C_D, and the optimum moves back to a lower concentration.",
        ...carried.map((r) => `R_s = ${g3(r.Rs)}: the washing begins at ${g3(r.o.cs_ppm)} ppm, N = ${g3(r.o.N)}, C* = ${g3(r.o.CD)} g/L, area ${g3(r.o.A_m2)} m², ${g3((r.o.A_m2 / r.A - 1) * 100)} % more than with the assumption.`),
        `The assumption is good for the membrane of the case, whose rejection is ${g3(meanSaltRejection(run) * 100)} %: there the same correction is ${g3((carriedOptimum(base, run).A_m2 / plantPlan(base, chooseCD("total", base, 0, run), run).A_req_m2 - 1) * 100)} % of the area.  The engine's run makes no such assumption, because it follows the salt through both stages.`,
      ],
      error: "Holding C_D fixed while R_s changes, or counting the washing from the salt of the feed when the membrane has already concentrated it." },
    { n: 9, title: "Polymer lost if its rejection were 0.99",
      statement: "The protocol assumes the polymer is fully retained.  What fraction of it passes to the permeate over the whole operation if R were 0.99?",
      lines: [
        `loss = 1 - exp[(R - 1)(ln VCF + N)] = 1 - exp[-0.01 (${g3(Math.log(pE.VCF))} + ${g3(N0)})] = ${g3(lossN * 100)} %.`,
        `At R = 0.999 it is ${g3(polymerLoss(0.999, pE.VCF, N0) * 100)} %: the loss is nearly linear in 1 - R.`,
        `The engine's recorded run has the polymer fully retained (sieving 0): its recovery is ${g3(ENGINE_PLANT.recovery_PEG * 100)} %, the case of the formula at R = 1.  The formula takes R against the bulk.  A sieving S typed in the plant room is against the wall, where the polymer stands at c_g: the permeate then carries S c_g, at S = 0.01 ${g3(0.01 * cg)} g/L from a charge of ${PROTOCOL.C0_gL} g/L, and the loss is far above this one.`,
      ],
      error: "Applying the rejection to one stage only; the concentration and the washing both lose polymer." },
    { n: 10, title: "Cost per kilogram, the dominant part and the crossover area",
      statement: "Fill the cost sheet with justified factors for the five parts, say which part dominates, and find the area at which equipment costs as much as membranes.",
      lines: [
        "Each part per year: equipment = charge × C_ref (A/A_ref)^n; membranes = price × A/life; energy = Q_f P_f/(36 η) × t × price × cycles; water = N V_r × price × cycles; labor = rate × hours per cycle × cycles.  The cost per kilogram is their sum over m × cycles.",
        "The crossover solves charge C_ref (A/A_ref)^n = price A/life: A = [charge C_ref A_ref^(-n) life/price]^(1/(1-n)), which needs n below 1.  Below it the equipment costs more than the membranes (the exponent n is below 1), above it the membranes cost more.",
        "One defensible set, quoted from the course's report (pp. 2-3), not computed here: 14.9 EUR/kg with labor 80.5 %, equipment 16.1 %, energy 2.1 %, membranes 1.0 %, water 0.2 %, and a crossover near 4900 m².  Its partial results re-add: equipment 30000 × 5.1^0.6 = 79700 EUR, membranes 150 × 5.1/1.5 = 510 EUR per year, water 3.9 × 45 L × 660 cycles = 116 m³ per year.",
        "Labor dominating says the cost is set by the operators' hours per cycle, not by the membrane: at this scale the area is not the lever.",
      ],
      error: "Costing the membrane per cycle instead of per year of life, or pricing the pump energy at the feed flow of the bench instead of that of the plant." },
    { n: 11, title: "Limits of the model at industrial scale",
      statement: "List what the model leaves out when the 0.036 m² of the bench become the area of the plant, and say which omission moves the answer most.",
      lines: [
        `The flux law carries the k = ${g3(k)} L/(m² h) and c_g = ${g3(cg)} g/L fitted at ${g3(run.area_m2 * 1e4)} cm² and a fixed cross-flow; on a plant of many modules in parallel k changes with the velocity along each channel and with the viscosity of the concentrate, while the law holds it fixed.`,
        `The bench tested ${Math.min(...tested)} to ${Math.max(...tested)} g/L.  C* = ${g3(CdT)} g/L lies at the top of that range and c_g/e = ${g3(CdE)} g/L beyond it, where the gel law is extrapolated, and the osmotic pressure of the polymer near 100 g/L is not in the model.`,
        "The polymer is taken as fully retained, the salt rejection as constant, the temperature as constant; fouling, cleaning cycles, pressure drop along the channels and the hold-up of the loop are absent, as is the time to refill and the labor outside the run.",
        "The cost sheet prices a single cycle's factors as constants: no price of scale, no learning, no downtime.",
        `Of these, the fixed k moves the area most: the area of Problem 6 is inversely proportional to k, so a coefficient lower by a fifth asks for ${g3((1 / 0.8 - 1) * 100)} % more area, while moving C_D from ${g3(CdE)} to ${g3(CdT)} g/L changes it only from ${g3(pE.A_req_m2)} to ${g3(pT.A_req_m2)} m².`,
      ],
      error: "Quoting an area to four figures when the film coefficient behind it has the uncertainty of a three-point fit." },
    { n: 12, title: "A last problem, with no formula given",
      statement: `A second plant is to make the same product from the same batch in the same ${PROTOCOL.budget_h} h, with the same membrane.  Its pump is smaller: the liquid runs through the channels at half the velocity.  The proposal on the table is to copy the first plant, ${g3(pE.A_m2)} m² built, stopping at ${g3(CdE)} g/L.  Is it enough?  Say what can be settled now, what has to be assumed, and what must be measured before the order is signed.`,
      lines: [
        `What can be settled now.  The mass balances do not know the velocity: ${g4(pE.m_g / 1000)} kg of polymer, ${g3(pE.Vr_L)} L at ${g3(CdE)} g/L and ${g3(pE.water_L)} L of wash water, with the salt passing freely, stay as they are.  The concentration to stop at also stays, because k cancels out of it.  The area does not: at the plateau the flux is proportional to k, so the area goes as 1/k.`,
        "More pressure is no way out.  The flux is held by the film, and a slower liquid makes a thicker film.  The plateau falls, and it begins at a lower pressure than before.",
        "What has to be assumed.  Nobody has measured k at half the velocity.  Take c_g as unchanged, because it belongs to the polymer, and k as a power of the velocity.  For flow in a channel the exponent lies between 1/3, laminar, and about 0.8, turbulent.",
        ...slow.map((r) => `With the exponent ${r.name}: k falls from ${g3(k)} to ${g3(r.k)} L/(m² h), the area needed rises from ${g3(pE.A_req_m2)} to ${g3(r.A)} m², and the copied plant takes ${g3(r.h)} h instead of ${PROTOCOL.budget_h}.`),
        `So the copy is not enough in either case: the margin of ${PROTOCOL.margin * 100} % does not cover even the mildest case, which asks for ${g2((slow[0]!.A / pE.A_req_m2 - 1) * 100)} % more.  How much larger the plant must be, between ${g3(slow[0]!.A)} and ${g3(slow[1]!.A)} m² before any margin, cannot be said from the data in hand.`,
        `What must be measured.  At the bench, with half the recirculation, the plateau flux at two concentrations or more: the slope against ln C gives k, and the zero says whether c_g has moved.  Any pressure above ${g3((k * Math.log(cg / Math.min(...tested))) / Lp)} bar will do, since the plateau now begins earlier.  The size of the channels and the viscosity of the concentrate are wanted too: they say whether the flow is laminar.`,
      ],
      error: "Taking k as a property of the membrane and the polymer, and copying the area; or answering a loss of k with a higher pressure." },
  ];
}

function PlantProblems({ run }: { run: UfRun }): JSX.Element {
  const ps = ufPlantProblems(run);
  return (
    <Stack gap="sm" data-problems="plant">
      <OriginMark of={["page", "reference"]} note="results quoted from the course's solution report are marked as such in the solution"
        arithmetic="the solutions use the model of the plant room above and the recorded run's k and c_g" />
      {ps.map((p) => (
        <Box key={p.n} p="xs" style={CARD} data-problem={p.n}>
          <Title order={5}>Problem {p.n}. {p.title}</Title>
          <Text size="sm" mt={4} data-problem-statement="">{p.statement}</Text>
          <details data-problem-solution="" style={{ marginTop: 6 }}>
            <summary style={{ cursor: "pointer", fontSize: "var(--mantine-font-size-sm)" }}>Worked solution</summary>
            <Stack gap={2} mt={4}>
              {p.lines.map((l) => <Text key={l} size="sm">{l}</Text>)}
              <Text size="sm" c="dimmed">Where it goes wrong. {p.error}</Text>
            </Stack>
          </details>
        </Box>
      ))}
    </Stack>
  );
}

/** The four parts of the plant room, ready to hand to ufBlocks. */
export function UfPlantParts(): { plant: JSX.Element; decision: JSX.Element; cost: JSX.Element; plantProblems: JSX.Element } {
  const run = useUfBenchRun();
  const st = usePlantState(run);
  return { plant: <PlantSection st={st} />, decision: <DecisionSection hand={st.hand} valid={st.valid} cost={costInputsOf(st.costVals)} run={run.run} />, cost: <CostSection st={st} />, plantProblems: <PlantProblems run={run.run} /> };
}
