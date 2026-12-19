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
  "Entropy" -- a handbook chapter with a live engine (C535, rollout of the
  older pages, 2026-12-06; docs/design/c535-handbook-chapter.md).

  The chapter is the entropy balance (variation, transfer, generation), the
  thermodynamic definition and the third-law datum, and then the entropy
  value of a simulator as a sum of named lines, each read from the engine:
  the entropy01_air_ledger witness runs in the browser at the temperature
  and pressure set in the first figure, and the chapter re-adds the lines
  the explainProperty operation publishes.  Two fixed runs of the same case
  (400 K at 2 bar and at 20 bar) serve Examples 3 and 5; the compressor of
  Example 6 is a recorded run of compressor01_air.  Arithmetic done on the
  chapter itself is the two blocks of Example 1 and the closed forms of the
  mixing control, marked as the chapter's.

  Notation, stated in the chapter: s is a molar entropy, J/(mol K); S the
  entropy of a whole system, J/K.  The engine's labels S_ig, S_R and S_real
  are molar values.

  Removed in the conversion: the opening address to the reader, the three
  lettered parts, the "Check yourself" boxes (their questions are the
  Problems), the closing aphorism and the status paragraph on exergy.  The
  exergy of a stream is the subject of the chapter on exergy.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Alert, Box, Group, Loader, Slider, Stack, Text, Title }
  from "@mantine/core";

import { useMethodRun, type DictOverride } from "../../case/methodRun.js";
import { Tex } from "./lessonStep.js";
import { OriginMark } from "./origin.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import {
  LessonDocument, type LessonBlock, type LessonDoc, type Piece,
} from "./lessonDocument.js";
import type { LessonLimit } from "./lessonStep.js";
import { MACHINE as EXERGY_MACHINE } from "./WhatIsExergyTool.js";

const INK = "var(--mantine-color-dimmed)";
const GRID = "var(--mantine-color-default-border)";
const BOX = { border: `1px solid ${GRID}`, borderRadius: 6 } as const;

/** The engine's own gas constant, to the digit (src/core/Constants.H:47). */
export const R_GAS = 8.314462618;

/** The witness the chapter runs: the entropy ledger case. */
export const ENTROPY_WITNESS = "props/molecular/entropy01_air_ledger";
const WITNESS_SHORT = "entropy01_air_ledger";

/** The witness state, mirrored from the case dict (T in K, P in Pa). */
export const WITNESS_T_K = 400;
export const WITNESS_P_PA = 2.0e5;
export const WITNESS_Y = { N2: 0.79, O2: 0.21 } as const;

/** The controls' start, and their ranges as the sliders are coded below:
 *  temperature inside the 250-1500 K window of the N2 and O2 ideal-gas
 *  heat-capacity records, pressure where the SRK package treats air as one
 *  gas phase. */
export const STATE_DEFAULT = { T_K: 400, P_bar: 2 } as const;
export const STATE_RANGE = { T_K: [250, 600], P_bar: [0.5, 20] } as const;
/** Examples 3 and 5: the same gas at 400 K and two pressures. */
export const LOW_STATE = { T_K: 400, P_bar: 2 } as const;
export const HIGH_STATE = { T_K: 400, P_bar: 20 } as const;

/** The overrides that move the state of EVERY operation of the witness that
 *  names one: the point (`ledger`), the two explanations (`explainS`,
 *  `explainH`).  `T` and `P` open a line in each of those three states
 *  (occurrences 1 to 3); the scans declare theirs inside a one-line `state`
 *  and keep the case's own. */
export function stateOverrides(T_K: number, P_bar: number): DictOverride[] {
  const out: DictOverride[] = [];
  for (const occurrence of [1, 2, 3]) {
    out.push({ file: "system/propsDict", key: "T", value: T_K, unit: "K", occurrence });
    out.push({ file: "system/propsDict", key: "P", value: P_bar, unit: "bar", occurrence });
  }
  return out;
}

/** Ideal mixing line: -R sum y ln y [J/(mol K)].  The formula the engine
 *  writes once in ThermoPackage.cpp (guarded y > 1e-30). */
export function mixingLine(y: readonly number[]): number {
  let s = 0;
  for (const yi of y) if (yi > 1e-30) s -= R_GAS * yi * Math.log(yi);
  return s;
}

/** Pressure line: -R ln(P/P0), P0 = 1 bar (the JANAF convention). */
export function pressureLine(P_Pa: number): number {
  return -R_GAS * Math.log(P_Pa / 1.0e5);
}

/** Minimum work to separate one mole of an ideal-gas mixture completely into
 *  its pure components, feed and products at the same T and P, heat exchanged
 *  reversibly with surroundings at that T: w = T times the mixing line
 *  [J/mol] (the enthalpy of mixing is zero, so the reversible work is the
 *  magnitude of the Gibbs energy of mixing). */
export function minSeparationWork(T_K: number, y: readonly number[]): number {
  return T_K * mixingLine(y);
}

/** Example 1: two blocks of equal, constant heat capacity C [kJ/K], isolated
 *  together and brought to one temperature.  T_f is the mean, each block's
 *  change is C ln(T_f/T0), and the isolated pair's total IS the generation. */
export interface TwoBlocks {
  Tf: number;       // shared final temperature [K]
  Q: number;        // heat that crossed from hot to cold [kJ]
  dS_hot: number;   // [kJ/K], negative
  dS_cold: number;  // [kJ/K], positive
  S_gen: number;    // their sum [kJ/K], at least zero
}
export function twoBlocks(C: number, T_hot: number, T_cold: number): TwoBlocks {
  const Tf = 0.5 * (T_hot + T_cold);
  const dS_hot = C * Math.log(Tf / T_hot);
  const dS_cold = C * Math.log(Tf / T_cold);
  return { Tf, Q: C * (T_hot - Tf), dS_hot, dS_cold, S_gen: dS_hot + dS_cold };
}
export const BLOCKS = { C_kJ_K: 1.0, T_hot_K: 400, T_cold_K: 300 } as const;

/** The ledger of one state, read from the diagnostics of the explainProperty
 *  operation (S property): the three ideal-gas lines, the engine's assembled
 *  S_ig, the residual and the total.  The chapter adds the three lines. */
export interface Ledger {
  s298_N2: number; s298_O2: number;
  dsCp_N2: number; dsCp_O2: number;
  s_N2: number; s_O2: number;
  pure: number; mixing: number; pressure: number;
  rebuilt: number;
  S_ig: number; S_R: number; S_real: number;
  gap: number;       // |rebuilt - S_ig|
}
export function rebuildLedger(
  d: { [k: string]: number } | undefined,
): Ledger | null {
  if (!d) return null;
  const need = ["s_ig_N2", "s_ig_O2", "S_ig", "S_R", "S_real", "pure_line",
    "mixing_line", "pressure_line", "s298_N2", "s298_O2", "dsCp_N2", "dsCp_O2"];
  for (const k of need) if (!(k in d)) return null;
  const pure = d["pure_line"]!, mixing = d["mixing_line"]!, pressure = d["pressure_line"]!;
  const rebuilt = pure + mixing + pressure;
  return {
    s298_N2: d["s298_N2"]!, s298_O2: d["s298_O2"]!,
    dsCp_N2: d["dsCp_N2"]!, dsCp_O2: d["dsCp_O2"]!,
    s_N2: d["s_ig_N2"]!, s_O2: d["s_ig_O2"]!,
    pure, mixing, pressure, rebuilt,
    S_ig: d["S_ig"]!, S_R: d["S_R"]!, S_real: d["S_real"]!,
    gap: Math.abs(rebuilt - d["S_ig"]!),
  };
}

/** The recorded compressor of Example 6: dS_gen of compressor01_air, the
 *  KPI of its golden row.  ONE home for the number: the exergy chapter's
 *  MACHINE, whose literal check_lesson_typed_numbers holds to the row
 *  `kpi compressor01 dS_gen`.  A recorded run of the case. */
export const MACHINE = {
  case: EXERGY_MACHINE.case_,
  engineCommit: "cbcf72705d",
  dS_gen: EXERGY_MACHINE.dS_gen,
  feed_mol_s: 1,
  eta_isentropic: 0.75,
} as const;

/** The surfaces of the engine behind the ledger, each with the statement it
 *  carries and the ONE place that computes it.  `line` and `note` carry their
 *  mathematics between `$` marks (KaTeX). */
export const LEDGER_META = [
  {
    name: "the datum",
    line: "s^\\circ_{298}",
    question: "Origin of the scale",
    cite: "data/standards/components/<name>.dat · standardThermochemistry",
    note: "Absolute third-law molar entropy at 298.15 K and 1 bar (JANAF), "
      + "anchored at the third law's own zero, where the enthalpy datum's "
      + "zero is the elements convention.",
  },
  {
    name: "temperature",
    line: "\\int_{298.15}^{T} \\frac{c_p}{T}\\,\\mathrm{d}T",
    question: "Heating from 298.15 K to T",
    cite: "src/thermo/Component.cpp · Component::s_formation",
    note: "Closed form per $c_p$ model; phase crossings are explicit legs "
      + "between the 298 K standard states, which are in equilibrium with "
      + "each other only at a saturation point, so the vaporisation leg keeps "
      + "its Gibbs term, "
      + "$\\Delta s = (\\Delta h_{\\mathrm{vap}} - \\Delta g)/(298.15\\ "
      + "\\mathrm{K})$.  On the saturation curve, where $\\Delta g = 0$, "
      + "this reduces to $\\Delta h_{\\mathrm{vap}}/T$.",
  },
  {
    name: "mixing",
    line: "-R\\sum_i y_i \\ln y_i",
    question: "Ideal mixing of the components",
    cite: "src/thermo/ThermoPackage.cpp · ThermoPackage::S_ig",
    note: "Written explicitly in two places: the assembly (ThermoPackage.cpp) "
      + "and the audit that re-adds it (ExplainProperty.cpp, the operation "
      + "this chapter's witness runs).  Elsewhere it appears inside the "
      + "$\\ln y_i$ of a chemical potential.",
  },
  {
    name: "pressure",
    line: "-R\\ln(P/P^\\circ)",
    question: "Compression from 1 bar to P",
    cite: "src/thermo/ThermoPackage.cpp · ThermoPackage::S_ig",
    note: "$P^\\circ = 1\\ \\mathrm{bar}$, the convention on which the "
      + "$s^\\circ_{298}$ values are tabulated.",
  },
  {
    name: "model",
    line: "s^{\\mathrm{R}}(T, P, y)",
    question: "Departure of the real gas from the ideal one",
    cite: "src/thermo/equationOfState/CubicEoS.cpp · CubicEoS::S_residualAt (SRK and PR; S_residual and S_residualLiquid call it)",
    note: "SRK (Sandler eq. 6.4-31), PR or PC-SAFT.  A pureFluids{} IF97 "
      + "route replaces this whole ledger by its fundamental equation, and "
      + "explainProperty stops on such a state by name instead of "
      + "mislabelling the derivation.  Each residual is the departure at the "
      + "same $(T, P)$ as the ideal-gas lines, which is what lets the lines "
      + "be added: PC-SAFT computes its residual at $(T, \\rho)$ and converts "
      + "it with $+R\\ln Z$ ($P = Z\\rho R T$), a term omitted until "
      + "2026-10-25 (docs/design/entropy-glass-box-trace.md §6); "
      + "check_departure_convention holds all three equations of state to "
      + "$(\\partial H^{\\mathrm{R}}/\\partial T)_P = T(\\partial s^{\\mathrm{R}}/\\partial T)_P$ and "
      + "$(\\partial G^{\\mathrm{R}}/\\partial P)_T = v - RT/P$.",
  },
] as const;

/** What an entropy value is reported with. */
export const REPORT_ITEMS = [
  "Whether it is a molar entropy $s$ or the entropy $S$ of a whole system, "
    + "and whether it is a value, a change or a generation.",
  "The datum it starts from: the measured $s^\\circ_{298}$, or a model's own "
    + "zero.",
  "The lines of the ledger it contains: temperature, pressure (at which "
    + "reference pressure $P^\\circ$), mixing, residual.",
  "The model that supplied the residual line, and the pressure above which "
    + "that line is no longer small.",
  "For a difference of two states: the lines that cancel, and whether the "
    + "difference is a transfer across a boundary or a generation inside "
    + "it.",
] as const;

// ---- visual pieces ----------------------------------------------------------

function M({ t }: { t: string }): JSX.Element {
  return <Tex src={t} mode="inline" />;
}

/** Prose with its mathematics between `$` marks, for text that lives in data. */
function Md({ s }: { s: string }): JSX.Element {
  return (
    <>
      {s.split("$").map((part, i) => (i % 2 === 1
        ? <Tex key={i} src={part} mode="inline" />
        : <span key={i}>{part}</span>))}
    </>
  );
}

function Para({ children }: { children: ReactNode }): JSX.Element {
  return <Text size="sm">{children}</Text>;
}

function Mono({ children }: { children: ReactNode }): JSX.Element {
  return <Text span ff="monospace">{children}</Text>;
}

/** A worked example, where its quantity is defined. */
function Example({ n, title, children }: {
  n: number; title: string; children: ReactNode;
}): JSX.Element {
  return (
    <Box px="sm" py={8} data-example={n} style={BOX}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

interface RunLike {
  result: { operationResults?: readonly { name: string; diagnostics?: { [k: string]: number } }[] } | null;
  err: string | null; busy: boolean;
}

/** The operation that publishes the ledger lines, found by what it publishes
 *  (`pure_line`), never by its name: a case author may rename an operation. */
function ledgerOf(run: RunLike): Ledger | null {
  const led = run.result?.operationResults?.find(
    (o) => o.diagnostics && "pure_line" in o.diagnostics);
  return rebuildLedger(led?.diagnostics);
}

const f2 = (v: number): string => `${v >= 0 ? "+" : ""}${v.toFixed(2)}`;
const f4 = (v: number): string => `${v >= 0 ? "+" : ""}${v.toFixed(4)}`;

function BlocksTable(): JSX.Element {
  const b = twoBlocks(BLOCKS.C_kJ_K, BLOCKS.T_hot_K, BLOCKS.T_cold_K);
  const row = (label: ReactNode, v: number, accent?: boolean) => (
    <Group justify="space-between" px="sm" py={4}
      style={{ borderBottom: `1px solid ${GRID}` }}>
      <Text size="sm" fw={accent ? 700 : 400}>{label}</Text>
      <Text size="sm" ff="monospace" fw={accent ? 700 : 400}>
        {v >= 0 ? "+" : ""}{v.toFixed(4)} kJ/K
      </Text>
    </Group>
  );
  return (
    <Box my={4} style={BOX}>
      <Box px="sm" pt={6}>
        <OriginMark of={["page", "assumption"]}
          note="two blocks of declared heat capacity and temperature, worked in this chapter"
          arithmetic="C ln(Tf/T0) for each block, with Tf the mean of the two temperatures" />
      </Box>
      <Group justify="space-between" px="sm" py={6}
        style={{ borderBottom: `2px solid ${GRID}` }}>
        <Text size="xs" c={INK} fw={700}>
          Two blocks, {b.Q.toFixed(0)} kJ of heat crossing, final {b.Tf.toFixed(0)} K
        </Text>
      </Group>
      {row(<>hot block, <M t="\Delta S_{\mathrm{hot}} = C\ln(350/400)" /></>, b.dS_hot)}
      {row(<>cold block, <M t="\Delta S_{\mathrm{cold}} = C\ln(350/300)" /></>, b.dS_cold)}
      {row(<>isolated pair, <M t="\Delta S_{\mathrm{total}} = S_{\mathrm{gen}}" /></>, b.S_gen, true)}
    </Box>
  );
}

/** The chapter's first object: the ledger of one gas state, from the engine,
 *  with the state's temperature and pressure as controls. */
function LedgerFigure({ run, lg, T, P, onT, onP }: {
  run: RunLike; lg: Ledger | null; T: number; P: number;
  onT: (v: number) => void; onP: (v: number) => void;
}): JSX.Element {
  const [tDraft, setTDraft] = useState<number>(T);
  const [pDraft, setPDraft] = useState<number>(P);
  const row = (label: ReactNode, v: number, accent?: boolean) => (
    <Group justify="space-between" px="sm" py={4}
      style={{ borderBottom: `1px solid ${GRID}` }}>
      <Text size="sm" fw={accent ? 700 : 400}>{label}</Text>
      <Text size="sm" ff="monospace" fw={accent ? 700 : 400}>{f4(v)}</Text>
    </Group>
  );
  return (
    <Box data-entropy-table="" style={BOX}>
      <Box px="sm" pt={6}>
        <OriginMark of={["engine", "page", "assumption"]}
          note="each line is the engine's, from the witness run in this browser at the temperature and pressure set here; the re-addition is the chapter's"
          run={{ mode: "live", case: WITNESS_SHORT, responds: ["gas temperature", "gas pressure"], busy: run.busy }}
          arithmetic="pure line + mixing line + pressure line, from the three lines the engine publishes"
          set={["gas temperature", "gas pressure"]} />
      </Box>
      <Group justify="space-between" px="sm" py={6}
        style={{ borderBottom: `2px solid ${GRID}` }}>
        <Text size="xs" c={INK} fw={700}>
          Molar entropy of a gas of 79/21 N₂/O₂ (mole), SRK  [J/(mol·K)]
        </Text>
        <Text size="xs" c={INK}>reference pressure <M t="P^\circ" /> = 1 bar</Text>
      </Group>
      <Group px="sm" py={6} gap="lg" grow align="flex-start"
        style={{ borderBottom: `1px solid ${GRID}` }}>
        <Box>
          <Text size="sm">gas temperature <M t="T" /> = <Mono>{tDraft.toFixed(0)} K</Mono></Text>
          <Slider min={250} max={600} step={5} value={tDraft}
            onChange={setTDraft} onChangeEnd={onT} label={null} my={4}
            aria-label="gas temperature, K" />
        </Box>
        <Box>
          <Text size="sm">gas pressure <M t="P" /> = <Mono>{pDraft.toFixed(1)} bar</Mono></Text>
          <Slider min={0.5} max={20} step={0.5} value={pDraft}
            onChange={setPDraft} onChangeEnd={onP} label={null} my={4}
            aria-label="gas pressure, bar" />
        </Box>
      </Group>
      {run.busy && !lg && (
        <Group gap={8} px="sm" py={6}><Loader size="xs" />
          <Text size="sm" c="dimmed">the engine is evaluating the state</Text></Group>
      )}
      {run.err && (
        <Alert color="yellow" m={8}>
          The engine did not run here ({run.err}); the figure needs the WASM
          build.  The case is tutorials/{ENTROPY_WITNESS}.
        </Alert>
      )}
      {!lg && !run.err && !run.busy && (
        <Alert color="orange" m={8} title="No ledger published">
          The run ended, and no operation of it published the pure, mixing and
          pressure lines this figure is built from.  The defect is in
          tutorials/{ENTROPY_WITNESS} or in the explainProperty operation.
        </Alert>
      )}
      {lg && (
        <>
          {row(<>pure-component line <M t="\sum_i y_i\, s^\circ_i(T)" /></>, lg.pure)}
          {row(<>mixing line <M t="-R\sum_i y_i \ln y_i" /></>, lg.mixing)}
          {row(<>pressure line <M t="-R\ln(P/P^\circ)" /></>, lg.pressure)}
          {row(<>sum of the three lines, re-added in this chapter</>, lg.rebuilt, true)}
          {row(<>the engine’s <M t="s^{\mathrm{ig}}" /> (<Mono>S_ig</Mono>)</>, lg.S_ig, true)}
          {row(<>model line <M t="s^{\mathrm{R}}" /> (<Mono>S_residual</Mono>, SRK)</>, lg.S_R)}
          {row(<>the engine’s <M t="s" /> (<Mono>S_real</Mono>)</>, lg.S_real, true)}
        </>
      )}
      <Text size="xs" c={INK} px="sm" py={6}>
        {lg && <>The re-added sum and the engine’s <M t="s^{\mathrm{ig}}" />{" "}
        agree to {lg.gap.toExponential(1)} J/(mol·K) at the published
        precision: an arithmetic consistency check on the assembly, not a
        validation of the data behind <M t="s^\circ_{298}" /> and{" "}
        <M t="c_p" />. </>}
        Controls: 250 to 600 K (inside the 250 to 1500 K window of the
        ideal-gas heat-capacity records of both components) and 0.5 to 20 bar
        (one gas phase).
      </Text>
    </Box>
  );
}

/** Example 4's control: the composition, the temperature fixed. */
function MixingKnob({ T }: { T: number }) {
  const [yN2, setYN2] = useState<number>(WITNESS_Y.N2);
  const y = [yN2, 1 - yN2];
  return (
    <Box px="sm" py={8} style={BOX}>
      <OriginMark of={["page", "assumption"]}
        note="the mixing line and the work of separation at the composition set here, in this chapter"
        arithmetic="-R sum y ln y, and T times it, with T the temperature of the figure"
        set={["mole fraction of nitrogen"]} />
      <Text size="sm" mt={4}>
        <M t="y_{\mathrm{N_2}}" /> = <Mono>{yN2.toFixed(2)}</Mono>
      </Text>
      <Slider min={0.01} max={0.99} step={0.01} value={yN2}
        onChange={setYN2} label={null} my={6}
        aria-label="mole fraction of nitrogen" />
      <Text size="sm">
        <M t="\Delta s_{\mathrm{mix}} = -R\sum_i y_i \ln y_i" /> ={" "}
        <Mono>{mixingLine(y).toFixed(3)}</Mono> J/(mol·K)
      </Text>
      <Text size="sm">
        <M t="w_{\min} = T\,\Delta s_{\mathrm{mix}}" /> at <Mono>{T.toFixed(0)} K</Mono> ={" "}
        <Mono>{minSeparationWork(T, y).toFixed(1)}</Mono> J/mol
      </Text>
      <Text size="xs" c={INK} mt={4}>
        The maximum is at <M t="y = 1/2" />, where{" "}
        <M t="\Delta s_{\mathrm{mix}} = R\ln 2" />; it is zero at either pure
        end.
      </Text>
    </Box>
  );
}

// ---- the chapter ------------------------------------------------------------

/** The chapter's sections, as the problems point back to them (by title). */
export const WHAT_IS_ENTROPY_STEPS: readonly { n: number; title: string }[] = [
  { n: 1, title: "Entropy balance" },
  { n: 2, title: "Definition and third-law datum" },
  { n: 3, title: "Entropy of an ideal-gas mixture" },
  { n: 4, title: "Mixing and the work of separation" },
  { n: 5, title: "Residual entropy of a real gas" },
  { n: 6, title: "Entropy generation in machines" },
  { n: 7, title: "Reporting an entropy value" },
];
const titleOf = (n: number): string => WHAT_IS_ENTROPY_STEPS.find((s) => s.n === n)!.title;

export const WHAT_IS_ENTROPY_QUIZ: readonly QuizQuestion[] = [
  {
    id: "cooled-gas", steps: [1],
    q: "A gas is cooled in a heat exchanger and its entropy falls.  Does "
      + "that contradict the second law?",
    options: [
      "Yes, because entropy can never decrease",
      "Yes, unless the exchanger is perfectly insulated",
      "No: entropy left with the heat and entered the coolant, and the "
        + "second law concerns generation and isolated wholes",
      "No, but only because the process is reversible",
    ],
    correct: 2,
    hint: "Identify which of the three terms of the balance can be negative.",
    hintStep: 1,
    feedback: "The entropy of a system rises or falls because entropy "
      + "crosses its boundary with heat or matter.  Only the generation "
      + "cannot be negative, and only in an isolated whole does the total "
      + "entropy not decrease.",
  },
  {
    id: "work-no-entropy", steps: [1, 6],
    q: "An adiabatic turbine delivers shaft work.  How can the entropy of "
      + "the stream change from inlet to outlet?",
    options: [
      "It falls, because the work carries entropy away",
      "It is carried away by the heat that the work replaces",
      "It cannot change, because the process is adiabatic",
      "It cannot fall: it rises by generation, or stays equal in the reversible limit, because work carries no entropy",
    ],
    correct: 3,
    hint: "Write the steady balance with no heat term and no entropy carried by work.",
    hintStep: 1,
    feedback: "Work carries no entropy, and with no heat term the balance "
      + "reduces to s_out - s_in = S_gen per mole, which is never negative (zero for a "
      + "reversible turbine, which still delivers work).  The entropy rise of the stream is the generation.",
  },
  {
    id: "two-blocks", steps: [1],
    q: "Two blocks at 400 K and 300 K are put in contact and insulated.  "
      + "Where is the entropy generated?",
    options: [
      "In the hot block, which loses entropy",
      "At the contact, where heat crosses a finite temperature difference "
        + "(blocks taken internally isothermal, the thermal resistance concentrated at the interface); "
        + "the generation shrinks as the difference shrinks",
      "In the cold block, which gains entropy",
      "Nowhere: the total is conserved because energy is",
    ],
    correct: 1,
    hint: "Compare the entropy lost by the hot block with the entropy gained by the cold one.",
    hintStep: 1,
    feedback: "The cold block gains more entropy than the hot one loses "
      + "because the same heat arrives at a lower temperature.  The excess "
      + "is generation, and it vanishes only in the reversible limit.  (With temperature gradients inside "
      + "the blocks, generation is also spread through them, k|grad T|^2 / T^2 per unit volume.)",
  },
  {
    id: "irreversible-path", steps: [2],
    q: "How is the entropy change of an irreversible process between two "
      + "end states computed?",
    options: [
      "Divide the heat of the actual path by the temperature",
      "Integrate the heat of a reversible path divided by the temperature, delta Q_rev / T with T in kelvin, between "
        + "the same two equilibrium states, because entropy is a property of the state",
      "It cannot be computed without knowing the entropy generated",
      "Use the entropy of the final state only",
    ],
    correct: 1,
    hint: "Decide what the integral of the heat over T along the actual path represents.",
    hintStep: 2,
    feedback: "The change is the same whatever happened between the end "
      + "states.  The heat of the actual path divided by T gives only the "
      + "transfer and omits the generation (for 1 kJ received reversibly and isothermally at 300 K the change is 3.33 J/K, not 1000 J).",
  },
];

export const WHAT_IS_ENTROPY_LIMITS: readonly LessonLimit[] = [
  {
    id: "ideal-ledger",
    title: "Gas routes of the ledger",
    body: "The ledger of this chapter is the assembly for a gas: datum, "
      + "temperature line, mixing line, pressure line and a residual from an "
      + "equation of state.  A pureFluids{} IF97 route evaluates a "
      + "fundamental equation instead, and explainProperty stops on such a "
      + "state by name.",
  },
  {
    id: "liquids-and-steam",
    title: "Liquids, wet steam and stream tables",
    body: "A liquid priced by an equation of state carries its residual "
      + "entropy; a liquid priced by an activity model omits the excess "
      + "entropy, since no temperature derivative of the activity "
      + "coefficient is taken.  Wet-steam entropy and an entropy column on "
      + "streams lie outside the engine's tables: the entropy of a state is "
      + "read through the property operations and the unit KPI dS_gen "
      + "(docs/design/entropy-glass-box-trace.md).",
  },
  {
    id: "datum-availability",
    title: "Availability of the datum",
    body: "The datum s°298 is a field of the component's thermochemistry "
      + "block.  The salts, minerals and polymers priced on another route "
      + "carry no such block, and some records carry the block without the "
      + "datum; asking either kind for an entropy stops by name.",
  },
  {
    id: "model-dependence",
    title: "Dependence on the model",
    body: "The figure is the answer of the case's SRK package with the "
      + "catalogue's ideal-gas heat capacities.  The agreement of the "
      + "re-addition with the engine's total is arithmetic and compares "
      + "nothing with a measurement.",
  },
  {
    id: "recorded-machine",
    title: "Recorded compressor run",
    body: "Example 6 quotes compressor01_air from the case's golden record "
      + "and a run of the engine at the commit named beside it.  It does not "
      + "follow the controls of the figure, and the compressor case uses its "
      + "own property package.",
  },
];

const ENTROPY_OPENING =
  "Entropy \\(S\\) is a property of the state whose change in a closed system is the heat received "
  + "along a reversible path divided by the temperature at which it is received, "
  + "\\(\\mathrm{d}S = \\delta Q_{\\mathrm{rev}}/T\\), and whose balance has three terms: the variation "
  + "of the system, the transfer across its boundary with heat and matter (never with work), and the "
  + "generation by irreversibilities, \\(S_{\\mathrm{gen}} \\ge 0\\).  The third law fixes an absolute "
  + "zero, so a tabulated molar entropy \\(s\\) in J/(mol K) is a value and not a difference.  The "
  + "engine assembles the entropy of a gas as a sum of named lines: the measured datum \\(s^\\circ_{298}\\), "
  + "the integral of \\(c_p/T\\), the mixing line \\(-R\\sum y_i \\ln y_i\\), the pressure line "
  + "\\(-R\\ln(P/P^\\circ)\\) and the residual of an equation of state.  The figure below is that assembly "
  + "for air, run in this browser.";

/** The sections of the chapter, as data: the engine's figure first, then one
 *  section per quantity.  Exported so a test can read the sequence. */
export function entropyBlocks(parts: {
  figure: ReactNode; balance: ReactNode; definition: ReactNode;
  mixture: ReactNode; mixing: ReactNode; residual: ReactNode;
  machines: ReactNode; reporting: ReactNode;
}): LessonBlock[] {
  const bench = (node: ReactNode): Piece => ({ kind: "bench", node });
  return [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "balance", title: titleOf(1), pieces: [bench(parts.figure), bench(parts.balance)] },
    { id: "definition", title: titleOf(2), pieces: [bench(parts.definition)] },
    { id: "ideal-mixture", title: titleOf(3), pieces: [bench(parts.mixture)] },
    { id: "mixing", title: titleOf(4), pieces: [bench(parts.mixing)] },
    { id: "residual", title: titleOf(5), pieces: [bench(parts.residual)] },
    { id: "machines", title: titleOf(6), pieces: [bench(parts.machines)] },
    { id: "reporting", title: titleOf(7), pieces: [bench(parts.reporting)] },
  ];
}

const FIXED_LOW = stateOverrides(LOW_STATE.T_K, LOW_STATE.P_bar);
const FIXED_HIGH = stateOverrides(HIGH_STATE.T_K, HIGH_STATE.P_bar);

export function WhatIsEntropyTool(): JSX.Element {
  const [T, setT] = useState<number>(STATE_DEFAULT.T_K);
  const [P, setP] = useState<number>(STATE_DEFAULT.P_bar);
  const liveOv = useMemo(() => stateOverrides(T, P), [T, P]);
  const run = useMethodRun(ENTROPY_WITNESS, liveOv, `state-${T}-${P}`, "choupoProps");
  const low = useMethodRun(ENTROPY_WITNESS, FIXED_LOW, "low", "choupoProps");
  const high = useMethodRun(ENTROPY_WITNESS, FIXED_HIGH, "high", "choupoProps");

  const lg = useMemo(() => ledgerOf(run), [run.result]);       // eslint-disable-line react-hooks/exhaustive-deps
  const lgLow = useMemo(() => ledgerOf(low), [low.result]);    // eslint-disable-line react-hooks/exhaustive-deps
  const lgHigh = useMemo(() => ledgerOf(high), [high.result]); // eslint-disable-line react-hooks/exhaustive-deps

  const blocks = twoBlocks(BLOCKS.C_kJ_K, BLOCKS.T_hot_K, BLOCKS.T_cold_K);
  const living = (r: RunLike, extra?: readonly string[]) => ({
    mode: "live" as const, case: WITNESS_SHORT, busy: r.busy,
    ...(extra ? { responds: extra } : {}),
  });

  // ---- Entropy balance ------------------------------------------------------
  const balance = (
    <Stack gap="sm">
      <Para>
        <strong>Definition.</strong> The entropy balance of a system has
        three terms.  The <em>variation</em> is the change of the system’s
        entropy.  The <em>transfer</em> is the entropy that crosses the
        boundary, carried by heat or by matter and never by work.  The{" "}
        <em>generation</em> is the entropy created inside by
        irreversibilities (mixing, friction, heat crossing a finite
        temperature difference); it is zero only in the reversible limit and
        never negative.  For a closed system whose boundary is at temperature{" "}
        <M t="T_b" /> where the heat <M t="\delta Q" /> crosses:
      </Para>
      <Tex mode="display"
        src="\Delta S = \int \frac{\delta Q}{T_b} + S_{\mathrm{gen}}, \qquad S_{\mathrm{gen}} \ge 0" />
      <Para>
        with <M t="\Delta S" /> the variation (J/K), the integral the transfer
        and <M t="S_{\mathrm{gen}}" /> the generation.  Work appears nowhere
        in it.  The entropy of a system therefore rises or falls with the
        transfer, and in an isolated system, where nothing crosses the outer
        boundary, only the generation remains: in an isolated system the
        entropy cannot decrease.  A gas cooled in an exchanger loses entropy,
        which leaves with the heat and arrives in the coolant.
      </Para>
      <Para>
        For a steady unit with streams in and out, with{" "}
        <M t="\dot n" /> the molar flow (mol/s), <M t="s" /> the molar entropy
        of a stream, <M t="\dot Q" /> the heat received at the boundary
        temperature <M t="T_b" /> and <M t="\dot S_{\mathrm{gen}}" /> the
        generation (W/K):
      </Para>
      <Tex mode="display"
        src="0 = \sum_{\mathrm{in}} \dot n\, s - \sum_{\mathrm{out}} \dot n\, s + \sum \frac{\dot Q}{T_b} + \dot S_{\mathrm{gen}}" />
      <Para>
        An adiabatic machine with one stream in and one out has no heat term,
        and its work carries no entropy, so{" "}
        <M t="s_{\mathrm{out}} - s_{\mathrm{in}} = \dot S_{\mathrm{gen}}/\dot n \ge 0" />:
        the entropy rise of the stream is all generation.  Notation of this
        chapter: <M t="s" /> is a molar entropy in J/(mol·K), <M t="S" /> the
        entropy of a whole system in J/K; the engine’s labels{" "}
        <Mono>S_ig</Mono>, <Mono>S_R</Mono> and <Mono>S_real</Mono> are molar
        values despite the capital letter.
      </Para>
      <Example n={1} title="Two blocks exchanging heat">
        <Para>
          Two blocks, each of constant heat capacity{" "}
          <M t="C = 1\ \mathrm{kJ/K}" />, at 400 K and 300 K, are put in
          contact and insulated from everything else.  They reach{" "}
          <M t="T_f = 350\ \mathrm{K}" />, the mean, and{" "}
          {blocks.Q.toFixed(0)} kJ of heat crosses.  For a block of constant{" "}
          <M t="C" /> taken from <M t="T_0" /> to <M t="T_f" />,{" "}
          <M t="\Delta S = C\ln(T_f/T_0)" />.
        </Para>
        <BlocksTable />
        <Para>
          The hot block’s entropy falls: entropy leaves it with the heat.  The
          cold block gains more than the hot one loses, because the same heat
          arrives at a lower temperature.  The pair is isolated, so the whole
          total, +{blocks.S_gen.toFixed(4)} kJ/K, is generation, created at
          the contact.  It shrinks with the temperature difference; when the
          two temperatures differ by an infinitesimal amount the heat crosses
          with <M t="\mathrm{d}S_{\mathrm{hot}} = -\mathrm{d}S_{\mathrm{cold}}" />,
          the entropy is transferred and none is generated.  That limit is
          what <em>reversible</em> means.
        </Para>
      </Example>
    </Stack>
  );

  // ---- Definition and third-law datum --------------------------------------
  const definition = (
    <Stack gap="sm">
      <Para>
        <strong>Definition.</strong> For a closed system taken along a{" "}
        <em>reversible</em> path, with <M t="T" /> the system’s own
        temperature (on such a path equal to the boundary’s) and{" "}
        <M t="\delta Q_{\mathrm{rev}}" /> the heat received:
      </Para>
      <Tex mode="display"
        src="\mathrm{d}S = \frac{\delta Q_{\mathrm{rev}}}{T}" />
      <Para>
        Entropy is a property of the state, so the change between two states
        is the same whatever happened between them.  For an irreversible
        process the change is computed along any reversible path between the
        same two end states.  The heat of the actual irreversible path divided
        by <M t="T" /> gives the transfer only and omits the generation.
      </Para>
      <Para>
        <strong>Third law.</strong> The definition fixes differences.  An
        absolute value follows from the third law: a perfect crystal with a
        unique ground state has <M t="S = 0" /> at 0 K, so the molar entropy
        at 298.15 K is determined calorimetrically, by integrating{" "}
        <M t="c_p/T" /> from near absolute zero and adding each phase
        transition crossed.  The result is the <M t="s^\circ_{298}" /> of a
        component’s data file (1 bar, JANAF convention).  Some real crystals
        (carbon monoxide, ice) freeze with molecules in more than one
        orientation and keep a residual entropy at 0 K; the calorimetric
        integral then falls short of the true value by that residual.
      </Para>
      <Para>
        <strong>As the engine evaluates it.</strong> The engine starts the
        integral at 298.15 K, from the stored datum:
      </Para>
      <Tex mode="display"
        src="s^\circ_i(T) = s^\circ_{298,i} + \int_{298.15}^{T} \frac{c_{p,i}}{T}\,\mathrm{d}T" />
      <Para>
        with <M t="c_{p,i}" /> the ideal-gas heat capacity of the record
        (<Mono>Component::s_formation</Mono> in{" "}
        <Mono>src/thermo/Component.cpp</Mono>).  The function is named{" "}
        <Mono>s_formation</Mono>, and it returns the absolute (third-law)
        molar entropy of the species at <M t="T" />, not the entropy change of
        forming it from the elements.  The contrast with enthalpy: both
        columns rest on experiment, since formation enthalpies are determined
        calorimetrically as well, and what differs is the zero.  The entropy
        zero is the third law’s own; the enthalpy zero (elements at 25 °C) is
        an agreed convention.
      </Para>
      <Example n={2} title="Datum and temperature leg of nitrogen and oxygen">
        {lg ? (
          <Para>
            At <Mono>{T.toFixed(0)} K</Mono> the engine gives for N₂{" "}
            <M t="s^\circ_{298}" /> = <Mono>{lg.s298_N2.toFixed(2)}</Mono> and the
            leg <M t="\int c_p/T\,\mathrm{d}T" /> = <Mono>{f4(lg.dsCp_N2)}</Mono>, so{" "}
            <M t="s^\circ(T)" /> = <Mono>{lg.s298_N2.toFixed(2)} + ({lg.dsCp_N2.toFixed(4)}) = {(lg.s298_N2 + lg.dsCp_N2).toFixed(4)}</Mono>{" "}
            J/(mol·K), against the engine’s own <Mono>{lg.s_N2.toFixed(4)}</Mono>.  For O₂:{" "}
            <Mono>{lg.s298_O2.toFixed(2)}</Mono> and <Mono>{f4(lg.dsCp_O2)}</Mono>, sum{" "}
            <Mono>{(lg.s298_O2 + lg.dsCp_O2).toFixed(4)}</Mono>, engine{" "}
            <Mono>{lg.s_O2.toFixed(4)}</Mono>.  The leg is negative below
            298.15 K and positive above it; the datum is the same at every
            temperature.
          </Para>
        ) : <Para>The engine’s numbers appear here when the run of the figure ends.</Para>}
        <OriginMark of={["engine", "page"]}
          run={living(run, ["gas temperature"])}
          arithmetic="datum plus integral, from the two numbers the engine publishes" />
      </Example>
    </Stack>
  );

  // ---- Entropy of an ideal-gas mixture --------------------------------------
  const mixture = (
    <Stack gap="sm">
      <Para>
        <strong>Relation.</strong> The molar entropy of an ideal-gas mixture
        at <M t="(T, P, y)" /> is the sum of the pure-component lines at{" "}
        <M t="T" /> and 1 bar, the ideal mixing line and the pressure line:
      </Para>
      <Tex mode="display"
        src="s^{\mathrm{ig}}(T,P,y) = \sum_i y_i\, s^\circ_i(T) - R\sum_i y_i\ln y_i - R\ln\frac{P}{P^\circ}" />
      <Para>
        with <M t="y_i" /> the mole fractions, <M t="R" /> the gas constant
        (8.314462618 J/(mol·K)) and <M t="P^\circ = 1\ \mathrm{bar}" />.  The
        enthalpy of an ideal gas has no mixing line and no pressure line;
        that asymmetry between <M t="s" /> and <M t="h" /> is what makes the
        entropy depend on composition and pressure at all.
      </Para>
      <Para>
        <strong>As the engine evaluates it.</strong>{" "}
        <Mono>ThermoPackage::S_ig</Mono> in{" "}
        <Mono>src/thermo/ThermoPackage.cpp</Mono> performs this sum with the
        mixing term guarded at <M t="y_i > 10^{-30}" /> and a component of
        zero mole fraction skipped, so that it needs no ideal-gas record.  The{" "}
        <Mono>explainProperty</Mono> operation (
        <Mono>src/propertyOps/ExplainProperty.cpp</Mono>) publishes the three
        lines and the assembled <Mono>S_ig</Mono> of the same state, and
        stops if its own re-addition and the engine’s total differ.  The
        figure at the head of the chapter shows them.
      </Para>
      <Example n={3} title="Compression of the gas from 2 bar to 20 bar at 400 K">
        {lgLow && lgHigh ? (
          <Para>
            The pressure line is <M t="-R\ln(P/P^\circ)" />: at 2 bar{" "}
            <Mono>{f4(lgLow.pressure)}</Mono>, at 20 bar{" "}
            <Mono>{f4(lgHigh.pressure)}</Mono> J/(mol·K).  The pure and mixing
            lines do not change with pressure (<Mono>{f4(lgLow.pure)}</Mono> and{" "}
            <Mono>{f4(lgLow.mixing)}</Mono> at both), so the ideal-gas entropy
            falls by <Mono>{(lgLow.S_ig - lgHigh.S_ig).toFixed(4)}</Mono>{" "}
            J/(mol·K), which is <M t="R\ln 10" /> ={" "}
            <Mono>{(R_GAS * Math.log(10)).toFixed(4)}</Mono>.  The engine’s{" "}
            <Mono>S_ig</Mono> is <Mono>{lgLow.S_ig.toFixed(4)}</Mono> and{" "}
            <Mono>{lgHigh.S_ig.toFixed(4)}</Mono>.
          </Para>
        ) : <Para>The engine’s numbers appear here when its two runs end.</Para>}
        <OriginMark of={["engine", "page"]}
          run={{ mode: "live", case: WITNESS_SHORT, busy: low.busy || high.busy }}
          arithmetic="the difference of the two published ideal-gas entropies, and R ln 10 with R = 8.314462618 J/(mol K)" />
      </Example>
    </Stack>
  );

  // ---- Mixing and the work of separation -----------------------------------
  const mixing = (
    <Stack gap="sm">
      <Para>
        <strong>Definition.</strong> The ideal entropy of mixing per mole of
        mixture is the mixing line,{" "}
        <M t="\Delta s_{\mathrm{mix}} = -R\sum_i y_i\ln y_i" />, positive and
        largest at equal mole fractions, <M t="R\ln 2" /> for two components.
        Mixing ideal gases at constant <M t="T" /> and <M t="P" /> has{" "}
        <M t="\Delta h_{\mathrm{mix}} = 0" />, so the reversible work of the
        reverse process, a complete separation, is the magnitude of the Gibbs
        energy of mixing:
      </Para>
      <Tex mode="display"
        src="w_{\min} = T\,\Delta s_{\mathrm{mix}}" />
      <Para>
        with <M t="w_{\min}" /> in J per mole of feed.  Validity: an ideal-gas
        mixture separated completely into its pure components, feed and
        products at the same <M t="T" /> and <M t="P" />, heat exchanged
        reversibly with surroundings at that <M t="T" />.  For a partial
        split, a non-ideal liquid or products at another pressure it is not
        the floor.  It is a work and cannot be set beside the reboiler duty of
        a distillation column, which is a heat; the comparison needs the
        work-equivalent of that heat, the subject of the chapter on exergy.
      </Para>
      <Example n={4} title="The mixing line and the work floor of air">
        {lg ? (
          <Para>
            The engine’s mixing line for 79/21 N₂/O₂ is{" "}
            <Mono>{f4(lg.mixing)}</Mono> J/(mol·K), the value of{" "}
            <M t="-R\sum y\ln y" /> at <M t="y_{\mathrm{N_2}} = 0.79" />.  At{" "}
            <Mono>{T.toFixed(0)} K</Mono> the work floor of separating one mole
            completely is <M t="T\,\Delta s_{\mathrm{mix}}" /> ={" "}
            <Mono>{(T * lg.mixing).toFixed(1)}</Mono> J/mol.  The control
            below applies the same closed form to another composition.
          </Para>
        ) : <Para>The engine’s numbers appear here when the run of the figure ends.</Para>}
        <MixingKnob T={T} />
        <OriginMark of={["engine", "page"]}
          run={living(run, ["gas temperature"])}
          arithmetic="T times the engine's mixing line" />
      </Example>
    </Stack>
  );

  // ---- Residual entropy of a real gas ---------------------------------------
  const residual = (
    <Stack gap="sm">
      <Para>
        <strong>Definition.</strong> The residual entropy of a real fluid is
        its entropy less that of the ideal gas at the same temperature,
        pressure and composition:{" "}
        <M t="s^{\mathrm{R}}(T,P,y) = s - s^{\mathrm{ig}}" />, in J/(mol·K),
        so that
      </Para>
      <Tex mode="display"
        src="s = s^{\mathrm{ig}} + s^{\mathrm{R}}" />
      <Para>
        <strong>As the engine evaluates it.</strong> The cubic equations of
        state (SRK, PR) evaluate <M t="s^{\mathrm{R}}" /> in{" "}
        <Mono>CubicEoS::S_residualAt</Mono>
        {" "}(<Mono>src/thermo/equationOfState/CubicEoS.cpp</Mono>; SRK follows
        Sandler eq. 6.4-31); the liquid routines call the same function.
        PC-SAFT computes its residual at <M t="(T, \rho)" /> and converts it
        to <M t="(T, P)" /> with <M t="+R\ln Z" />, where{" "}
        <M t="Z = P/(\rho R T)" /> is the compressibility factor; the term was
        omitted until 2026-10-25, and the departure-convention gate now holds
        all three equations of state to{" "}
        <M t="(\partial H^{\mathrm{R}}/\partial T)_P = T(\partial s^{\mathrm{R}}/\partial T)_P" />{" "}
        and <M t="(\partial G^{\mathrm{R}}/\partial P)_T = v - RT/P" />.
        Because every residual is the departure at the same{" "}
        <M t="(T, P)" /> as the ideal-gas lines, the lines add.
      </Para>
      <Example n={5} title="Residual entropy at 2 bar and at 20 bar">
        {lgLow && lgHigh ? (
          <Para>
            At 400 K the engine’s model line is <Mono>{lgLow.S_R.toFixed(4)}</Mono>{" "}
            J/(mol·K) at 2 bar and <Mono>{lgHigh.S_R.toFixed(4)}</Mono> at 20
            bar, a factor of {(lgHigh.S_R / lgLow.S_R).toFixed(1)}, so the
            total <Mono>S_real</Mono> is <Mono>{lgLow.S_real.toFixed(4)}</Mono> and{" "}
            <Mono>{lgHigh.S_real.toFixed(4)}</Mono>.  Of the {(lgLow.S_ig - lgHigh.S_ig).toFixed(2)}{" "}
            J/(mol·K) the compression removes from the ideal gas, the real-gas
            term accounts for {(lgLow.S_real - lgHigh.S_real - (lgLow.S_ig - lgHigh.S_ig)).toFixed(2)}.
            The residual is small at low pressure and grows with it.
          </Para>
        ) : <Para>The engine’s numbers appear here when its two runs end.</Para>}
        <OriginMark of={["engine", "page"]}
          run={{ mode: "live", case: WITNESS_SHORT, busy: low.busy || high.busy }}
          arithmetic="the ratio and the differences of the published model line and totals" />
      </Example>
    </Stack>
  );

  // ---- Entropy generation in machines ---------------------------------------
  const machines = (
    <Stack gap="sm">
      <Para>
        <strong>Relation.</strong> For an adiabatic machine the generation per
        mole is the entropy rise of the stream (section on the balance):{" "}
        <M t="s_{\mathrm{gen}} = s_{\mathrm{out}} - s_{\mathrm{in}} \ge 0" />.
        The ideal (isentropic) outlet satisfies{" "}
        <M t="s(T_{\mathrm{out}}, P_{\mathrm{out}}, y) = s(T_{\mathrm{in}}, P_{\mathrm{in}}, y)" />.
      </Para>
      <Para>
        <strong>As the engine evaluates it.</strong> A compressor or turbine of
        the engine is adiabatic: its energy balance carries shaft work and
        nothing else.  It finds the isentropic outlet by Newton iteration on
        the real entropy surface (<Mono>src/unitOperations/rotating/IsentropicCore.cpp</Mono>),
        applies the isentropic efficiency to obtain the real outlet, and
        publishes the KPI <Mono>dS_gen</Mono> = <M t="s_{\mathrm{out}} - s_{\mathrm{in}}" />{" "}
        in J/(mol·K) (<Mono>Compressor.cpp</Mono>, <Mono>Turbine.cpp</Mono>).
        With the composition fixed through the machine, the datum, the mixing
        line and the reference pressure cancel in the difference: the
        isentropic answer depends on <M t="\int c_p/T\,\mathrm{d}T" />, on{" "}
        <M t="-R\ln(P_2/P_1)" /> and on the model line.  A unit with heat
        transfer needs the boundary term of the balance as well, and{" "}
        <Mono>dS_gen</Mono> as printed is not its generation.  In the rankine02
        tutorial the same machinery runs on the IF97 steam entropy surface.
      </Para>
      <Example n={6} title="Entropy generated in an air compressor">
        <Para>
          <Mono>{MACHINE.case}</Mono>: {MACHINE.feed_mol_s} mol/s of 79/21 N₂/O₂
          from 298.15 K and 1 bar, isentropic efficiency {MACHINE.eta_isentropic}.
          The machine’s KPI is <Mono>dS_gen = {MACHINE.dS_gen.toFixed(4)}</Mono>{" "}
          J/(mol·K), so the generation is{" "}
          <Mono>{MACHINE.dS_gen.toFixed(4)} × {MACHINE.feed_mol_s} = {(MACHINE.dS_gen * MACHINE.feed_mol_s).toFixed(4)}</Mono>{" "}
          W/K.  Every part of it is work that was available and was not
          recovered: the exergy destroyed is the environment temperature times
          this generation, the Gouy-Stodola relation treated in the chapter on
          exergy.
        </Para>
        <OriginMark of={["engine", "page"]}
          run={{ mode: "recorded", case: MACHINE.case, commit: MACHINE.engineCommit }}
          arithmetic="dS_gen times the molar feed" />
      </Example>
    </Stack>
  );

  // ---- Reporting an entropy value -------------------------------------------
  const reporting = (
    <Stack gap="sm">
      <Para>
        <strong>Engine surfaces.</strong> Each line of the ledger, the
        quantity it carries and the place in the engine that computes it.  The
        code speaks the ledger’s own names:{" "}
        <Mono>s_298 → s_formation → s_pure_ig → S_ig → S_residual → S_real → dS_gen</Mono>{" "}
        (seven names, one ledger).  The word entropy itself survives as a code
        identifier in one place, <Mono>NASA7Cp::entropySeg_</Mono>, which
        computes part of the temperature line.
      </Para>
      <Box>
        {LEDGER_META.map((m) => (
          <Box key={m.name} px="sm" py={6}
            style={{ borderLeft: `3px solid ${GRID}`, marginBottom: 6 }}>
            <Group justify="space-between">
              <Text size="sm" fw={700}><M t={m.line} /></Text>
              <Text size="xs" c={INK}>{m.question}</Text>
            </Group>
            <Text size="xs" mt={2}><Md s={m.note} /></Text>
            <Text size="xs" c={INK} ff="monospace" mt={2}>{m.cite}</Text>
          </Box>
        ))}
      </Box>
      <Para>
        <strong>Reporting an entropy value.</strong> A reported entropy states:
      </Para>
      <Box px="sm" py={8} style={{ borderLeft: `3px solid ${GRID}` }}>
        {REPORT_ITEMS.map((q) => (
          <Text size="sm" key={q} mb={4}>· <Md s={q} /></Text>
        ))}
      </Box>
      <Text size="xs" c={INK}>
        The engine trace behind this chapter, each claim at its file:
        docs/design/entropy-glass-box-trace.md.
      </Text>
    </Stack>
  );

  const doc: LessonDoc = {
    form: "handbook",
    title: "Entropy",
    question: ENTROPY_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {lg
            ? <>Air (79/21 N₂/O₂) at {T.toFixed(0)} K and {P.toFixed(1)} bar:{" "}
              <M t="s" /> = <Mono>{f2(lg.S_real)}</Mono> J/(mol·K), of which the
              model line is <Mono>{f4(lg.S_R)}</Mono>.</>
            : <>Air (79/21 N₂/O₂) at {T.toFixed(0)} K and {P.toFixed(1)} bar: the
              engine is evaluating <M t="s" />.</>}
        </Text>
        <OriginMark of="engine"
          run={{ mode: "live", case: WITNESS_SHORT, responds: ["gas temperature", "gas pressure"], busy: run.busy }} />
      </Group>
    ),
    steps: WHAT_IS_ENTROPY_STEPS, quiz: WHAT_IS_ENTROPY_QUIZ,
    limits: WHAT_IS_ENTROPY_LIMITS,
    blocks: entropyBlocks({
      figure: <LedgerFigure run={run} lg={lg} T={T} P={P} onT={setT} onP={setP} />,
      balance, definition, mixture, mixing, residual, machines, reporting,
    }),
  };
  return <LessonDocument tool="what-is-entropy" doc={doc} />;
}
