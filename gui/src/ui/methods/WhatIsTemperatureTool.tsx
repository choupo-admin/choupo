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

/*---------------------------------------------------------------------------*\
  Temperature, a handbook chapter (C535 rollout, step 6; form "handbook").
  The chapter's text is DATA in whatIsTemperatureLesson.ts; this file draws
  it: the thermal-contact figure and its controls first (nothing waits for an
  answer), then one section per quantity, the worked examples where their
  quantity is defined, the problems last.

  THE ENGINE RUNS NOTHING HERE.  No unit operation or property operation
  evaluates a thermometer, so every number on the page is the page's own
  closed-form arithmetic, drawn with its constants and marked as the page's
  (zero physics beyond the printed relations; the functions below are the one
  home of each).  What the engine does with a temperature is in the section
  "Temperature in the engine".

  Exports read by other files: T_SUBJECT_K (the thermometer deep dive uses
  it), the quiz and step lists (tests/lessonQuiz.test.ts), and the closed
  forms (tests/whatIsTemperatureTool.test.ts).
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Group, Stack, Table, Text, Title } from "@mantine/core";

import { Tex } from "./lessonStep.js";
import { KnobNumber } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import {
  TEMPERATURE_LIMITS, TEMPERATURE_OPENING, WHAT_IS_TEMPERATURE_QUIZ, WHAT_IS_TEMPERATURE_STEPS,
} from "./whatIsTemperatureLesson.js";

export { WHAT_IS_TEMPERATURE_QUIZ, WHAT_IS_TEMPERATURE_STEPS } from "./whatIsTemperatureLesson.js";

const INK = "var(--mantine-color-dimmed)";
const GRID = "var(--mantine-color-default-border)";
const ACCENT = "var(--mantine-primary-color-filled)";
const CARD = { border: `1px solid ${GRID}`, borderRadius: 6 } as const;

/** A variable or short relation in running prose, set as mathematics. */
function M({ t }: { t: string }): JSX.Element {
  return <Tex src={t} mode="inline" />;
}

/** The number written to three digits after the point in the section on
 *  reading and uncertainty.  Arbitrary; the thermometer deep dive uses it too. */
export const T_SUBJECT_K = 500.012;

/** The furnace reading of Example 4 [degC]; above the silver point, where the
 *  scale itself is defined by radiation. */
export const T_HOT_C = 1608.1;
export const T_HOT_K = T_HOT_C + 273.15;

/** Freezing point of silver [K]: the top of the range over which ITS-90 is
 *  defined by a contact instrument. */
export const T_SILVER_K = 1234.93;

/** Second radiation constant [um K], as the chapter uses it. */
export const C2_UM_K = 14388;

/** Offset of the Celsius scale [K], exact. */
export const T0_K = 273.15;

/** Specific heat capacity of liquid water the contact figure assumes [kJ/(kg K)]. */
export const CP_WATER = 4.18;

/** IEC 60751 coefficients of a platinum resistance thermometer, 0 to 850 degC. */
export const PT_R0 = 100;
export const PT_A = 3.9083e-3;
export const PT_B = -5.775e-7;
export const PT_T_MAX_C = 850;

/** Sensitivity of a narrow-band radiation thermometer to the emissivity it
 *  assumed, from Wien's approximation: dT/T = (lambda T / c2) (d eps / eps). */
export function emissivitySensitivity(lambda_um: number, T_K: number): number {
  return (lambda_um * T_K) / C2_UM_K;
}

/** What a relative emissivity error `relErr` costs, in kelvin, at `T_K`. */
export function emissivityBand_K(lambda_um: number, T_K: number, relErr: number): number {
  return emissivitySensitivity(lambda_um, T_K) * relErr * T_K;
}

/** Resistance of a Pt100 at t [degC], 0 to 850 degC [ohm]. */
export function pt100Resistance(t_C: number): number {
  return PT_R0 * (1 + PT_A * t_C + PT_B * t_C * t_C);
}

/** The inverse: t [degC] from R [ohm]; null outside 0 to 850 degC. */
export function pt100Temperature(R: number): number | null {
  const disc = PT_A * PT_A - 4 * PT_B * (1 - R / PT_R0);
  if (!(disc >= 0)) return null;
  const t = (-PT_A + Math.sqrt(disc)) / (2 * PT_B);
  return t >= 0 && t <= PT_T_MAX_C ? t : null;
}

/** Slope dR/dt of the calibration curve at t [ohm/K]. */
export function pt100Slope(t_C: number): number {
  return PT_R0 * (PT_A + 2 * PT_B * t_C);
}

/** The two bodies of the thermal-contact figure. */
export interface Contact { T1: number; T2: number; m1: number; m2: number }
/** Default: a cup and a tank of water [degC, kg]. */
export const DEFAULT_CONTACT: Contact = { T1: 80, T2: 30, m1: 0.25, m2: 100 };

/** Heat capacities [J/K] of the two bodies of water. */
export function contactCapacities(c: Contact): { C1: number; C2: number } {
  return { C1: c.m1 * CP_WATER * 1000, C2: c.m2 * CP_WATER * 1000 };
}

/** Common final temperature of the two bodies [same unit as T1, T2]. */
export function contactFinal(c: Contact): number {
  const { C1, C2 } = contactCapacities(c);
  return (C1 * c.T1 + C2 * c.T2) / (C1 + C2);
}

/** The two temperatures at theta = t/tau. */
export function contactAt(c: Contact, theta: number): { T1: number; T2: number } {
  const { C1, C2 } = contactCapacities(c);
  const Tf = contactFinal(c);
  const e = Math.exp(-theta) * (c.T1 - c.T2);
  return { T1: Tf + (C2 / (C1 + C2)) * e, T2: Tf - (C1 / (C1 + C2)) * e };
}

/** The instruments of a plant: measurand, signal, bridge. */
export const INSTRUMENTS: readonly {
  name: string; measurand: string; observe: string; bridge: string;
}[] = [
  {
    name: "Pt100", measurand: "temperature", observe: "electrical resistance",
    bridge: "an R(T) calibration, a fitted polynomial anchored at known points and valid over a "
      + "declared range",
  },
  {
    name: "thermocouple", measurand: "temperature", observe: "a small voltage",
    bridge: "the Seebeck relation, with a reference junction whose own temperature is known or "
      + "compensated",
  },
  {
    name: "pyrometer", measurand: "temperature", observe: "radiance",
    bridge: "Planck's law, with an assumed emissivity and the optics of the sight path",
  },
];

/** The chain, as data. */
export const CHAIN: readonly string[] = [
  "physical state",
  "thermodynamic temperature T",
  "practical scale and calibration",
  "sensor",
  "observed quantity (R, V, radiance)",
  "model, correlation or calibration",
  "displayed number",
  "reported value with its uncertainty",
];

/** What a reported temperature states. */
export const REPORT_ITEMS: readonly string[] = [
  "what was measured",
  "the instrument",
  "the scale",
  "the calibration",
  "the model",
  "the uncertainty",
  "the assumption of largest influence on the result",
];

const fx = (v: number | null | undefined, d: number): string =>
  v !== null && v !== undefined && Number.isFinite(v) ? v.toFixed(d) : "…";

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

// ---- the thermal-contact figure ---------------------------------------------

const W = 540, H = 300, PL = 54, PR = 16, PT = 14, PB = 40, THETA_MAX = 5;

/** T(theta) of the two bodies, drawn as SVG: the abscissa is t over the time constant. */
function ContactPlot({ c }: { c: Contact }): JSX.Element {
  const Tf = contactFinal(c);
  const lo = Math.min(c.T1, c.T2), hi = Math.max(c.T1, c.T2);
  const pad = Math.max(1, 0.1 * (hi - lo));
  // The label of the final temperature stands on the side of the line where the bodies depart from it less.
  const { C1, C2 } = contactCapacities(c);
  const labelBelow = (c.T1 >= c.T2 ? C2 : C1) > (c.T1 >= c.T2 ? C1 : C2);
  const y0 = lo - pad, y1 = hi + pad;
  const X = (th: number) => PL + (th / THETA_MAX) * (W - PL - PR);
  const Y = (T: number) => PT + (1 - (T - y0) / (y1 - y0)) * (H - PT - PB);
  const N = 120;
  const path = (key: "T1" | "T2"): string => Array.from({ length: N + 1 }, (_, i) => {
    const th = (i / N) * THETA_MAX;
    return `${i === 0 ? "M" : "L"}${X(th).toFixed(1)},${Y(contactAt(c, th)[key]).toFixed(1)}`;
  }).join("");
  const yTicks = Array.from({ length: 5 }, (_, i) => y0 + ((y1 - y0) * i) / 4);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" data-contact-plot=""
      aria-label="Temperatures of two bodies in thermal contact against time in units of the time constant"
      style={{ maxHeight: 340 }}>
      <rect x={PL} y={PT} width={W - PL - PR} height={H - PT - PB} fill="none" stroke={GRID} />
      {yTicks.map((v) => (
        <g key={v}>
          <line x1={PL} x2={W - PR} y1={Y(v)} y2={Y(v)} stroke={GRID} strokeDasharray="2 4" />
          <text x={PL - 6} y={Y(v) + 4} fontSize={11} textAnchor="end" fill="currentColor">{v.toFixed(1)}</text>
        </g>
      ))}
      {[0, 1, 2, 3, 4, 5].map((v) => (
        <text key={v} x={X(v)} y={H - PB + 16} fontSize={11} textAnchor="middle" fill="currentColor">{v}</text>
      ))}
      <text x={(PL + W - PR) / 2} y={H - 6} fontSize={12} textAnchor="middle" fill="currentColor">
        time over the time constant, t / τ
      </text>
      <text x={14} y={(PT + H - PB) / 2} fontSize={12} textAnchor="middle" fill="currentColor"
        transform={`rotate(-90 14 ${(PT + H - PB) / 2})`}>temperature, °C</text>
      <line x1={PL} x2={W - PR} y1={Y(Tf)} y2={Y(Tf)} stroke={INK} strokeDasharray="6 4" />
      <text x={W - PR - 4} y={Y(Tf) + (labelBelow ? 14 : -5)} fontSize={11} textAnchor="end" fill="currentColor">
        final temperature {Tf.toFixed(2)} °C
      </text>
      <path d={path("T1")} fill="none" stroke={ACCENT} strokeWidth={2} />
      <path d={path("T2")} fill="none" stroke="currentColor" strokeWidth={2} />
      <text x={PL + 8} y={Y(c.T1) + (c.T1 >= c.T2 ? 14 : -6)} fontSize={11} fill={ACCENT}>body 1</text>
      <text x={PL + 8} y={Y(c.T2) + (c.T2 > c.T1 ? 14 : -6)} fontSize={11} fill="currentColor">body 2</text>
    </svg>
  );
}

/** The figure and its controls: the first thing after the opening paragraph. */
function ContactBench({ c, set }: { c: Contact; set: (c: Contact) => void }): JSX.Element {
  const upd = (k: keyof Contact) => (v: number) => set({ ...c, [k]: v });
  return (
    <Box data-contact-bench="" style={{ display: "flex", flexWrap: "wrap", gap: 14, alignItems: "flex-start" }}>
      <Box style={{ flex: "1 1 360px", minWidth: 0 }}>
        <Text size="sm" data-chart-caption="">
          Two bodies of liquid water in thermal contact, isolated from their surroundings.
          Abscissa: time in units of the time constant τ.  Ordinate: temperature, °C.
        </Text>
        <ContactPlot c={c} />
        <OriginMark of={["page", "assumption"]}
          arithmetic="T_f = (C1·T1,0 + C2·T2,0)/(C1 + C2);  T1,2(θ) = T_f ± C2,1/(C1 + C2)·(T1,0 − T2,0)·e^(−θ)"
          note="the closed form of this section, evaluated on this page with the heat capacities of liquid water at constant specific heat" />
      </Box>
      <Stack gap={8} w={{ base: "100%", sm: 240 }} style={{ flexShrink: 0 }}>
        <KnobNumber label="body 1: initial temperature (°C)" value={c.T1} step={5} onChange={upd("T1")} />
        <KnobNumber label="body 1: mass of water (kg)" value={c.m1} min={0.001} step={0.05} decimals={3} onChange={upd("m1")} />
        <KnobNumber label="body 2: initial temperature (°C)" value={c.T2} step={5} onChange={upd("T2")} />
        <KnobNumber label="body 2: mass of water (kg)" value={c.m2} min={0.001} step={5} decimals={3} onChange={upd("m2")} />
        <OriginMark of="assumption" set={["the temperatures and masses of the two bodies"]} />
      </Stack>
    </Box>
  );
}

/** The three-way distinction, as three boxes. */
function ThreeThings(): JSX.Element {
  const cell = (head: string, sym: string, body: string) => (
    <Box key={head} px="sm" py={8} style={{ ...CARD, flex: "1 1 180px", minWidth: 170 }}>
      <Text size="xs" c={INK} fw={700}>{head}</Text>
      <Text size="lg" fw={700} mt={2}><M t={sym} /></Text>
      <Text size="xs" mt={4}>{body}</Text>
    </Box>
  );
  return (
    <Group gap={10} align="stretch" wrap="wrap" data-three-things="">
      {cell("quantity", "T", "The thermodynamic property of the system, present whether or not it is measured.")}
      {cell("unit", "\\mathrm{K}", "The unit of T, fixed since 2019 by declaring the Boltzmann constant exact; a convention.")}
      {cell("practical scale", "T_{90}", "ITS-90, the scale through which precision temperature measurements are realized and disseminated.")}
    </Group>
  );
}

function InstrumentTable(): JSX.Element {
  return (
    <Table.ScrollContainer minWidth={520}>
      <Table withTableBorder withColumnBorders fz="xs" data-instrument-table="">
        <Table.Thead><Table.Tr>
          <Table.Th>instrument</Table.Th><Table.Th>measurand</Table.Th>
          <Table.Th>observed signal</Table.Th><Table.Th>bridge to temperature</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {INSTRUMENTS.map((r) => (
            <Table.Tr key={r.name}>
              <Table.Td fw={700}>{r.name}</Table.Td><Table.Td>{r.measurand}</Table.Td>
              <Table.Td>{r.observe}</Table.Td><Table.Td>{r.bridge}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
}

function ChainFigure(): JSX.Element {
  return (
    <Box px="md" py={10} data-chain="" style={{ borderLeft: `3px solid ${ACCENT}` }}>
      {CHAIN.map((s, i) => (
        <Box key={s}>
          {i > 0 && <Text size="sm" ff="monospace" c={INK} style={{ lineHeight: 1.1 }}>{"   ↓"}</Text>}
          <Text size="sm" ff="monospace" fw={i === 0 || i === CHAIN.length - 1 ? 700 : 400}>{s}</Text>
        </Box>
      ))}
      <Text size="sm" mt={8}>A reported temperature states:</Text>
      {REPORT_ITEMS.map((q) => <Text key={q} size="sm" ff="monospace">• {q}</Text>)}
    </Box>
  );
}

function TraceabilityFigure(): JSX.Element {
  return (
    <Box px="sm" py={6} data-traceability="" style={{ borderLeft: `3px solid ${GRID}` }}>
      <Text size="sm" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>
        {"national standard\n → reference standard\n  → calibration laboratory\n   → plant instrument\n    → thermowell and installation\n     → transmitter\n      → displayed value"}
      </Text>
    </Box>
  );
}

// ---- the chapter --------------------------------------------------------------

export function WhatIsTemperatureTool(): JSX.Element {
  const [c, setC] = useState<Contact>(DEFAULT_CONTACT);
  const [R, setR] = useState(119.4);          // ohm
  const [uR, setUR] = useState(0.01);         // ohm
  const [lam, setLam] = useState(0.65);       // um
  const [Thot, setThot] = useState(T_HOT_C);  // degC
  const [relErr, setRelErr] = useState(10);   // %
  const num = (v: number, fallback: number) => (Number.isFinite(v) ? v : fallback);

  // Example 1: the contact figure's own numbers.
  const { C1, C2 } = contactCapacities(c);
  const Tf = contactFinal(c);
  const U1 = c.m1 * CP_WATER * c.T1, U2 = c.m2 * CP_WATER * c.T2;     // kJ, from water at 0 degC
  const Q1 = (C1 * (c.T1 - Tf)) / 1000;                                // kJ passed from body 1
  const exampleContact = (
    <Example n={1} title="Final temperature and heat exchanged by two bodies of water">
      <OriginMark of={["page", "assumption"]}
        arithmetic="T_f from the energy balance; U = m·c_p·t counted from liquid water at 0 °C; Q = C1·(T1,0 − T_f)"
        note="closed-form arithmetic of this chapter with c_p = 4.18 kJ/(kg·K), the controls of the figure above" />
      <Text size="sm">
        Body 1, {c.m1} kg of water at {c.T1} °C, is brought into contact with body 2, {c.m2} kg at {c.T2} °C.
        The heat capacities are C₁ = {fx(C1 / 1000, 3)} kJ/K and C₂ = {fx(C2 / 1000, 1)} kJ/K.  The energy
        balance gives T_f = ({fx(C1 / 1000, 3)} × {c.T1} + {fx(C2 / 1000, 1)} × {c.T2}) / ({fx((C1 + C2) / 1000, 3)})
        = {fx(Tf, 3)} °C.
      </Text>
      <Table.ScrollContainer minWidth={480}>
        <Table withTableBorder withColumnBorders fz="xs" data-two-bodies="">
          <Table.Thead><Table.Tr>
            <Table.Th>body</Table.Th><Table.Th>initial temperature, °C</Table.Th>
            <Table.Th>internal energy above water at 0 °C, kJ</Table.Th>
            <Table.Th>temperature change, K</Table.Th><Table.Th>heat received, kJ</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr><Table.Td>1</Table.Td><Table.Td>{c.T1}</Table.Td><Table.Td>{fx(U1, 1)}</Table.Td>
              <Table.Td>{fx(Tf - c.T1, 3)}</Table.Td><Table.Td>{fx(-Q1, 2)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>2</Table.Td><Table.Td>{c.T2}</Table.Td><Table.Td>{fx(U2, 1)}</Table.Td>
              <Table.Td>{fx(Tf - c.T2, 3)}</Table.Td><Table.Td>{fx(Q1, 2)}</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      <Text size="sm" data-contact-result="">
        {U2 > U1 && c.T1 > c.T2
          ? "Body 2 holds the larger internal energy and receives heat from body 1, which has the higher temperature.  "
          : U1 > U2 && c.T1 < c.T2
            ? "Body 1 holds the larger internal energy and receives heat from body 2, which has the higher temperature.  "
            : ""}
        The heats received are equal and opposite, and the larger body changes temperature the less.
      </Text>
    </Example>
  );

  // Example 2: Pt100.
  const tPt = pt100Temperature(R);
  const slope = tPt !== null ? pt100Slope(tPt) : null;
  const examplePt100 = (
    <Example n={2} title="Temperature from the resistance of a Pt100">
      <OriginMark of={["page", "reference", "assumption"]}
        arithmetic="t = (−A + √(A² − 4B(1 − R/R0)))/(2B), with R0 = 100 Ω, A = 3.9083e−3 1/°C, B = −5.775e−7 1/°C²; T = t + 273.15"
        note="the reading is an example value; the coefficients are those of IEC 60751; the arithmetic is written out here" />
      <KnobNumber label="resistance of the Pt100 (Ω)" value={R} min={100} max={390} step={0.1} decimals={3}
        onChange={(v) => setR(num(v, R))} />
      {tPt !== null ? (
        <Text size="sm" data-pt100-result="">
          A Pt100 in a thermowell reads R = {R} Ω.  Then R/R₀ = {fx(R / PT_R0, 5)}, the discriminant is
          A² − 4B(1 − R/R₀) = {fx((PT_A * PT_A - 4 * PT_B * (1 - R / PT_R0)) * 1e6, 4)}×10⁻⁶ and
          t = {fx(tPt, 2)} °C, that is T = {fx(tPt + T0_K, 2)} K.  The sensitivity of the sensor at this
          temperature is dR/dt = {fx(slope, 4)} Ω/K.  The value is the temperature of the sensing element, under the
          assumptions of the section.
        </Text>
      ) : (
        <Text size="sm" c="dimmed" data-pt100-result="">
          The relation of this example applies from 100 Ω (0 °C) to {fx(pt100Resistance(PT_T_MAX_C), 2)} Ω ({PT_T_MAX_C} °C).
        </Text>
      )}
    </Example>
  );

  // Example 3: uncertainty from the resistance term.
  const uT = slope !== null && slope > 0 ? uR / slope : null;
  const exampleUncertainty = (
    <Example n={3} title="Uncertainty of the temperature from the resistance measurement">
      <OriginMark of={["page", "assumption"]}
        arithmetic="u_T = u_R/(dR/dt);  U = k·u_T, k = 2"
        assumed="the standard uncertainty of the resistance measurement"
        note="one term of the budget only, for the resistance entered in Example 2" />
      <KnobNumber label="standard uncertainty of the resistance, u_R (Ω)" value={uR} min={0.0001} step={0.005} decimals={4}
        onChange={(v) => setUR(num(v, uR))} />
      {uT !== null && tPt !== null ? (
        <Text size="sm" data-uncertainty-result="">
          With u_R = {uR} Ω and dR/dt = {fx(slope, 4)} Ω/K, u_T = {fx(uT, 4)} K and the expanded uncertainty
          for k = 2 is U = {fx(2 * uT, 4)} K.  The reading is then stated as t = {fx(tPt, 2)} °C, U = {fx(2 * uT, 2)} K
          (k = 2), for this term alone.  The 0.001 K resolution of a display with three
          decimals is {fx((2 * uT) / 0.001, 0)} times finer than this U.
        </Text>
      ) : (
        <Text size="sm" c="dimmed" data-uncertainty-result="">
          The example needs a resistance inside the range of Example 2.
        </Text>
      )}
    </Example>
  );

  // Example 4: emissivity.
  const T_hot_K = Thot + T0_K;
  const sens = emissivitySensitivity(lam, T_hot_K);
  const band = emissivityBand_K(lam, T_hot_K, relErr / 100);
  const exampleEmissivity = (
    <Example n={4} title="Temperature error from an assumed emissivity">
      <OriginMark of={["page", "assumption"]}
        arithmetic="|ΔT| = (λT/c2)·(|Δε|/ε)·T, with c2 = 14388 µm·K"
        assumed="the wavelength, the furnace temperature and the relative emissivity error"
        note="Wien's approximation evaluated on this page; radiation thermometry lies outside the engine's operations" />
      <Group gap={8} wrap="wrap" align="flex-end">
        <KnobNumber label="reading (°C)" value={Thot} step={50} onChange={(v) => setThot(num(v, Thot))} />
        <KnobNumber label="wavelength λ (µm)" value={lam} min={0.1} step={0.05} decimals={3} onChange={(v) => setLam(num(v, lam))} />
        <KnobNumber label="relative error of ε (%)" value={relErr} min={0} step={1} onChange={(v) => setRelErr(num(v, relErr))} />
      </Group>
      <Text size="sm" data-emissivity-result="">
        A furnace reading of {Thot} °C is {fx(T_hot_K, 2)} K{T_hot_K > T_SILVER_K ? ", above the silver point" : ""}.
        At λ = {lam} µm with c₂ = {C2_UM_K} µm·K the sensitivity factor λT/c₂ is {fx(sens, 3)}, so a
        relative error of {relErr} % in the assumed emissivity moves the inferred temperature by
        about {fx(band, 0)} K.  The display of such an instrument prints a tenth of a degree.
        The band is conditional on its assumptions, wavelength, target and the size of the
        emissivity error: a worked example, not a verdict on every pyrometer.
      </Text>
    </Example>
  );

  // ---- the sections ---------------------------------------------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const title = (n: number): string => WHAT_IS_TEMPERATURE_STEPS.find((s) => s.n === n)!.title;
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: title(n), pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    { id: "contact", title: title(1),
      pieces: [bench(<ContactBench c={c} set={setC} />), { kind: "step", n: 1 }, bench(exampleContact)] },
    section("definition", 2),
    section("scales", 3, bench(<ThreeThings />)),
    section("engine", 4),
    section("signal", 5, bench(<InstrumentTable />), bench(examplePt100)),
    section("uncertainty", 6, bench(exampleUncertainty)),
    section("chain", 7, bench(<ChainFigure />)),
    section("radiation", 8, bench(exampleEmissivity)),
    section("traceability", 9, bench(<TraceabilityFigure />)),
  ];

  const d0 = DEFAULT_CONTACT;
  const doc: LessonDoc = {
    form: "handbook",
    title: "Temperature",
    question: TEMPERATURE_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {d0.m1} kg of water at {d0.T1} °C in contact with {d0.m2} kg at {d0.T2} °C: final
          temperature {fx(contactFinal(d0), 2)} °C.
        </Text>
        <OriginMark of={["page", "assumption"]} arithmetic="T_f = (C1·T1,0 + C2·T2,0)/(C1 + C2), c_p = 4.18 kJ/(kg·K)" />
      </Group>
    ),
    steps: WHAT_IS_TEMPERATURE_STEPS,
    quiz: WHAT_IS_TEMPERATURE_QUIZ,
    limits: TEMPERATURE_LIMITS,
    blocks,
  };
  return <LessonDocument tool="what-is-temperature" doc={doc} />;
}

export default WhatIsTemperatureTool;
