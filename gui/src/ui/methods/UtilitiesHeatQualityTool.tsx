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
  HEATING AND COOLING UTILITIES -- a handbook chapter (C535,
  docs/design/c535-handbook-chapter.md) on the ONE lesson skeleton
  (lessonDocument.tsx, `form: "handbook"`).

  WHAT THE READER DOES: an engineering student opens the chapter to learn the
  utility levels or to look one up, finds the catalogue's levels on a
  temperature axis with a duty and the level the engine's rule assigns to it,
  and reads the section titled by the medium or the quantity wanted.

  EVERY NUMBER is (1) the page's closed-form arithmetic (utilitiesHeatMath.ts),
  (2) a saturation temperature of water read from the engine's recorded
  saturation line (gui/src/case/waterSaturation.ts), or (3) a value transcribed from
  a tracked record that the cell names (data/standards/utilities/,
  data/standards/components/).  The page reads recorded engine rows; its choice of a
  level restates UtilityCatalogue::canServe and ::pickForDuty and says so.
  No price: worth is work per unit of heat or of cold.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Alert, Box, NumberInput, SegmentedControl, Slider, Stack, Table, Text, Title } from "@mantine/core";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  UTILITIES_LIMITS, UTILITIES_OPENING, UTILITIES_QUIZ, UTILITIES_STEPS,
} from "./utilitiesHeatLesson.js";
import { OriginMark } from "./origin.js";
import { PointChart } from "./recordedCharts.js";
import {
  APPROACH_OPS, NEUTRAL_PH, STEAM_LEVELS, STEAM_WITNESS, SUBCRITICAL_OPS, SUPERCRITICAL_OPS, WATER_WITNESS,
  FURNACE_LEVEL, HEAT_LEVEL_WITNESS, OIL_LEVEL, entropyLost, meanHeatTemperature,
  RATING_ROWS, RATING_WITNESS, dTminFallsWithArea, dutyRisesWithArea, lastGainShare,
  latentHeat, relGap, steamRow, tsatAtRecordPressure,
} from "./utilitiesHeatFacts.js";
import table from "./utilitiesHeatTable.json";
import { SATURATION_RANGE, SATURATION_WITNESS } from "../../case/waterSaturation.js";
import {
  ENGINE_DTMIN_DEFAULT, KELVIN, REFRIGERANTS, UTILITY_LEVELS, WATER_CRITICAL, canCondenseAt, canServe,
  carnotFactor, coldPrice, coldestEvaporator, heatPumpPrice, levelMargin, pickForDuty, tsatWater,
  type UtilityLevel,
} from "./utilitiesHeatMath.js";

const g3 = (v: number): string => (Number.isFinite(v) ? String(Number(v.toPrecision(3))) : "—");
const g4 = (v: number): string => (Number.isFinite(v) ? String(Number(v.toPrecision(4))) : "—");
const degC = (kelvin: number): string => (Number.isFinite(kelvin) ? String(Number((kelvin - KELVIN).toFixed(1))) : "—");
const BOX = {
  border: "1px solid var(--mantine-color-default-border)", borderRadius: 4,
} as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

/** The three temperatures Example 2 evaluates; the page's own examples. */
export const CARNOT_EXAMPLES_C: readonly number[] = [500, 150, 50];
/** The opening number: heat at this temperature against this ambient, degrees C. */
export const OPENING_HEAT_C = 150;
export const OPENING_AMBIENT_C = 25;
/** Example 1: the cooling duty the ammonia record was written for, K. */
export const EXAMPLE_COLD_DUTY_K = 250;

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="sm" data-example={n} style={BOX}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

function Num(
  { label, value, onChange, min, max, step, id }:
  { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step: number; id: string },
): JSX.Element {
  return (
    <NumberInput size="xs" label={label} value={value} min={min} max={max} step={step}
      data-knob={id} w={170}
      onChange={(v) => { if (typeof v === "number" && Number.isFinite(v)) onChange(v); }} />
  );
}

// ---- the figure: the catalogue's levels and the choice for one duty ----------

const FIG = { w: 720, left: 132, right: 16, top: 10, row: 20, tMinC: -60, tMaxC: 520 } as const;
const HOT = "var(--mantine-color-red-7)";
const COLD = "var(--mantine-color-blue-7)";
const INK = "var(--mantine-color-text)";
const DIM = "var(--mantine-color-dimmed)";

function LevelsFigure(
  { heating, dutyK, dTmin, chosen }: { heating: boolean; dutyK: number; dTmin: number; chosen: UtilityLevel | null },
): JSX.Element {
  const h = FIG.top + FIG.row * UTILITY_LEVELS.length + 24;
  const x = (kelvin: number): number => {
    const c = Math.min(FIG.tMaxC, Math.max(FIG.tMinC, kelvin - KELVIN));
    return FIG.left + ((c - FIG.tMinC) / (FIG.tMaxC - FIG.tMinC)) * (FIG.w - FIG.left - FIG.right);
  };
  const yAxis = FIG.top + FIG.row * UTILITY_LEVELS.length + 4;
  const ticks = [-50, 0, 50, 100, 150, 200, 250, 300, 350, 400, 450, 500];
  const limitK = heating ? dutyK + dTmin : dutyK - dTmin;
  return (
    <svg viewBox={`0 0 ${FIG.w} ${h}`} width="100%" role="img" data-figure="utility-levels"
      aria-label="The nine heating and cooling levels of the utility catalogue on a temperature axis in degrees Celsius, with the duty and the level chosen for it"
      style={{ maxWidth: FIG.w, display: "block" }}>
      {/* the duty and the limit the supply temperature must reach */}
      <line x1={x(dutyK)} x2={x(dutyK)} y1={FIG.top - 6} y2={yAxis} stroke={INK} strokeWidth={1.5} />
      <line x1={x(limitK)} x2={x(limitK)} y1={FIG.top - 6} y2={yAxis} stroke={INK} strokeWidth={1} strokeDasharray="4 3" />
      {UTILITY_LEVELS.map((u, i) => {
        const y = FIG.top + FIG.row * i + FIG.row / 2;
        const colour = u.tier === "heating" ? HOT : COLD;
        const isChosen = chosen?.name === u.name;
        const serves = canServe(u, heating, dutyK, dTmin);
        return (
          <g key={u.name} opacity={serves || isChosen ? 1 : 0.45}>
            <text x={FIG.left - 8} y={y + 4} fontSize={11} textAnchor="end" fill={INK}
              fontWeight={isChosen ? 700 : 400}>{u.name}{isChosen ? " ◀" : ""}</text>
            <line x1={FIG.left} x2={FIG.w - FIG.right} y1={y} y2={y} stroke={DIM} strokeWidth={0.3} />
            <line x1={x(u.tIn)} x2={x(u.tOut)} y1={y} y2={y} stroke={colour} strokeWidth={isChosen ? 6 : 3} />
            <circle cx={x(u.tIn)} cy={y} r={isChosen ? 5 : 3.5} fill={colour} />
          </g>
        );
      })}
      <line x1={FIG.left} x2={FIG.w - FIG.right} y1={yAxis} y2={yAxis} stroke={INK} strokeWidth={1} />
      {ticks.map((c) => (
        <g key={c}>
          <line x1={x(c + KELVIN)} x2={x(c + KELVIN)} y1={yAxis} y2={yAxis + 4} stroke={INK} strokeWidth={1} />
          <text x={x(c + KELVIN)} y={yAxis + 15} fontSize={10} textAnchor="middle" fill={INK}>{c}</text>
        </g>
      ))}
      <text x={FIG.left - 8} y={yAxis + 15} fontSize={10} textAnchor="end" fill={DIM}>T, °C</text>
    </svg>
  );
}

function LevelsBench(): JSX.Element {
  const [kind, setKind] = useState<"heating" | "cooling">("heating");
  const [dutyC, setDutyC] = useState(160);
  const [dTmin, setDTmin] = useState<number>(ENGINE_DTMIN_DEFAULT);
  const heating = kind === "heating";
  const dutyK = dutyC + KELVIN;
  const chosen = pickForDuty(heating, dutyK, dTmin);
  return (
    <Box p="sm" style={BOX} data-card="utility-levels">
      <OriginMark of={["page", "assumption"]}
        arithmetic="a heating level passes when T_in ≥ T + ΔT_min, a cooling level when T_in ≤ T − ΔT_min; of those that pass, the one with the smallest |T_in − T|"
        set={["the kind of duty", "its temperature", "ΔT_min"]}
        note="the levels are the T_in and T_out lines of the nine records of data/standards/utilities/ named in the table; the two tests restate UtilityCatalogue::canServe and ::pickForDuty of the engine and are evaluated by the page, not by a run" />
      <Box mt={6}><LevelsFigure heating={heating} dutyK={dutyK} dTmin={dTmin} chosen={chosen} /></Box>
      <Text size="xs" c="dimmed">
        Each record from its supply temperature (the dot) to its return temperature, in °C; a dot alone is
        condensation or evaporation at one temperature.  Red: heating; blue: cooling.  Solid vertical line: the duty;
        dashed line: the duty {heating ? "plus" : "minus"} ΔT_min, which the supply must reach.  Records that fail
        are faint.
      </Text>
      <Box mt={8} style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "flex-end" }}>
        <SegmentedControl size="xs" value={kind} data-knob="duty-kind"
          onChange={(v) => setKind(v === "cooling" ? "cooling" : "heating")}
          data={[{ value: "heating", label: "heating duty" }, { value: "cooling", label: "cooling duty" }]} />
        <Num id="duty-T" label="process temperature of the duty, °C" value={dutyC} min={-60} max={520} step={5} onChange={setDutyC} />
        <Num id="duty-dTmin" label="ΔT_min, K (engine default 10)" value={dTmin} min={1} max={50} step={1} onChange={setDTmin} />
      </Box>
      <Text size="sm" mt={8} data-chosen-level={chosen?.name ?? "none"}>
        {chosen
          ? <>A {kind} duty at {g4(dutyC)} °C with ΔT_min = {g3(dTmin)} K is assigned <b>{chosen.name}</b>: supply
            at {degC(chosen.tIn)} °C, a margin of {g4(levelMargin(chosen, heating, dutyK))} K, the smallest among the
            levels that pass.</>
          : <>No level of the catalogue passes for a {kind} duty at {g4(dutyC)} °C with ΔT_min = {g3(dTmin)} K
            ({heating
              ? "a duty above the molten salt is heated in a fired heater"
              : "a duty below evaporating ammonia needs a colder refrigerant; see Refrigerants and their temperature ranges"}).
            The engine reports such a duty as having no adequate utility.</>}
      </Text>
      <Box mt={8} style={SCROLL}>
        <Table withTableBorder fz="xs" w="auto" data-table="utility-levels">
          <Table.Thead><Table.Tr>
            <Table.Th>record</Table.Th><Table.Th>tier, mechanism</Table.Th><Table.Th>P, bar</Table.Th>
            <Table.Th>supply T_in, °C</Table.Th><Table.Th>return T_out, °C</Table.Th>
            <Table.Th>duty per kg, kJ/kg</Table.Th><Table.Th>this duty</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {UTILITY_LEVELS.map((u) => {
              const sameTier = u.tier === kind;
              const ok = canServe(u, heating, dutyK, dTmin);
              return (
                <Table.Tr key={u.name}>
                  <Table.Td fw={chosen?.name === u.name ? 700 : 400}>{u.file}</Table.Td>
                  <Table.Td>{u.tier}, {u.mechanism}</Table.Td>
                  <Table.Td>{u.pBar}</Table.Td>
                  <Table.Td>{degC(u.tIn)}</Table.Td>
                  <Table.Td>{degC(u.tOut)}</Table.Td>
                  <Table.Td>{g4(u.dutyPerKg / 1000)}</Table.Td>
                  <Table.Td>{!sameTier ? "other tier"
                    : !ok ? `fails: supply ${heating ? "below T + ΔT_min" : "above T − ΔT_min"}`
                      : `passes, margin ${g4(levelMargin(u, heating, dutyK))} K${chosen?.name === u.name ? " (chosen)" : ""}`}</Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

function ExampleColdDuty(): JSX.Element {
  const T = EXAMPLE_COLD_DUTY_K;
  const at10 = pickForDuty(false, T, ENGINE_DTMIN_DEFAULT);
  const at11 = pickForDuty(false, T, 11);
  return (
    <Example n={1} title="The level assigned to a cooling duty at 250 K">
      <OriginMark of="page"
        arithmetic="T − T_in for each cooling record; a record passes when that margin is at least ΔT_min"
        note="the page's restatement of the engine's rule over the catalogue's records; the duty and the two values of ΔT_min are the example's" />
      <Text size="sm">
        A cooling duty at {T} K ({degC(T)} °C).  With ΔT_min = {ENGINE_DTMIN_DEFAULT} K a cooling record passes when
        its supply is at or below {T - ENGINE_DTMIN_DEFAULT} K.  Of the four cooling records only{" "}
        {at10 ? <b>{at10.name}</b> : "none"}{at10 ? `, supplied at ${at10.tIn} K, passes, with a margin of ${g4(levelMargin(at10, false, T))} K` : ""}.
        With ΔT_min = 11 K {at11 ? `the choice is ${at11.name}` : "none of the records passes and the duty is left without a utility"}:
        the header of refrigerationNH3.dat records the same narrow margin.
      </Text>
    </Example>
  );
}

// ---- Carnot factor -------------------------------------------------------------

function CarnotCard(): JSX.Element {
  const [t0C, setT0C] = useState(25);
  const [tC, setTC] = useState(200);
  const T0 = t0C + KELVIN;
  const rows = [...CARNOT_EXAMPLES_C, tC];
  return (
    <Example n={2} title="Work obtainable from 100 kJ of heat at three temperatures">
      <OriginMark of={["page", "assumption"]} arithmetic="Carnot factor = 1 − T0/T, temperatures in kelvin; work = 100 kJ × factor"
        set={["the ambient temperature T0", "the temperature of the last row"]} />
      <Box style={{ maxWidth: 420 }}>
        <Text size="xs">temperature of the heat, last row: T = {tC} °C</Text>
        <Slider min={30} max={900} step={5} value={tC} onChange={setTC} label={null} data-knob="carnot-T" />
      </Box>
      <Box><Num id="carnot-T0" label="ambient T0, °C" value={t0C} min={-20} max={45} step={1} onChange={setT0C} /></Box>
      <Box style={SCROLL}>
        <Table withTableBorder fz="xs" w="auto">
          <Table.Thead><Table.Tr><Table.Th>heat at, °C</Table.Th><Table.Th>Carnot factor</Table.Th><Table.Th>work from 100 kJ of heat, kJ (upper bound)</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {rows.map((c, i) => (
              <Table.Tr key={i}><Table.Td>{c}{i === rows.length - 1 ? " (slider)" : ""}</Table.Td>
                <Table.Td>{g3(carnotFactor(c + KELVIN, T0))}</Table.Td>
                <Table.Td>{g3(100 * carnotFactor(c + KELVIN, T0))}</Table.Td></Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
    </Example>
  );
}

// ---- steam ---------------------------------------------------------------------

function SteamRecordsCard(): JSX.Element {
  const steam = UTILITY_LEVELS.filter((u) => u.mechanism === "condensation");
  return (
    <Example n={3} title="Saturation temperature at the pressures of the three steam records">
      <OriginMark of="engine"
        run={{ mode: "recorded", case: STEAM_WITNESS, commit: "golden rows" }}
        note="T_sat at the record's pressure: the Tsat_K diagnostic of the operations tsatLP, tsatMP and tsatHP (steamTables, IAPWS-IF97)" />
      <OriginMark of="page"
        arithmetic="difference = record T_in − T_sat"
        note="P, T_in and the duty per kg are the lines of the steam records named" />
      <Box style={SCROLL}>
        <Table withTableBorder fz="xs" w="auto" data-table="steam-records">
          <Table.Thead><Table.Tr>
            <Table.Th>record</Table.Th><Table.Th>P, bar</Table.Th><Table.Th>record T_in, K</Table.Th>
            <Table.Th>T_sat at P (engine), K</Table.Th><Table.Th>T_in − T_sat, K</Table.Th><Table.Th>latent heat (record), kJ/kg</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {steam.map((u) => {
              const ts = tsatAtRecordPressure(u.name);
              return (
                <Table.Tr key={u.name}><Table.Td>{u.file}</Table.Td><Table.Td>{u.pBar}</Table.Td>
                  <Table.Td>{u.tIn}</Table.Td>
                  <Table.Td>{ts === null ? "—" : ts.toFixed(2)}</Table.Td>
                  <Table.Td>{ts === null ? "—" : (u.tIn - ts).toFixed(2)}</Table.Td>
                  <Table.Td>{g4(u.dutyPerKg / 1000)}</Table.Td></Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">
        The engine's allocation uses the typed T_in of each record.  The last-but-one column is the distance of that
        typed value from the saturation temperature the engine computes at the record's pressure.
      </Text>
    </Example>
  );
}

interface Rung { name: string; tC: number | null; basis: string }

function LadderCard(): JSX.Element {
  const [t0C, setT0C] = useState(25);
  const [pLp, setPLp] = useState(3);
  const [pMp, setPMp] = useState(10);
  const [pHp, setPHp] = useState(40);
  const T0 = t0C + KELVIN;
  const sat = (bar: number): number | null => {
    const t = tsatWater(bar * 1e5);
    return t === null ? null : t - KELVIN;
  };
  const rungs: Rung[] = [
    { name: "LP steam", tC: sat(pLp), basis: "engine rows: saturation at the pressure set" },
    { name: "MP steam", tC: sat(pMp), basis: "engine rows: saturation at the pressure set" },
    { name: "HP steam", tC: sat(pHp), basis: "engine rows: saturation at the pressure set" },
    ...([["hot oil", OIL_LEVEL], ["furnace gas", FURNACE_LEVEL]] as const).map(([name, l]): Rung => ({
      name, tC: meanHeatTemperature(l) - KELVIN, basis: `a run: cools from ${degC(l.T_in)} to ${degC(l.T_out)} °C` })),
  ];
  const worth = (r: Rung): number | null => (r.tC === null ? null : carnotFactor(r.tC + KELVIN, T0));
  return (
    <Example n={5} title="Work-equivalent of heat from three steam headers, a hot oil and a furnace">
      <OriginMark of={["engine", "page", "assumption"]}
        run={{ mode: "recorded", case: SATURATION_WITNESS, commit: "recorded rows" }}
        arithmetic="steam: T_sat read between the two adjacent rows of the engine's recorded saturation line (steam tables, rows 1 K apart, ln p linear in 1/T); oil and furnace: duty over entropy lost; work-equivalent = 1 − T0/T per kW of heat"
        set={["the three header pressures", "the ambient temperature T0"]}
        note="the work-equivalent is exergy per unit of heat, not a price" />
      <OriginMark of="engine" run={{ mode: "recorded", case: HEAT_LEVEL_WITNESS, commit: "recorded rows" }} note="the furnace gas and the hot oil: temperatures, duties and the entropy of each stream before and after" />
      <Box style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
        <Num id="ladder-T0" label="ambient T0, °C" value={t0C} min={-20} max={45} step={1} onChange={setT0C} />
        <Num id="ladder-pLp" label="LP steam, bar" value={pLp} min={1} max={8} step={0.5} onChange={setPLp} />
        <Num id="ladder-pMp" label="MP steam, bar" value={pMp} min={8} max={25} step={1} onChange={setPMp} />
        <Num id="ladder-pHp" label="HP steam, bar" value={pHp} min={25} max={200} step={5} onChange={setPHp} />
      </Box>
      <Box style={SCROLL}>
        <Table withTableBorder fz="xs" w="auto">
          <Table.Thead><Table.Tr><Table.Th>level</Table.Th><Table.Th>T of the heat, °C</Table.Th><Table.Th>kW of work-equivalent per kW of heat</Table.Th><Table.Th>origin of T</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {rungs.map((r) => (
              <Table.Tr key={r.name}><Table.Td>{r.name}</Table.Td>
                <Table.Td>{r.tC === null ? "—" : g3(r.tC)}</Table.Td>
                <Table.Td>{worth(r) === null ? "—" : g3(worth(r) as number)}</Table.Td>
                <Table.Td>{r.basis}</Table.Td></Table.Tr>
            ))}
            <Table.Tr><Table.Td>cooling water or air</Table.Td><Table.Td>near {t0C}</Table.Td><Table.Td>about 0</Table.Td><Table.Td>near ambient by definition</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">
        Steam condenses at one temperature.  An oil and a furnace gas give their heat while they cool, so the table needs one temperature that stands for the whole range.
        It is the duty divided by the entropy that the stream loses.
      </Text>
      <Text size="sm" data-hand="furnace">
        By hand, the furnace gas: it gives {g3(-FURNACE_LEVEL.Q_kW)} kW and loses {g4(entropyLost(FURNACE_LEVEL))} W/K, so T = {g3(-FURNACE_LEVEL.Q_kW * 1000)}/{g4(entropyLost(FURNACE_LEVEL))} = {g3(meanHeatTemperature(FURNACE_LEVEL))} K.
        The flame is at {degC(FURNACE_LEVEL.T_in)} °C, but much of the heat comes from gas that is already colder, and the whole counts as heat at {g3(meanHeatTemperature(FURNACE_LEVEL) - KELVIN)} °C.
      </Text>
      <Text size="sm">
        The run burns methane with twice the air it needs, to stay where the heat capacities of the gases are known.  A furnace with less air is hotter, and its heat a little better.
        The oil of the run is biphenyl, one of the two constituents of the oil in the catalogue: the record of the commercial oil has no heat of formation, and without it the run cannot judge the entropy.
      </Text>
    </Example>
  );
}

// ---- refrigeration -------------------------------------------------------------

function ColdCard(): JSX.Element {
  const [tcC, setTcC] = useState(-20);
  const [dT, setDT] = useState(5);
  const [condC, setCondC] = useState(35);
  const [phi, setPhi] = useState(0.5);
  const price = coldPrice(tcC + KELVIN, dT, condC + KELVIN, phi);
  const tEvapC = tcC - dT;
  return (
    <Example n={6} title="Work per kW of cold: Carnot and real coefficient of performance">
      <OriginMark of={["page", "assumption"]}
        arithmetic="T_evap = T_cold − evaporator difference; Carnot COP = T_evap/(T_cond − T_evap); real COP = fraction × Carnot COP; work per kW of cold = 1/COP"
        set={["the temperature of the cold", "the evaporator difference", "the condensing temperature", "the fraction of Carnot"]}
        note="the defaults 35 °C and 0.50 are the assumptions of the catalogue's ammonia record" />
      <Box style={{ maxWidth: 420 }}>
        <Text size="xs">cold delivered at {tcC} °C</Text>
        <Slider min={-100} max={30} step={1} value={tcC} onChange={setTcC} label={null} data-knob="cold-Tc" />
      </Box>
      <Box style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
        <Num id="cold-dT" label="evaporator difference, K" value={dT} min={0} max={20} step={1} onChange={setDT} />
        <Num id="cold-cond" label="condensing temperature, °C" value={condC} min={10} max={70} step={1} onChange={setCondC} />
        <Num id="cold-phi" label="fraction of the Carnot COP" value={phi} min={0.05} max={1} step={0.05} onChange={setPhi} />
      </Box>
      {price === null ? (
        <Alert color="blue" variant="light" p="xs">
          <Text size="xs">
            The evaporator ({g3(tEvapC)} °C) is not below the condensing temperature ({condC} °C): no
            refrigerating machine is needed; cooling water or air serves the duty.
          </Text>
        </Alert>
      ) : (
        <Table withTableBorder fz="xs" w="auto">
          <Table.Tbody>
            <Table.Tr><Table.Td>evaporating temperature, °C</Table.Td><Table.Td>{g3(price.tEvap - KELVIN)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>Carnot COP between evaporator and condenser</Table.Td><Table.Td>{g3(price.carnotCop)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>real COP at the fraction set</Table.Td><Table.Td>{g3(price.cop)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>kW of work per kW of cold</Table.Td><Table.Td>{g3(price.electricityPerCold)}</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      )}
    </Example>
  );
}

function RefrigerantCard(): JSX.Element {
  const [rejectC, setRejectC] = useState(35);
  return (
    <Example n={7} title="Working range of seven refrigerants">
      <OriginMark of={["page", "assumption"]}
        arithmetic="°C = K − 273.15; a fluid condenses at the rejection temperature when that temperature is below its Tc"
        set={["the temperature at which the heat is rejected"]}
        note="Tb and Tc are the lines of the component records named in the last column (data/standards/components/)" />
      <Box><Num id="refr-reject" label="heat rejected at, °C" value={rejectC} min={0} max={80} step={1} onChange={setRejectC} /></Box>
      <Box style={SCROLL}>
        <Table withTableBorder fz="xs" w="auto" data-table="refrigerants">
          <Table.Thead><Table.Tr><Table.Th>fluid</Table.Th><Table.Th>coldest evaporator at 1 atm (Tb), °C</Table.Th><Table.Th>critical temperature Tc, °C</Table.Th><Table.Th>condenses at the rejection temperature</Table.Th><Table.Th>record</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {REFRIGERANTS.map((r) => (
              <Table.Tr key={r.name}><Table.Td>{r.name}</Table.Td>
                <Table.Td>{g3(coldestEvaporator(r) - KELVIN)}</Table.Td>
                <Table.Td>{g3(r.tc - KELVIN)}</Table.Td>
                <Table.Td>{canCondenseAt(r, rejectC + KELVIN) ? "yes" : "no: needs a warmer stage (cascade)"}</Table.Td>
                <Table.Td>{r.file}</Table.Td></Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
    </Example>
  );
}

// ---- heat pump -----------------------------------------------------------------

/** Example 8's fixed case: source and delivery in degrees C, exchanger difference in K, fraction of Carnot. */
export const HEAT_PUMP_EXAMPLE = { sourceC: 20, deliveredC: 80, dT: 5, fraction: 0.5 } as const;

function HeatPumpCard(): JSX.Element {
  const [srcC, setSrcC] = useState<number>(HEAT_PUMP_EXAMPLE.sourceC);
  const [delC, setDelC] = useState<number>(HEAT_PUMP_EXAMPLE.deliveredC);
  const [dT, setDT] = useState<number>(HEAT_PUMP_EXAMPLE.dT);
  const [phi, setPhi] = useState<number>(HEAT_PUMP_EXAMPLE.fraction);
  const e = HEAT_PUMP_EXAMPLE;
  const fixed = heatPumpPrice(e.sourceC + KELVIN, e.deliveredC + KELVIN, e.dT, e.dT, e.fraction);
  const hp = heatPumpPrice(srcC + KELVIN, delC + KELVIN, dT, dT, phi);
  const cell = (h: ReturnType<typeof heatPumpPrice>, f: (x: NonNullable<ReturnType<typeof heatPumpPrice>>) => string): string =>
    (h === null ? "—" : f(h));
  return (
    <Example n={8} title="Heat pump raising heat from a source at 20 °C to 80 °C">
      <OriginMark of={["page", "assumption"]}
        arithmetic="T_evap = T_source − ΔT; T_cond = T_delivered + ΔT; Carnot heating COP = T_cond/(T_cond − T_evap); heat per kW of work = fraction × Carnot COP; heat from the source = that − 1"
        set={["the source and delivery temperatures", "the difference at each exchanger", "the fraction of Carnot"]} />
      <Box style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
        <Num id="hp-src" label="heat source, °C" value={srcC} min={-20} max={150} step={1} onChange={setSrcC} />
        <Num id="hp-del" label="heat delivered at, °C" value={delC} min={20} max={200} step={1} onChange={setDelC} />
        <Num id="hp-dT" label="difference at each exchanger, K" value={dT} min={0} max={20} step={1} onChange={setDT} />
        <Num id="hp-phi" label="fraction of the Carnot COP" value={phi} min={0.05} max={1} step={0.05} onChange={setPhi} />
      </Box>
      {hp === null && (
        <Alert color="blue" variant="light" p="xs">
          <Text size="xs">With the values set the evaporator is not below the condenser: no heat pump is needed or defined.</Text>
        </Alert>
      )}
      <Box style={SCROLL}>
        <Table withTableBorder fz="xs" w="auto" data-table="heat-pump">
          <Table.Thead><Table.Tr>
            <Table.Th></Table.Th>
            <Table.Th>{e.sourceC} °C to {e.deliveredC} °C, {e.dT} K, fraction {e.fraction}</Table.Th>
            <Table.Th>the values set</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr><Table.Td>evaporating / condensing temperature, K</Table.Td>
              <Table.Td>{cell(fixed, (h) => `${h.tEvap.toFixed(2)} / ${h.tCond.toFixed(2)}`)}</Table.Td>
              <Table.Td>{cell(hp, (h) => `${h.tEvap.toFixed(2)} / ${h.tCond.toFixed(2)}`)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>Carnot heating COP</Table.Td>
              <Table.Td>{cell(fixed, (h) => g3(h.carnotCop))}</Table.Td><Table.Td>{cell(hp, (h) => g3(h.carnotCop))}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>kW of heat delivered per kW of work</Table.Td>
              <Table.Td>{cell(fixed, (h) => g3(h.heatPerWork))}</Table.Td><Table.Td>{cell(hp, (h) => g3(h.heatPerWork))}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>of which taken from the source, kW per kW of work</Table.Td>
              <Table.Td>{cell(fixed, (h) => g3(h.coldPerWork))}</Table.Td><Table.Td>{cell(hp, (h) => g3(h.coldPerWork))}</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
    </Example>
  );
}

// ---- heat recovery -------------------------------------------------------------

const RATING_UNITS: readonly [string, string][] = [
  ["area, m2", "area"], ["duty, kW", "Q_kW"], ["hot out, K", "T_hot_out"], ["cold out, K", "T_cold_out"],
  ["ΔT_lm, K", "LMTD"], ["smallest ΔT, K", "dT_min_segments"], ["effectiveness", "effectiveness"],
];

function RecoveryCard(): JSX.Element {
  const [k, setK] = useState(2);
  const sel = RATING_ROWS[k]!;
  const first = RATING_ROWS[0]!, last = RATING_ROWS[RATING_ROWS.length - 1]!;
  return (
    <Example n={9} title="The engine rates an exchanger: the smallest temperature difference falls as the area rises">
      <OriginMark of="engine" run={{ mode: "recorded", case: RATING_WITNESS, commit: "eight native runs, only the declared area edited" }}
        note="every number of the table and the chart is what the unit printed at that declared area; the page computes none of them" />
      <Text size="sm">
        The engine does not design an area for a chosen ΔTmin: it takes the area as hardware and prints the outlets.  The case is
        liquid water on both sides, the hot stream entering at {first.T_hot_in} K and the cold one at {first.T_cold_in} K, U = {first.U} W/(m2 K),
        counter-current; the same case is run at {RATING_ROWS.length} declared areas.
      </Text>
      <Box style={SCROLL}>
        <Table withTableBorder fz="xs" w="auto" data-rating-table="">
          <Table.Thead><Table.Tr>{RATING_UNITS.map(([h]) => <Table.Th key={h}>{h}</Table.Th>)}</Table.Tr></Table.Thead>
          <Table.Tbody>
            {RATING_ROWS.map((r, i) => (
              <Table.Tr key={r.area} data-rating-row={r.area} style={i === k ? { fontWeight: 700 } : undefined}>
                {RATING_UNITS.map(([h, key]) => <Table.Td key={h}>{g4((r as unknown as Record<string, number>)[key]!)}</Table.Td>)}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <PointChart id="dtmin-vs-area" xLog yLog xLabel="declared area, m2" yLabel="smallest ΔT, K" xTicks={[2, 5, 10, 20, 50, 100, 200, 500]}
        ariaLabel="Smallest temperature difference found along the exchanger against the declared area, on logarithmic axes"
        series={[{ id: "dtmin", label: "smallest temperature difference the engine found (recorded runs)", marker: "circle", line: true,
          points: RATING_ROWS.map((r) => ({ x: r.area, y: r.dT_min_segments })) }]} />
      <Box style={{ maxWidth: 420 }}>
        <Text size="xs">declared area of the row read below: {sel.area} m2</Text>
        <Slider min={0} max={RATING_ROWS.length - 1} step={1} value={k} onChange={setK} label={null} data-knob="rec-area" />
      </Box>
      <Text size="sm" data-rating-reading="">
        At {sel.area} m2 the engine prints a duty of {g4(sel.Q_kW)} kW; the hot stream leaves at {g4(sel.T_hot_out)} K and the cold stream at {g4(sel.T_cold_out)} K,
        the closest approach along the exchanger is {g3(sel.dT_min_segments)} K and the effectiveness {g3(sel.effectiveness)}.
      </Text>
      <Text size="sm" data-rating-claim="">
        From {first.area} to {last.area} m2 the smallest difference {dTminFallsWithArea() ? "falls at every step" : "does not fall at every step"}, from {g3(first.dT_min_segments)} K
        to {g3(last.dT_min_segments)} K, while the duty {dutyRisesWithArea() ? "rises at every step" : "does not rise at every step"} from {g3(first.Q_kW)} to {g3(last.Q_kW)} kW and flattens: the
        last step gains {g3(100 * lastGainShare())} % of the duty.  The heat that can be recovered has a limit set by the stream with the smaller heat-capacity flow
        (here the hot one, {g4(last.C_hot)} W/K against {g4(last.C_cold)} W/K), and the area spent beyond the knee buys almost nothing; that trade-off is the one {" "}
        <b>ΔTmin</b> sets when the area is the unknown.
      </Text>
    </Example>
  );
}

// ---- steam generation ----------------------------------------------------------

function SteamCard(): JSX.Element {
  const [pMPa, setPMPa] = useState(10);
  const [tSteamC, setTSteamC] = useState(540);
  const [tSinkC, setTSinkC] = useState(40);
  const crit = WATER_CRITICAL;
  const sup = pMPa * 1e6 > crit.P;
  const tsat = sup ? null : tsatWater(pMPa * 1e6);
  const eta = (tC: number): number => carnotFactor(tC + KELVIN, tSinkC + KELVIN);
  return (
    <Example n={10} title="Subcritical or supercritical boiler, and the Carnot bound of its steam">
      <OriginMark of={["engine", "page", "assumption"]}
        run={{ mode: "recorded", case: SATURATION_WITNESS, commit: "recorded rows" }}
        arithmetic="supercritical when the pressure exceeds the critical pressure; otherwise T_sat read between the two adjacent rows of the engine's recorded saturation line (steam tables); bound = 1 − T_sink/T_steam"
        set={["the boiler pressure", "the steam temperature", "the heat-rejection temperature"]}
        note="the critical constants are those of the engine's water record; the Carnot bound is an upper limit, above any cycle efficiency" />
      <Box style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
        <Num id="steam-p" label="boiler pressure, MPa" value={pMPa} min={0.1} max={35} step={0.5} onChange={setPMPa} />
        <Num id="steam-T" label="steam temperature, °C" value={tSteamC} min={200} max={700} step={10} onChange={setTSteamC} />
        <Num id="steam-sink" label="heat-rejection temperature, °C" value={tSinkC} min={15} max={60} step={1} onChange={setTSinkC} />
      </Box>
      <Table withTableBorder fz="xs" w="auto">
        <Table.Tbody>
          <Table.Tr><Table.Td>critical point of water</Table.Td><Table.Td>{g4(crit.T)} K, {g4(crit.P / 1e6)} MPa</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>at the pressure set</Table.Td><Table.Td>{sup ? "supercritical: the water does not boil, and a drum and its blowdown do not apply" : (tsat === null
            ? `subcritical: boils between ${g4(SATURATION_RANGE.Tmax - KELVIN)} °C (the last recorded row) and the critical temperature`
            : `subcritical: boils at ${g3(tsat - KELVIN)} °C`)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Carnot bound at the steam temperature set</Table.Td><Table.Td>{g3(eta(tSteamC))}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Carnot bound with the steam 100 K hotter</Table.Td><Table.Td>{g3(eta(tSteamC + 100))}</Table.Td></Table.Tr>
        </Table.Tbody>
      </Table>
    </Example>
  );
}

// ---- the engine's water: the ladder, the critical point, the boiler isobars -------

const pct = (v: number): string => `${v >= 0 ? "+" : ""}${(100 * v).toFixed(2)} %`;

function EngineSteamCard(): JSX.Element {
  return (
    <Example n={4} title="The engine's saturation states at the three steam levels">
      <OriginMark of={["engine", "page"]}
        run={{ mode: "recorded", case: STEAM_WITNESS, commit: "golden rows" }}
        arithmetic="latent heat = h_V − h_L of the engine's saturated states; gap = (record − engine)/engine"
        note="T is the record's supply temperature; psat, h_L and h_V are the engine's IAPWS-95 rows; the record's P and latent heat are its typed lines" />
      <Box style={SCROLL}>
        <Table withTableBorder fz="xs" w="auto" data-table="engine-steam-levels">
          <Table.Thead><Table.Tr>
            <Table.Th>record</Table.Th><Table.Th>T, K</Table.Th><Table.Th>engine psat, bar</Table.Th>
            <Table.Th>record P, bar</Table.Th><Table.Th>gap in P</Table.Th>
            <Table.Th>engine h_V − h_L, kJ/kg</Table.Th><Table.Th>record, kJ/kg</Table.Th><Table.Th>gap</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {STEAM_LEVELS.map((l) => (
              <Table.Tr key={l.op}>
                <Table.Td>{l.record}</Table.Td><Table.Td>{l.T}</Table.Td>
                <Table.Td>{g4(l.psat / 1e5)}</Table.Td>
                <Table.Td>{l.recordP_bar ?? "—"}</Table.Td>
                <Table.Td>{l.recordP_bar === null ? "—" : pct(relGap(l.recordP_bar * 1e5, l.psat))}</Table.Td>
                <Table.Td>{g4(latentHeat(l.op) / 1000)}</Table.Td>
                <Table.Td>{g4(l.recordLatent / 1000)}</Table.Td>
                <Table.Td>{pct(relGap(l.recordLatent, latentHeat(l.op)))}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
    </Example>
  );
}

/** The reader's name of each recorded state of Example 11. */
const STATE_NAME: Readonly<Record<string, string>> = {
  satHP: "saturated, steamHP level", satNear640: "saturated, near critical", satNear646: "saturated, nearer critical",
  sub10MPa_T560: "liquid, before boiling", sub10MPa_T600: "vapor, after boiling",
  super25MPa_T600: "single phase", super25MPa_T640: "single phase", super25MPa_T650: "single phase",
  super25MPa_T660: "single phase", super25MPa_T700: "single phase", super25MPa_T800: "single phase",
};

function BoilerStatesCard(): JSX.Element {
  const approach = [...APPROACH_OPS];
  const iso = (ops: readonly string[]): JSX.Element[] => ops.map((op) => (
    <Table.Tr key={op}>
      <Table.Td>{STATE_NAME[op] ?? op}</Table.Td><Table.Td>{steamRow(op, "T")}</Table.Td>
      <Table.Td>{g4(steamRow(op, "rho"))}</Table.Td><Table.Td>{g4(steamRow(op, "h") / 1000)}</Table.Td>
      <Table.Td>{g4(steamRow(op, "cp") / 1000)}</Table.Td>
    </Table.Tr>
  ));
  return (
    <Example n={11} title="Water near the critical point and on a subcritical and a supercritical isobar">
      <OriginMark of="engine"
        run={{ mode: "recorded", case: STEAM_WITNESS, commit: "golden rows" }}
        note="every cell is a stored result of the case; the isobars are the engine's states at the pressure and temperature of each row" />
      <Box style={SCROLL}>
        <Table withTableBorder fz="xs" w="auto" data-table="approach-critical">
          <Table.Thead><Table.Tr>
            <Table.Th>saturation state</Table.Th><Table.Th>T, K</Table.Th><Table.Th>psat, MPa</Table.Th>
            <Table.Th>ρ_L, kg/m³</Table.Th><Table.Th>ρ_V, kg/m³</Table.Th><Table.Th>h_V − h_L, kJ/kg</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {approach.map((op) => (
              <Table.Tr key={op}>
                <Table.Td>{STATE_NAME[op] ?? op}</Table.Td><Table.Td>{steamRow(op, "T")}</Table.Td>
                <Table.Td>{g4(steamRow(op, "psat") / 1e6)}</Table.Td>
                <Table.Td>{g4(steamRow(op, "rhoL"))}</Table.Td><Table.Td>{g4(steamRow(op, "rhoV"))}</Table.Td>
                <Table.Td>{g4(latentHeat(op) / 1000)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Box style={SCROLL}>
        <Table withTableBorder fz="xs" w="auto" data-table="isobars">
          <Table.Thead><Table.Tr>
            <Table.Th>state</Table.Th><Table.Th>T, K</Table.Th><Table.Th>ρ, kg/m³</Table.Th>
            <Table.Th>h, kJ/kg</Table.Th><Table.Th>c_p, kJ/(kg K)</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr><Table.Td colSpan={5}><b>{SUBCRITICAL_OPS.p_MPa} MPa (below the critical pressure)</b></Table.Td></Table.Tr>
            {iso(SUBCRITICAL_OPS.ops)}
            <Table.Tr><Table.Td colSpan={5}><b>{SUPERCRITICAL_OPS.p_MPa} MPa (above the critical pressure)</b></Table.Td></Table.Tr>
            {iso(SUPERCRITICAL_OPS.ops)}
          </Table.Tbody>
        </Table>
      </Box>
    </Example>
  );
}

function PurePhCard(): JSX.Element {
  const air = (table.air as Record<string, Record<string, number>>).air25!;
  return (
    <Example n={12} title="The pH of pure water against temperature, and water open to air">
      <OriginMark of="engine"
        run={{ mode: "recorded", case: WATER_WITNESS, commit: "golden rows" }}
        note="pH solved from electroneutrality; the air-saturated row is the stored result air25 of props/electrolyte/rainwater_air" />
      <Box style={SCROLL}>
        <Table withTableBorder fz="xs" w="auto" data-table="neutral-ph">
          <Table.Thead><Table.Tr>
            <Table.Th>water</Table.Th><Table.Th>T, °C</Table.Th><Table.Th>pH</Table.Th><Table.Th>m(OH⁻), mol/kg</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {NEUTRAL_PH.map((r) => (
              <Table.Tr key={r.tC}><Table.Td>pure</Table.Td><Table.Td>{r.tC}</Table.Td>
                <Table.Td>{r.pH.toFixed(3)}</Table.Td><Table.Td>{r.mOH.toExponential(3)}</Table.Td></Table.Tr>
            ))}
            <Table.Tr><Table.Td>open to air (pCO₂ and pO₂ of the case)</Table.Td><Table.Td>25</Table.Td>
              <Table.Td>{air.pH!.toFixed(3)}</Table.Td><Table.Td>{air.m_OH!.toExponential(3)}</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">
        Dissolved oxygen of the air-saturated water at 25 °C: {g4(1000 * air.m_O2!)} mmol/kg (stored result m_O2); the molality that
        a deaerator removes.
      </Text>
    </Example>
  );
}

export function UtilitiesHeatQualityTool(): JSX.Element {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: UTILITIES_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "levels", title: UTILITIES_STEPS[0]!.title,
      pieces: [bench(<LevelsBench />), { kind: "step", n: 1 }, bench(<ExampleColdDuty />)] },
    section("carnot-factor", 2, bench(<CarnotCard />)),
    section("steam", 3, bench(<SteamRecordsCard />), bench(<EngineSteamCard />)),
    section("hot-oil", 4, bench(<LadderCard />)),
    section("cooling-water", 5),
    section("refrigeration", 6, bench(<ColdCard />)),
    section("refrigerants", 7, bench(<RefrigerantCard />)),
    section("heat-pumps", 8, bench(<HeatPumpCard />)),
    section("heat-recovery", 9, bench(<RecoveryCard />)),
    section("steam-generation", 10, bench(<SteamCard />)),
    section("engine-water", 11, bench(<BoilerStatesCard />)),
    section("pure-water-ph", 12, bench(<PurePhCard />)),
  ];
  const openingFactor = carnotFactor(OPENING_HEAT_C + KELVIN, OPENING_AMBIENT_C + KELVIN);
  const doc: LessonDoc = {
    form: "handbook",
    title: "Heating and cooling utilities",
    question: UTILITIES_OPENING,
    openingNumber: (
      <Box data-opening-number="" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <Text size="sm">
          Heat at {OPENING_HEAT_C} °C against surroundings at {OPENING_AMBIENT_C} °C: Carnot
          factor {g3(openingFactor)}, that is {g3(100 * openingFactor)} kJ of work at most from 100 kJ of heat.
        </Text>
        <OriginMark of="page" arithmetic={`1 − ${(OPENING_AMBIENT_C + KELVIN).toFixed(2)}/${(OPENING_HEAT_C + KELVIN).toFixed(2)}, temperatures in kelvin`} />
      </Box>
    ),
    steps: UTILITIES_STEPS,
    quiz: UTILITIES_QUIZ,
    limits: UTILITIES_LIMITS,
    blocks,
  };
  return <LessonDocument tool="utilities-heat-quality" doc={doc} />;
}
