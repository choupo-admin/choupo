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
  UTILITIES AND THE QUALITY OF HEAT -- one lesson, five chapters, five cards,
  on the ONE lesson skeleton (lessonDocument.tsx).

  THE STUDENT'S TASK: "why are utilities far from ambient expensive, why is
  hot heat worth more, how far does it pay to recover heat before the cooling
  water, and how do steam systems recover heat and why do they need pure
  water?"

  EVERY NUMBER is the page's closed-form arithmetic (utilitiesHeatMath.ts) or
  a steam saturation temperature from the engine's water vapour-pressure
  equation.  No run, no price, no utility catalogue.  Cost is shown as
  relative exergy (kW of work per kW of heat or cold), never as money.  The
  siblings are linked, not repeated: What is exergy? and Pinch composite curves.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Alert, Anchor, Box, NumberInput, Slider, Table, Text, Title } from "@mantine/core";

import { LessonDocument, type LessonDoc } from "./lessonDocument.js";
import {
  UTILITIES_LEAD, UTILITIES_LIMITS, UTILITIES_QUIZ, UTILITIES_STEPS,
} from "./utilitiesHeatLesson.js";
import { OriginMark } from "./origin.js";
import {
  KELVIN, REFRIGERANTS, WATER_CRITICAL, canCondenseAt, carnotFactor, coldPrice, coldestEvaporator,
  exchanger, heatPumpPrice, tsatWater,
} from "./utilitiesHeatMath.js";

const g3 = (v: number): string => (Number.isFinite(v) ? String(Number(v.toPrecision(3))) : "—");
const BOX = {
  border: "1px solid var(--mantine-color-default-border)", borderRadius: 4,
} as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

/** The three temperatures chapter 1 prices; the page's own examples. */
export const CARNOT_EXAMPLES_C: readonly number[] = [500, 150, 50];

function toolLink(tool: string, label: string): JSX.Element {
  return <Anchor size="xs" href={`/app/?workspace=methods&tool=${tool}`}>{label}</Anchor>;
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

// ---- chapter 1 ---------------------------------------------------------------

function CarnotCard(): JSX.Element {
  const [t0C, setT0C] = useState(25);
  const [tC, setTC] = useState(200);
  const T0 = t0C + KELVIN;
  const rows = [...CARNOT_EXAMPLES_C, tC];
  return (
    <Box p="sm" style={BOX}>
      <Title order={5}>The fraction of each kJ that could become work</Title>
      <OriginMark of={["page", "assumption"]} note="the page's own arithmetic, 1 - T0/T; the ambient is your input" />
      <Box mt={6} style={{ maxWidth: 420 }}>
        <Text size="xs">source temperature T = {tC} °C</Text>
        <Slider min={30} max={900} step={5} value={tC} onChange={setTC} label={null} data-knob="carnot-T" />
      </Box>
      <Box mt={8}><Num id="carnot-T0" label="ambient T0, °C" value={t0C} min={-20} max={45} step={1} onChange={setT0C} /></Box>
      <Box mt={8} style={SCROLL}>
        <Table withTableBorder fz="xs" w="auto">
          <Table.Thead><Table.Tr><Table.Th>source, °C</Table.Th><Table.Th>Carnot factor</Table.Th><Table.Th>work from 100 kJ of heat, kJ (ceiling)</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {rows.map((c, i) => (
              <Table.Tr key={i}><Table.Td>{c}{i === rows.length - 1 ? " (slider)" : ""}</Table.Td>
                <Table.Td>{g3(carnotFactor(c + KELVIN, T0))}</Table.Td>
                <Table.Td>{g3(100 * carnotFactor(c + KELVIN, T0))}</Table.Td></Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed" mt={4}>
        A ceiling for a reversible engine.  Whole streams are priced the same way
        on {toolLink("what-is-exergy", "What is exergy?")}.
      </Text>
    </Box>
  );
}

// ---- chapter 2 ---------------------------------------------------------------

function ColdCard(): JSX.Element {
  const [tcC, setTcC] = useState(-20);
  const [dT, setDT] = useState(5);
  const [condC, setCondC] = useState(35);
  const [phi, setPhi] = useState(0.5);
  const price = coldPrice(tcC + KELVIN, dT, condC + KELVIN, phi);
  const tEvapC = tcC - dT;
  return (
    <Box p="sm" style={BOX}>
      <Title order={5}>Electricity per kW of cold</Title>
      <OriginMark of={["page", "assumption"]} note="Carnot COP of the cycle, T_evap/(T_cond - T_evap), the page's arithmetic; the evaporator difference, the condensing temperature and the fraction of Carnot are your inputs (the defaults 35 °C and 0.50 are the catalogue ammonia record's assumptions)" />
      <Box mt={6} style={{ maxWidth: 420 }}>
        <Text size="xs">cold delivered at Tc = {tcC} °C</Text>
        <Slider min={-100} max={30} step={1} value={tcC} onChange={setTcC} label={null} data-knob="cold-Tc" />
      </Box>
      <Box mt={8} style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
        <Num id="cold-dT" label="evaporator difference, K" value={dT} min={0} max={20} step={1} onChange={setDT} />
        <Num id="cold-cond" label="condensing temperature, °C (heat rejected here, to cooling water or air)" value={condC} min={10} max={70} step={1} onChange={setCondC} />
        <Num id="cold-phi" label="fraction of Carnot (yours; the catalogue ammonia record assumes 0.50)" value={phi} min={0.05} max={1} step={0.05} onChange={setPhi} />
      </Box>
      {price === null ? (
        <Alert color="blue" variant="light" mt={8} p="xs">
          <Text size="xs">
            The evaporator ({g3(tEvapC)} °C) is not below the condensing temperature ({condC} °C): no
            refrigerator is needed, cooling water or air does it.
          </Text>
        </Alert>
      ) : (
        <Table withTableBorder fz="xs" w="auto" mt={8}>
          <Table.Tbody>
            <Table.Tr><Table.Td>evaporating temperature, °C</Table.Td><Table.Td>{g3(price.tEvap - KELVIN)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>Carnot COP of that cycle</Table.Td><Table.Td>{g3(price.carnotCop)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>COP at your fraction</Table.Td><Table.Td>{g3(price.cop)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>kW of electricity per kW of cold</Table.Td><Table.Td>{g3(price.electricityPerCold)}</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      )}
    </Box>
  );
}

// ---- chapter 2b: the refrigerant ladder and the heat pump ------------------

function RefrigerantCard(): JSX.Element {
  const [rejectC, setRejectC] = useState(35);
  return (
    <Box p="sm" style={BOX}>
      <Title order={5}>Which fluid can serve which cold</Title>
      <OriginMark of={["page", "assumption"]} note="Tb and Tc are the catalogue component records' own lines (files named in the table); the temperature the heat is rejected at is your input" />
      <Box mt={8}><Num id="refr-reject" label="heat rejected at, °C" value={rejectC} min={0} max={80} step={1} onChange={setRejectC} /></Box>
      <Box mt={8} style={SCROLL}>
        <Table withTableBorder fz="xs" w="auto">
          <Table.Thead><Table.Tr><Table.Th>fluid</Table.Th><Table.Th>coldest evaporator at 1 atm (Tb), °C</Table.Th><Table.Th>critical temperature, °C</Table.Th><Table.Th>condenses at your rejection temperature?</Table.Th><Table.Th>record</Table.Th></Table.Tr></Table.Thead>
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
    </Box>
  );
}

function HeatPumpCard(): JSX.Element {
  const [srcC, setSrcC] = useState(20);
  const [delC, setDelC] = useState(80);
  const [dT, setDT] = useState(5);
  const [phi, setPhi] = useState(0.5);
  const hp = heatPumpPrice(srcC + KELVIN, delC + KELVIN, dT, dT, phi);
  return (
    <Box p="sm" style={BOX}>
      <Title order={5}>A heat pump that raises heat</Title>
      <OriginMark of={["page", "assumption"]} note="COP_heating = T_cond/(T_cond - T_evap), the page's arithmetic; the temperatures, the exchanger difference and the fraction of Carnot are your inputs" />
      <Box mt={8} style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
        <Num id="hp-src" label="heat source, °C" value={srcC} min={-20} max={150} step={1} onChange={setSrcC} />
        <Num id="hp-del" label="heat delivered at, °C" value={delC} min={20} max={200} step={1} onChange={setDelC} />
        <Num id="hp-dT" label="difference at each exchanger, K" value={dT} min={0} max={20} step={1} onChange={setDT} />
        <Num id="hp-phi" label="fraction of Carnot (yours)" value={phi} min={0.05} max={1} step={0.05} onChange={setPhi} />
      </Box>
      {hp === null ? (
        <Alert color="blue" variant="light" mt={8} p="xs">
          <Text size="xs">The evaporator is not below the condenser: no heat pump is needed or defined for these temperatures.</Text>
        </Alert>
      ) : (
        <Table withTableBorder fz="xs" w="auto" mt={8}>
          <Table.Tbody>
            <Table.Tr><Table.Td>evaporating / condensing temperature, K</Table.Td><Table.Td>{g3(hp.tEvap)} / {g3(hp.tCond)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>Carnot heating COP</Table.Td><Table.Td>{g3(hp.carnotCop)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>kW of heat per kW of electricity, at your fraction</Table.Td><Table.Td>{g3(hp.heatPerWork)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>of which taken from the source, kW per kW of electricity</Table.Td><Table.Td>{g3(hp.coldPerWork)}</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      )}
    </Box>
  );
}

// ---- chapter 3 ---------------------------------------------------------------

interface Rung { name: string; tC: number | null; basis: string; below: boolean }

function LadderCard(): JSX.Element {
  const [t0C, setT0C] = useState(25);
  const [pLp, setPLp] = useState(3);
  const [pMp, setPMp] = useState(10);
  const [pHp, setPHp] = useState(40);
  const [oilC, setOilC] = useState(300);
  const [fireC, setFireC] = useState(600);
  const [r1, setR1] = useState(-20);
  const [r2, setR2] = useState(-60);
  const T0 = t0C + KELVIN;
  const sat = (bar: number): number | null => {
    const t = tsatWater(bar * 1e5);
    return t === null ? null : t - KELVIN;
  };
  const rungs: Rung[] = [
    { name: "LP steam", tC: sat(pLp), basis: "computed: saturation at your pressure", below: false },
    { name: "MP steam", tC: sat(pMp), basis: "computed: saturation at your pressure", below: false },
    { name: "HP steam", tC: sat(pHp), basis: "computed: saturation at your pressure", below: false },
    { name: "thermal oil", tC: oilC, basis: "your input", below: false },
    { name: "fired heater", tC: fireC, basis: "your input", below: false },
    { name: "refrigeration level 1", tC: r1, basis: "your input", below: true },
    { name: "refrigeration level 2", tC: r2, basis: "your input", below: true },
  ];
  // Exergy per kW of heat (hot rungs) or work per kW of cold (cold rungs).
  const worth = (r: Rung): number | null => {
    if (r.tC === null) return null;
    const T = r.tC + KELVIN;
    return r.below ? (T0 - T) / T : carnotFactor(T, T0);
  };
  return (
    <Box p="sm" style={BOX}>
      <Title order={5}>The ladder, ranked by distance from ambient</Title>
      <OriginMark of={["page", "assumption"]} note="steam temperatures are the page's inversion of the Wagner (IAPWS SR1-86) vapour-pressure equation of the engine's water record; every other rung, and the ambient, is your input; the worth is relative exergy, never money" />
      <Box mt={8} style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
        <Num id="ladder-T0" label="ambient T0, °C" value={t0C} min={-20} max={45} step={1} onChange={setT0C} />
        <Num id="ladder-pLp" label="LP steam, bar" value={pLp} min={1} max={8} step={0.5} onChange={setPLp} />
        <Num id="ladder-pMp" label="MP steam, bar" value={pMp} min={8} max={25} step={1} onChange={setPMp} />
        <Num id="ladder-pHp" label="HP steam, bar" value={pHp} min={25} max={200} step={5} onChange={setPHp} />
        <Num id="ladder-oil" label="thermal oil, °C" value={oilC} min={150} max={400} step={10} onChange={setOilC} />
        <Num id="ladder-fire" label="fired heater, °C" value={fireC} min={300} max={1000} step={50} onChange={setFireC} />
        <Num id="ladder-r1" label="refrigeration 1, °C" value={r1} min={-40} max={10} step={5} onChange={setR1} />
        <Num id="ladder-r2" label="refrigeration 2, °C" value={r2} min={-100} max={-40} step={5} onChange={setR2} />
      </Box>
      <Box mt={8} style={SCROLL}>
        <Table withTableBorder fz="xs" w="auto">
          <Table.Thead><Table.Tr><Table.Th>rung</Table.Th><Table.Th>T, °C</Table.Th><Table.Th>kW of work-equivalent per kW of heat (hot) or cold (below ambient)</Table.Th><Table.Th>where the T comes from</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {rungs.map((r) => (
              <Table.Tr key={r.name}><Table.Td>{r.name}</Table.Td>
                <Table.Td>{r.tC === null ? "—" : g3(r.tC)}</Table.Td>
                <Table.Td>{worth(r) === null ? "—" : g3(worth(r) as number)}</Table.Td>
                <Table.Td>{r.basis}</Table.Td></Table.Tr>
            ))}
            <Table.Tr><Table.Td>cooling water or air</Table.Td><Table.Td>near {t0C}</Table.Td><Table.Td>about 0</Table.Td><Table.Td>by definition near ambient</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed" mt={4}>
        Which rung a duty should use is the question of {toolLink("pinch-composite", "Pinch composite curves")}.
      </Text>
    </Box>
  );
}

// ---- chapter 4 ---------------------------------------------------------------

export const DT_MIN_SWEEP: readonly number[] = [5, 10, 20, 30, 40];

function RecoveryCard(): JSX.Element {
  const [thIn, setThIn] = useState(180);
  const [thT, setThT] = useState(40);
  const [cph, setCph] = useState(10);
  const [tcIn, setTcIn] = useState(60);
  const [cpc, setCpc] = useState(10);
  const [u, setU] = useState(0.5);
  const [cwIn, setCwIn] = useState(25);
  const [dt, setDt] = useState(20);
  const run = (d: number) => exchanger({
    thIn: thIn + KELVIN, thTarget: thT + KELVIN, cph, tcIn: tcIn + KELVIN, cpc, dtMin: d, u,
  });
  const main = run(dt);
  return (
    <Box p="sm" style={BOX}>
      <Title order={5}>Area against utility as the minimum approach shrinks</Title>
      <OriginMark of={["page", "assumption"]} note="Q = U A LMTD and Q = CPmin (Th,in - Tc,in - dTmin), the page's arithmetic; every stream value and U are your inputs" />
      <Box mt={8} style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
        <Num id="rec-thIn" label="hot stream in, °C" value={thIn} min={80} max={500} step={10} onChange={setThIn} />
        <Num id="rec-thT" label="hot stream target, °C" value={thT} min={20} max={100} step={5} onChange={setThT} />
        <Num id="rec-cph" label="hot CP, kW/K" value={cph} min={1} max={100} step={1} onChange={setCph} />
        <Num id="rec-tcIn" label="cold stream in, °C" value={tcIn} min={20} max={150} step={5} onChange={setTcIn} />
        <Num id="rec-cpc" label="cold CP, kW/K" value={cpc} min={1} max={100} step={1} onChange={setCpc} />
        <Num id="rec-u" label="U, kW/(m2 K) (yours)" value={u} min={0.05} max={5} step={0.05} onChange={setU} />
        <Num id="rec-cw" label="cooling-water inlet, °C" value={cwIn} min={5} max={40} step={1} onChange={setCwIn} />
      </Box>
      <Box mt={8} style={{ maxWidth: 420 }}>
        <Text size="xs">minimum approach dT_min = {dt} K</Text>
        <Slider min={2} max={60} step={1} value={dt} onChange={setDt} label={null} data-knob="rec-dt" />
      </Box>
      <Box mt={8} style={SCROLL}>
        <Table withTableBorder fz="xs" w="auto">
          <Table.Thead><Table.Tr><Table.Th>dT_min, K</Table.Th><Table.Th>recovered, kW</Table.Th><Table.Th>left for cooling water, kW</Table.Th><Table.Th>LMTD, K</Table.Th><Table.Th>area, m2</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {[...DT_MIN_SWEEP, dt].map((d, i) => {
              const r = run(d);
              return (
                <Table.Tr key={i}><Table.Td>{d}{i === DT_MIN_SWEEP.length ? " (slider)" : ""}</Table.Td>
                  <Table.Td>{g3(r.qRecovered)}</Table.Td><Table.Td>{g3(r.qCooling)}</Table.Td>
                  <Table.Td>{g3(r.lmtd)}</Table.Td><Table.Td>{r.feasible ? g3(r.area) : "no recovery"}</Table.Td></Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Box>
      {thT < cwIn + dt && (
        <Alert color="yellow" variant="light" mt={8} p="xs">
          <Text size="xs">
            The target ({thT} °C) is below cooling-water inlet + dT_min ({cwIn + dt} °C): the last part
            of the cooling cannot be done even by cooling water at this approach.
          </Text>
        </Alert>
      )}
      {main.feasible && (
        <Text size="xs" c="dimmed" mt={4}>
          At the slider, the hot stream leaves the recovery exchanger at {g3(main.thOut - KELVIN)} °C and the
          cold stream at {g3(main.tcOut - KELVIN)} °C.  Heat below about cooling water + dT_min goes to cooling
          water or air; for low-grade heat the options are heat pumps (priced on the heat-pump card
          above), absorption chillers and organic Rankine cycles (these two named, not computed).
        </Text>
      )}
    </Box>
  );
}

// ---- chapter 5 ---------------------------------------------------------------

function SteamCard(): JSX.Element {
  const [pMPa, setPMPa] = useState(10);
  const [tSteamC, setTSteamC] = useState(540);
  const [tSinkC, setTSinkC] = useState(40);
  const crit = WATER_CRITICAL;
  const sup = pMPa * 1e6 > crit.P;
  const tsat = sup ? null : tsatWater(pMPa * 1e6);
  const eta = (tC: number): number => carnotFactor(tC + KELVIN, tSinkC + KELVIN);
  return (
    <Box p="sm" style={BOX}>
      <Title order={5}>Subcritical and supercritical steam</Title>
      <OriginMark of={["page", "assumption"]} note="the critical point and the saturation temperature are the Wagner (IAPWS) equation of the engine's water record; the steam and sink temperatures are your inputs; the Carnot limit is an upper bound, not a cycle efficiency" />
      <Box mt={8} style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
        <Num id="steam-p" label="boiler pressure, MPa" value={pMPa} min={0.1} max={35} step={0.5} onChange={setPMPa} />
        <Num id="steam-T" label="steam temperature, °C" value={tSteamC} min={200} max={700} step={10} onChange={setTSteamC} />
        <Num id="steam-sink" label="heat-rejection temperature, °C" value={tSinkC} min={15} max={60} step={1} onChange={setTSinkC} />
      </Box>
      <Table withTableBorder fz="xs" w="auto" mt={8}>
        <Table.Tbody>
          <Table.Tr><Table.Td>critical point of water</Table.Td><Table.Td>{g3(crit.T)} K, {g3(crit.P / 1e6)} MPa</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>at your pressure</Table.Td><Table.Td>{sup ? "supercritical: the water never boils, so a drum and its blowdown do not apply" : `subcritical: boils at ${g3((tsat ?? NaN) - KELVIN)} °C`}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Carnot limit at your steam temperature</Table.Td><Table.Td>{g3(eta(tSteamC))}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Carnot limit if the steam were 100 K hotter</Table.Td><Table.Td>{g3(eta(tSteamC + 100))}</Table.Td></Table.Tr>
        </Table.Tbody>
      </Table>
    </Box>
  );
}

export function UtilitiesHeatQualityTool(): JSX.Element {
  const doc: LessonDoc = {
    title: "Utilities and the quality of heat",
    lead: UTILITIES_LEAD,
    question: "I want to understand why utilities far from ambient temperature are expensive, "
      + "why heat at high temperature is worth more, how far it pays to recover heat from a hot "
      + "stream before handing it to cooling water, and how steam systems recover heat and why "
      + "they need ultra-pure water.",
    steps: UTILITIES_STEPS, quiz: UTILITIES_QUIZ, limits: UTILITIES_LIMITS,
    sections: {
      question: [{ kind: "step", n: 1 }, { kind: "bench", node: <CarnotCard /> }],
      try: [{ kind: "step", n: 2 }, { kind: "bench", node: <ColdCard /> },
        { kind: "bench", node: <RefrigerantCard /> }, { kind: "bench", node: <HeatPumpCard /> },
        { kind: "step", n: 3 }, { kind: "bench", node: <LadderCard /> }],
      see: [{ kind: "step", n: 4 }, { kind: "bench", node: <RecoveryCard /> }],
      why: [{ kind: "step", n: 5 }, { kind: "bench", node: <SteamCard /> }],
    },
  };
  return <LessonDocument tool="utilities-heat-quality" doc={doc} />;
}
