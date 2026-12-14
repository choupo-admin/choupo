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
  report's route beside the total-time optimum, five figures, the cost sheet
  and problems 5 to 11.  Every number is read through ufPlantModel.ts, which
  reads k and c_g from the recorded run of the engine case.

  STATE OF THE ENGINE SIDE: the two stages are engine cases (diafilter04 and
  diafilter04b, slice S3).  The times, volumes, concentrations, fluxes and salt
  of the design run are the engine's RECORDED trajectory (ufPlantEngine.ts);
  the page's quadrature of the gel law is kept beside them as a HAND CHECK
  (marked), and it alone answers the inputs the recorded run does not cover.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { Box, Group, NumberInput, SegmentedControl, SimpleGrid, Stack, Table, Text, Title } from "@mantine/core";

import { OriginMark } from "../origin.js";
import { useUfBenchRun } from "./useUfBenchRun.js";
import { ENGINE_PLANT, engineTimes, enginePlantOrigin } from "./ufPlantEngine.js";
import { PALETTE, Plot, CARD, type Problem, type Series } from "./UfBench.js";
import { RUN, cgOverE, declaredCg, declaredK, plateauPoints, totalTimeFactor, type UfRun } from "./ufBenchModel.js";
import {
  BLANK_COST, PROTOCOL, WHAT_IF_RS, chooseCD, costSheet, defaultInputs, meanFluxConcentrationTime, meanSaltRejection,
  plantDiavolumes, plantPlan, plantProfile, polymerLoss, saltAfter, sensitivityToRs, timesAtArea, totalTimeAtArea,
  type CdReading, type CostInputs, type CostPart, type PlantInputs,
} from "./ufPlantModel.js";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const g3 = sig(3), g4 = sig(4);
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

function PlantSection({ run }: { run: ReturnType<typeof useUfBenchRun> }): JSX.Element {
  const base = useMemo(() => defaultInputs(run.run), [run.run]);
  const [V0, setV0, v0] = useNumber(PROTOCOL.V0_L);
  const [C0, setC0, c0] = useNumber(PROTOCOL.C0_gL);
  const [S0, setS0, s0] = useNumber(PROTOCOL.cs0_ppm);
  const [Sf, setSf, sf] = useNumber(PROTOCOL.csf_ppm);
  const [Rs, setRs, rs] = useNumber(Number(base.Rs.toPrecision(3)));
  const [H, setH, h] = useNumber(PROTOCOL.budget_h);
  const [X, setX, x] = useNumber(0);
  const [reading, setReading] = useState<CdReading>("total");
  const [typed, setTyped, typedN] = useNumber(60);

  const cg = declaredCg(run.run), k = declaredK(run.run);
  const inp: PlantInputs = { V0_L: v0, C0_gL: c0, cs0_ppm: s0, csf_ppm: sf, Rs: rs, budget_h: h, margin: PROTOCOL.margin, extraN: x };
  const valid = [v0, c0, s0, sf, rs, h, x].every(Number.isFinite) && c0 > 0 && c0 < cg && s0 > sf && sf > 0 && rs >= 0 && rs < 1 && h > 0 && plantDiavolumes(inp) > 1;
  const model = useMemo(() => {
    if (!valid) return null;
    const CD = Math.min(chooseCD(reading, inp, typedN, run.run), cg * 0.97);
    const mine = plantPlan(inp, CD, run.run);
    const CdE = Math.min(chooseCD("cgOverE", inp, 0, run.run), cg * 0.97);
    const report = plantPlan(inp, CdE, run.run);
    const prof = plantProfile(inp, CD, mine.A_req_m2, run.run);
    const Cs = chooseCD("total", inp, 0, run.run);
    const lo = Math.max(c0 * 1.05, 2), hi = cg * 0.9;
    const curve = Array.from({ length: 70 }, (_, i) => {
      const C = lo + ((hi - lo) * i) / 69;
      return { x: C, y: totalTimeAtArea(inp, C, mine.A_m2, run.run) };
    });
    return { CD, mine, report, prof, Cs, curve };
  }, [valid, reading, v0, c0, s0, sf, rs, h, x, typedN, run.run]);

  const numIn = (label: string, v: number | string, set: (x: number | string) => void, step: number, min: number, unit: string, max?: number) => (
    <NumberInput label={label} value={v} onChange={set} step={step} min={min} max={max} size="xs" w={150} decimalScale={4}
      rightSection={<Text size="xs">{unit}</Text>} rightSectionWidth={44} />
  );
  const col = (p: ReturnType<typeof plantPlan>): (string)[] => [
    g4(p.CD), g4(p.N), g4(p.Vr_L), g3(p.VCF), g3(p.J0_LMH), g3(p.JD_LMH), g4(p.A_req_m2), g4(p.A_m2),
    g4(p.t_conc_h), g4(p.t_DF_h), g4(p.t_total_h), g4(p.water_L / 1000), g4(p.permeate_conc_L),
  ];
  const rows = ["C_D, g/L", "N, diavolumes", "V_r at C_D, L", "VCF = C_D/C_0", "J_v at C_0, L/(m² h)", "J_v at C_D, L/(m² h)",
    "area for the budget, m²", "area built, with the margin, m²", "t concentration, h", "t washing, h", "t total, h",
    "diafiltrate, m³", "permeate of the concentration, L"];

  const sens = valid ? sensitivityToRs(inp, WHAT_IF_RS, run.run) : [];
  const washSeries: Series[] = valid ? [
    ...[...new Set([...WHAT_IF_RS, rs])].sort((a, b) => a - b).map((R, i) => ({
      key: `R${R}`, label: `R_s = ${g3(R)}${R === rs ? " (this plant)" : " (hypothetical)"}`, color: PALETTE[i % PALETTE.length]!, line: true, dash: R !== rs,
      pts: Array.from({ length: 41 }, (_, j) => { const n = (plantDiavolumes({ ...inp, Rs: R, extraN: 0 }) * 1.6 * j) / 40; return { x: n, y: saltAfter(s0, R, n) }; }),
    })),
    { key: "target", label: `target ${g3(sf)} ppm`, color: "var(--mantine-color-text)", line: true, dash: true,
      pts: [{ x: 0, y: sf }, { x: plantDiavolumes({ ...inp, Rs: 0, extraN: 0 }) * 1.6, y: sf }] },
  ] : [];

  return (
    <Stack gap="sm" data-uf-plant="">
      <Group gap={8} wrap="wrap" align="center">
        <Text size="sm">
          {valid ? `The batch of ${g4(v0)} L holds ${g4((v0 * c0) / 1000)} kg of polymer.` : "Check the inputs: N must exceed 1 and C_0 must lie below c_g."}{" "}
          The film coefficient k = {g4(k)} L/(m² h) and the gel concentration c_g = {g4(cg)} g/L are the case's, read from the recorded run.
          The engine ran the two stages of the design (concentration to c_g/e, then washing to 20 ppm, area {g4(ENGINE_PLANT.area_m2)} m²); that recorded
          run is the first table and the solid curves.  The table of the chosen reading and the dashed curves are the page's hand check: a quadrature of
          the same gel law that also answers the inputs the recorded run does not cover.
        </Text>
        <OriginMark of={["engine", "page", "assumption"]} run={enginePlantOrigin()}
          arithmetic="t_conc = (m/(A k)) ∫ dC/(C² ln(c_g/C)), t_DF = (m/(A k)) N/(C_D ln(c_g/C_D)), N = ln(c_s0/c_sf)/(1-R_s); Simpson's rule on the integral"
          note="k and c_g from the recorded run of the case; R_s is the mean of the engine's nine NaCl rejections"
          assumed="the course's industrial problem: 1000 L at 5 g/L, salt from 1000 to 20 ppm, 8 h, 20 % margin on the area; polymer fully retained, salt unchanged during the concentration" />
      </Group>
      <Group gap="md" align="flex-end" wrap="wrap">
        {numIn("Batch volume", V0, setV0, 100, 1, "L")}
        {numIn("Initial polymer, C_0", C0, setC0, 1, 0.1, "g/L", cg * 0.95)}
        {numIn("Salt, start", S0, setS0, 50, 1, "ppm")}
        {numIn("Salt, target", Sf, setSf, 5, 0.01, "ppm")}
        {numIn("Salt rejection, R_s", Rs, setRs, 0.05, 0, "", 0.95)}
        {numIn("Time budget", H, setH, 0.5, 0.1, "h")}
        {numIn("Extra diavolumes", X, setX, 1, 0, "")}
      </Group>
      <Group gap="xs" wrap="wrap" align="center">
        <SegmentedControl size="xs" data={READINGS} value={reading} onChange={(v) => setReading(v as CdReading)} />
        {reading === "typed" && numIn("C_D, typed", typed, setTyped, 5, c0, "g/L", cg * 0.95)}
      </Group>
      <Text size="xs" c="dimmed">
        R_s = {g3(meanSaltRejection(run.run))} is the engine's mean at the bench (the report's route takes 0); 0.2, 0.3 and 0.6 are the hypothetical
        membranes of the protocol's Fig. 2, not the laboratory's.  Extra diavolumes are a safety factor, discussed in the problems and not imposed.
      </Text>
      <EngineTable inp={inp} run={run.run} />
      {model && (
        <Box style={SCROLL}>
          <Table withTableBorder withColumnBorders fz="xs" data-plant-table="">
            <Table.Thead><Table.Tr><Table.Th>quantity</Table.Th><Table.Th>chosen reading</Table.Th><Table.Th>report: c_g/e</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              {rows.map((r, i) => (
                <Table.Tr key={r}><Table.Td>{r}</Table.Td><Table.Td>{col(model.mine)[i]}</Table.Td><Table.Td>{col(model.report)[i]}</Table.Td></Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Box>
      )}
      {model && (
        <Text size="sm" data-plant-optimum="">
          The total-time optimum for these inputs is C* = c_g exp(-N/(N-1)) = {g4(model.Cs)} g/L with N = {g4(model.mine.N)}
          {c0 >= cg * Math.exp(-model.mine.N / (model.mine.N - 1)) ? " (the batch is already above it: no concentration step)" : ""}; c_g/e = {g4(cgOverE(cg))} g/L
          is its limit for a very large N.  The area for the budget at C* is {g4(plantPlan(inp, model.Cs, run.run).A_req_m2)} m², against{" "}
          {g4(model.report.A_req_m2)} m² at c_g/e.
        </Text>
      )}
      {model && (
        <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
          <Plot id="plant-volume" xlabel="time, h" ylabel="retentate volume, L" xr={[0, Math.max(model.mine.t_total_h, engineTimes().t_total_h) * 1.02]} yr={[0, Math.max(v0, ENGINE_PLANT.points[0]!.V_L) * 1.05]}
            series={[{ key: "V", label: "V(t), hand check", color: PALETTE[0]!, line: true, dash: true, pts: model.prof.map((p) => ({ x: p.t_h, y: p.V_L })) }, engineSeries("VE", "V(t), engine", PALETTE[0]!, "V_L")]}
            vlines={[{ x: model.mine.t_conc_h, label: "washing begins", color: PALETTE[2]!, dash: true }]} />
          <Plot id="plant-concentration" xlabel="time, h" ylabel="polymer concentration, g/L" xr={[0, Math.max(model.mine.t_total_h, engineTimes().t_total_h) * 1.02]} yr={[0, Math.max(model.CD, ENGINE_PLANT.points[ENGINE_PLANT.points.length - 1]!.C_gL) * 1.1]}
            series={[{ key: "C", label: "C(t), hand check", color: PALETTE[1]!, line: true, dash: true, pts: model.prof.map((p) => ({ x: p.t_h, y: p.C_gL })) }, engineSeries("CE", "C(t), engine", PALETTE[1]!, "C_gL")]}
            vlines={[{ x: model.mine.t_conc_h, label: "washing begins", color: PALETTE[2]!, dash: true }]} />
          <Plot id="plant-flux" xlabel="time, h" ylabel="flux J_v, L/(m² h)" xr={[0, Math.max(model.mine.t_total_h, engineTimes().t_total_h) * 1.02]} yr={[0, Math.max(model.mine.J0_LMH, ENGINE_PLANT.points[0]!.J_LMH) * 1.1]}
            series={[{ key: "J", label: "J_v(t), hand check", color: PALETTE[3]!, line: true, dash: true, pts: model.prof.map((p) => ({ x: p.t_h, y: p.J_LMH })) }, engineSeries("JE", "J_v(t), engine", PALETTE[3]!, "J_LMH")]}
            vlines={[{ x: model.mine.t_conc_h, label: "washing begins", color: PALETTE[2]!, dash: true }]} />
          <Plot id="plant-salt" xlabel="diavolumes of washing, n" ylabel="salt in the retentate, ppm" xr={[0, plantDiavolumes({ ...inp, Rs: 0, extraN: 0 }) * 1.6]} yr={[0, s0 * 1.05]}
            series={[...washSeries, { key: "SE", label: "engine (recorded run)", color: PALETTE[6 % PALETTE.length]!, line: true, pts: ENGINE_PLANT.points.filter((p) => p.stage === "DF").map((p) => ({ x: p.diavolumes, y: p.cs_ppm })) }]} vlines={[{ x: model.mine.N, label: `N = ${g3(model.mine.N)}`, color: PALETTE[5]!, dash: true }]} />
          <Plot id="plant-total-time" xlabel="C_D, g/L" ylabel="total time at the built area, h" xr={[model.curve[0]!.x, model.curve[69]!.x]}
            yr={[0, Math.min(Math.max(...model.curve.map((p) => p.y)), 3 * Math.min(...model.curve.map((p) => p.y)))]}
            series={[{ key: "T", label: "t total at the area built", color: PALETTE[0]!, line: true, pts: model.curve }]}
            vlines={[{ x: model.Cs, label: `C* = ${g3(model.Cs)}`, color: PALETTE[1]!, dash: true }, { x: cgOverE(cg), label: `c_g/e = ${g3(cgOverE(cg))}`, color: PALETTE[4]!, dash: true }]} />
        </SimpleGrid>
      )}
      {sens.length > 0 && (
        <Box style={SCROLL}>
          <Table withTableBorder withColumnBorders fz="xs" data-plant-sensitivity="">
            <Table.Thead><Table.Tr><Table.Th>R_s</Table.Th><Table.Th>N</Table.Th><Table.Th>C*, g/L</Table.Th><Table.Th>area at C*, m²</Table.Th><Table.Th>area at c_g/e, m²</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              {sens.map((r) => (
                <Table.Tr key={r.Rs}><Table.Td>{g3(r.Rs)}</Table.Td><Table.Td>{g4(r.N)}</Table.Td><Table.Td>{g4(r.Cstar)}</Table.Td><Table.Td>{g4(r.A_total_m2)}</Table.Td><Table.Td>{g4(r.A_cgE_m2)}</Table.Td></Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Box>
      )}
    </Stack>
  );
}

const engineSeries = (key: string, label: string, color: string, col: "V_L" | "C_gL" | "J_LMH"): Series =>
  ({ key, label, color, line: true, pts: ENGINE_PLANT.points.map((p) => ({ x: p.t_h, y: p[col] })) });

/** The engine's recorded design run, row by row, beside the page's hand check at the same inputs. */
function EngineTable({ inp, run }: { inp: PlantInputs; run: UfRun }): JSX.Element {
  const e = ENGINE_PLANT, T = engineTimes(e);
  const design: PlantInputs = { ...inp, V0_L: e.points[0]!.V_L, C0_gL: e.points[0]!.C_gL, cs0_ppm: e.points[0]!.cs_ppm, csf_ppm: e.points[e.points.length - 1]!.cs_ppm, Rs: e.R_obs_NaCl, extraN: 0 };
  const CdE = e.points.find((p) => p.stage === "DF")!.C_gL;
  const hand = timesAtArea(design, cgOverE(declaredCg(run)), e.area_m2, run);
  const handN = plantDiavolumes(design);
  const rows3: [string, string, string][] = [
    ["t concentration, h", g4(T.t_conc_h), g4(hand.t_conc_h)],
    ["t washing, h", g4(T.t_DF_h), g4(hand.t_DF_h)],
    ["t total, h", g4(T.t_total_h), g4(hand.t_conc_h + hand.t_DF_h)],
    ["N, diavolumes", g4(e.diavolumes), g4(handN)],
    ["V_r at the end of the concentration, L", g4(e.V_r_L), g4((design.C0_gL * design.V0_L) / cgOverE(declaredCg(run)))],
    ["VCF", g4(e.VCF), g4(cgOverE(declaredCg(run)) / design.C0_gL)],
    ["diafiltrate, L", g4(e.V_DF_L), g4(handN * (design.C0_gL * design.V0_L) / cgOverE(declaredCg(run)))],
    ["observed salt rejection R_s (engine) / used by the hand check", g4(e.R_obs_NaCl), g4(design.Rs)],
  ];
  return (
    <Stack gap={4} data-plant-engine="">
      <Group gap={8} align="center">
        <Text size="sm" fw={600}>The engine's run of the design, area {g4(e.area_m2)} m², TMP {g3(e.TMP_bar)} bar, C* = c_g/e = {g4(cgOverE(declaredCg(run)))} g/L</Text>
        <OriginMark of={["engine"]} run={enginePlantOrigin()} note="batchDiafilter with the gel law, two chained cases; recorded, not live" />
      </Group>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs">
          <Table.Thead><Table.Tr><Table.Th>quantity</Table.Th><Table.Th>engine</Table.Th><Table.Th>hand check (quadrature, same inputs)</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{rows3.map(([a, b, c]) => <Table.Tr key={a}><Table.Td>{a}</Table.Td><Table.Td>{b}</Table.Td><Table.Td>{c}</Table.Td></Table.Tr>)}</Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed">
        The engine's washing starts at {g4(CdE)} g/L, not {g4(cgOverE(declaredCg(run)))} g/L: the unit closes the volume of the concentration on the density of the
        initial charge and the wash prices the density of the concentrate (a 1.8 % step in volume, named in the README of the two cases).  The washed salt reaches{" "}
        {g4(e.points[e.points.length - 1]!.cs_ppm)} ppm; actual and ideal washout are {g4(e.washoutActual)} and {g4(e.washoutIdeal)}.
      </Text>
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
  { part: "labour", key: "labour_EUR_h", label: "labour rate", unit: "EUR/h", step: 1 },
  { part: "labour", key: "labour_h_cycle", label: "labour per cycle", unit: "h", step: 1 },
  { part: "labour", key: "cycles_perYr", label: "cycles per year", unit: "", step: 10 },
];

function CostSection({ run }: { run: ReturnType<typeof useUfBenchRun> }): JSX.Element {
  const inp = useMemo(() => defaultInputs(run.run), [run.run]);
  const plan = useMemo(() => plantPlan(inp, chooseCD("total", inp, 0, run.run), run.run), [inp, run.run]);
  const [vals, setVals] = useState<Record<string, number | string>>({});
  const c: CostInputs = { ...BLANK_COST };
  for (const f of COST_FIELDS) {
    const v = vals[f.key];
    (c as unknown as Record<string, number>)[f.key] = v === undefined || v === "" ? NaN : Number(v);
  }
  const sheet = costSheet(plan, c);
  const parts: CostPart[] = ["equipment", "membranes", "energy", "water", "labour"];
  return (
    <Stack gap="sm" data-uf-cost="">
      <Group gap={8} wrap="wrap" align="center">
        <Text size="sm">
          Five parts of the cost per kilogram of polymer, on the plant of the total-time optimum ({g4(plan.A_m2)} m² built, {g4(plan.t_total_h)} h per cycle at the
          budget, {g4(plan.water_L / 1000)} m³ of diafiltrate per cycle).  The page offers no value for any factor: each is the student's to enter and to justify, and
          the page only does the arithmetic and says which part dominates and where equipment equals membranes.
        </Text>
        <OriginMark of={["page", "assumption"]}
          arithmetic="equipment = charge C_ref (A/A_ref)^n; membranes = price A/life; energy = (Q_f P_f/(36 η)) t price per cycle; water = N V_r price; labour = rate h per cycle; all per year; cost = sum / (m cycles)"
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
      </Text>
    </Stack>
  );
}

// ---- 3. problems 5 to 11 ----------------------------------------------------------------------

export function ufPlantProblems(run: UfRun = RUN): Problem[] {
  const base = defaultInputs(run), report: PlantInputs = { ...base, Rs: 0 };
  const cg = declaredCg(run), k = declaredK(run);
  const CdE = chooseCD("cgOverE", report, 0, run), CdT = chooseCD("total", report, 0, run);
  const pE = plantPlan(report, CdE, run), pT = plantPlan(report, CdT, run);
  const N0 = plantDiavolumes(report), N2 = plantDiavolumes({ ...report, Rs: 0.2 }), Nm = plantDiavolumes(base);
  const I = totalTimeFactor(cg, 0, report.C0_gL, CdE);
  const shortcut = meanFluxConcentrationTime(report, CdE, pE.A_req_m2, run);
  const sens = sensitivityToRs(report, WHAT_IF_RS, run);
  const lossN = polymerLoss(0.99, pE.VCF, N0);
  const tested = plateauPoints(run).map((p) => p.C);
  return [
    { n: 5, title: "Diavolumes from 1000 to 20 ppm",
      statement: `The salt of the ${PROTOCOL.V0_L} L batch must fall from ${PROTOCOL.cs0_ppm} to ${PROTOCOL.csf_ppm} ppm by washing at constant volume.  How many diavolumes at the measured rejection, and at R_s = 0.2?  Draw the washout curve.`,
      lines: [
        `N = ln(c_s0/c_sf)/(1 - R_s) = ln(${PROTOCOL.cs0_ppm / PROTOCOL.csf_ppm})/(1 - R_s): ${g3(N0)} at R_s = 0 (the report), ${g3(Nm)} at the engine's mean rejection ${g3(meanSaltRejection(run) * 100)} %, ${g3(N2)} at R_s = 0.2.`,
        `The salt left after n diavolumes is c_s0 exp[-(1 - R_s) n]: ${g3(saltAfter(PROTOCOL.cs0_ppm, 0, N0))} ppm after ${g3(N0)}; with two extra diavolumes as the safety factor of the technical brief, ${g3(saltAfter(PROTOCOL.cs0_ppm, 0, N0 + 2))} ppm.`,
        `The engine's wash of the concentrate (diafilter04b, recorded) reaches ${g4(ENGINE_PLANT.points[ENGINE_PLANT.points.length - 1]!.cs_ppm)} ppm after ${g4(ENGINE_PLANT.diavolumes)} diavolumes at the observed rejection ${g4(ENGINE_PLANT.R_obs_NaCl)}; its actual washout ${g4(ENGINE_PLANT.washoutActual)} against the ideal ${g4(ENGINE_PLANT.washoutIdeal)}: the ideal law holds to ${g3((Math.abs(ENGINE_PLANT.washoutActual - ENGINE_PLANT.washoutIdeal) / ENGINE_PLANT.washoutIdeal) * 100)} % here.`,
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
        `The engine's recorded run of the design gives t_conc = ${g4(engineTimes().t_conc_h)} h, t_DF = ${g4(engineTimes().t_DF_h)} h, total ${g4(engineTimes().t_total_h)} h at ${g4(ENGINE_PLANT.area_m2)} m²; the page's quadrature above is the hand check, and the two differ by the density step and the observed rejection named under the engine table.`,
      ],
      error: "Adding the stage times at two different areas." },
    { n: 8, title: "Sensitivity of the area to the salt rejection",
      statement: "Repeat Problem 6 for R_s = 0.2, 0.3 and 0.6 and say how much of the change is the washing and how much the optimum moving.",
      lines: [
        ...sens.map((r) => `R_s = ${g3(r.Rs)}: N = ${g3(r.N)}, C* = ${g3(r.Cstar)} g/L, area ${g3(r.A_total_m2)} m² at C*, ${g3(r.A_cgE_m2)} m² at c_g/e.`),
        "The area grows with N because the washing is the longer stage, and C* rises with N toward c_g/e; at a high N the two columns converge.  These are hypothetical membranes of the protocol's Fig. 2.",
      ],
      error: "Holding C_D fixed while R_s changes: the optimum is a function of N." },
    { n: 9, title: "Polymer lost if its rejection were 0.99",
      statement: "The protocol assumes the polymer is fully retained.  What fraction of it passes to the permeate over the whole operation if R were 0.99?",
      lines: [
        `loss = 1 - exp[(R - 1)(ln VCF + N)] = 1 - exp[-0.01 (${g3(Math.log(pE.VCF))} + ${g3(N0)})] = ${g3(lossN * 100)} %.`,
        `At R = 0.999 it is ${g3(polymerLoss(0.999, pE.VCF, N0) * 100)} %: the loss is nearly linear in 1 - R.`,
        `The engine's recorded run has the polymer fully retained (sieving 0): its recovery is ${g3(ENGINE_PLANT.recovery_PEG * 100)} %, the case of the formula at R = 1.  A polymer sieving above zero is a dictionary override of the case (a live run, not recorded here), and the formula above is the page's hand check until it is run.`,
      ],
      error: "Applying the rejection to one stage only; the concentration and the washing both lose polymer." },
    { n: 10, title: "Cost per kilogram, the dominant part and the crossover area",
      statement: "Fill the cost sheet with justified factors for the five parts, say which part dominates, and find the area at which equipment costs as much as membranes.",
      lines: [
        "Each part per year: equipment = charge × C_ref (A/A_ref)^n; membranes = price × A/life; energy = Q_f P_f/(36 η) × t × price × cycles; water = N V_r × price × cycles; labour = rate × hours per cycle × cycles.  The cost per kilogram is their sum over m × cycles.",
        "The crossover solves charge C_ref (A/A_ref)^n = price A/life: A = [charge C_ref A_ref^(-n) life/price]^(1/(1-n)), which needs n below 1.  Below it the equipment costs more than the membranes (the exponent n is below 1), above it the membranes cost more.",
        "One defensible set, quoted from the course's report (pp. 2-3), not computed here: 14.9 EUR/kg with labour 80.5 %, equipment 16.1 %, energy 2.1 %, membranes 1.0 %, water 0.2 %, and a crossover near 4900 m².  Its partial results re-add: equipment 30000 × 5.1^0.6 = 79700 EUR, membranes 150 × 5.1/1.5 = 510 EUR per year, water 3.9 × 45 L × 660 cycles = 116 m³ per year.",
        "Labour dominating says the cost is set by the operators' hours per cycle, not by the membrane: at this scale the area is not the lever.",
      ],
      error: "Costing the membrane per cycle instead of per year of life, or pricing the pump energy at the feed flow of the bench instead of that of the plant." },
    { n: 11, title: "Limits of the model at industrial scale",
      statement: "List what the model leaves out when the 0.036 m² of the bench become the area of the plant, and say which omission moves the answer most.",
      lines: [
        `The flux law carries the k = ${g3(k)} L/(m² h) and c_g = ${g3(cg)} g/L fitted at ${g3(run.area_m2 * 1e4)} cm² and a fixed cross-flow; on a plant of many modules in parallel k changes with the velocity along each channel and with the viscosity of the concentrate, while the law holds it fixed.`,
        `C* = ${g3(CdT)} g/L and c_g/e = ${g3(CdE)} g/L lie above the concentrations tested at the bench (${Math.min(...tested)}-${Math.max(...tested)} g/L): they are extrapolations of the gel law, and the osmotic pressure of the polymer near 100 g/L is not in the model.`,
        "The polymer is taken as fully retained, the salt rejection as constant, the temperature as constant; fouling, cleaning cycles, pressure drop along the channels and the hold-up of the loop are absent, as is the time to refill and the labour outside the run.",
        "The cost sheet prices a single cycle's factors as constants: no price of scale, no learning, no downtime.",
      ],
      error: "Quoting an area to four figures when the film coefficient behind it has the uncertainty of a three-point fit." },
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

/** The three parts of the plant room, ready to hand to ufBlocks. */
export function UfPlantParts(): { plant: JSX.Element; cost: JSX.Element; plantProblems: JSX.Element } {
  const run = useUfBenchRun();
  return { plant: <PlantSection run={run} />, cost: <CostSection run={run} />, plantProblems: <PlantProblems run={run.run} /> };
}
