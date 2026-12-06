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
  Exergy (tool `what-is-exergy`) -- a handbook chapter with a live engine
  (C535, docs/design/c535-handbook-chapter.md; `form: "handbook"`).

  The chapter: the opening paragraph is its summary; the first object is the
  engine's own table of the physical exergy of one stream, with the stream's
  temperature and pressure under the reader's hand; then one section per
  quantity (physical exergy of a stream, dead state, exergy of heat, exergy
  destruction, second-law efficiency, the terms the engine does not compute),
  each with the relation AS THE ENGINE EVALUATES IT and, where the textbook's
  differs, both named.  Problems last, optional.  Nothing waits for an answer.

  The engine surfaces read for this text:
    src/propertyOps/Exergy.cpp          b = (h - h0) - T0 (s - s0), H_real and
                                        S_real at one composition; refuses a
                                        case without `deadState {}` and
                                        `chemical true;`
    src/thermo/ThermoPackage.H          H_real = H_ig + EoS residual (and S)
    src/unitOperations/rotating/Compressor.cpp, Turbine.cpp
                                        dS_gen = s_out - s_in  [J/(mol K)]
    src/reporting/SecondLawLedger.cpp   the exergy balance of each unit of a
                                        steady run: stream term H - T0 S, heat
                                        Q - T0 Q/T, destroyed T0 S_gen, and the
                                        efficiency rule
    src/reporting/EnergyBalanceReport.cpp  T0 of that balance: 298.15 K unless
                                        the report declares `T0`

  ENGINE RUNS.  Live, in the reader's browser (choupoProps on
  tutorials/props/molecular/exergy01_air_dead_state): the stream at the two
  controls, and two fixed states for Examples 2 and 3.  Recorded: the dS_gen of
  compressor01_air (its golden row, held by check_lesson_typed_numbers) and the
  row of that case's exergy balance (COMPRESSOR_LEDGER, with `case` and
  `engineCommit`).  The page's own arithmetic is closed form and written out:
  the re-addition of the engine's two legs, Q (1 - T0/T), R T0 ln(P/P0),
  T0 times a published s_gen, and one minus destroyed over supplied.

  History kept from the 2026-09-28 review: the exergy of heat is stated for a
  reservoir at constant temperature and never as a stream formula; the entropy
  term is signed; the dead-state zero is an algebraic identity, not a
  validation; "datum-independent" is not "model-independent".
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

const INK = "var(--mantine-color-dimmed)";
const GRID = "var(--mantine-color-default-border)";
const ACCENT = "var(--mantine-primary-color-filled)";
const BOX = { border: `1px solid ${GRID}`, borderRadius: 6 } as const;

/** The engine's own gas constant, to the digit (src/core/Constants.H:47). */
export const R_GAS = 8.314462618;

/** The witness the page runs: physical exergy against a declared dead state. */
export const EXERGY_WITNESS = "props/molecular/exergy01_air_dead_state";
const WITNESS_SHORT = "exergy01_air_dead_state";

/** The witness's declared dead state, mirrored from the case dict. */
export const DEAD_T0_K = 298.15;
export const DEAD_P0_PA = 1.0e5;

/** The state the case declares for its first row, and the controls' start. */
export const STATE_DEFAULT = { T_K: 400, P_bar: 2 } as const;

/** The two controls' ranges, as the sliders are coded below (the sliders carry
 *  the literals; a test holds the two to each other).  Temperature inside the
 *  250-1500 K window of the N2 and O2 ideal-gas heat-capacity records;
 *  pressure where the SRK package of the case treats air as one gas phase. */
export const STATE_RANGE = { T_K: [250, 600], P_bar: [0.5, 20] } as const;

/** Example 2: the gas compressed at the environment's temperature. */
export const ISOTHERMAL_STATE = { T_K: DEAD_T0_K, P_bar: 2 } as const;
/** Example 3: the stream colder than the environment, at its pressure. */
export const COLD_STATE = { T_K: 250, P_bar: 1 } as const;

/** The overrides that move the FIRST operation's state (`b_state`) of the
 *  witness; the second operation (`b_dead`, the dead state itself) and the
 *  declared dead state are left as the case wrote them. */
export function stateOverrides(T_K: number, P_bar: number): DictOverride[] {
  return [
    { file: "system/propsDict", key: "T", value: T_K, unit: "K", occurrence: 1 },
    { file: "system/propsDict", key: "P", value: P_bar, unit: "bar", occurrence: 1 },
  ];
}

/** Example 4: the same heat Q from two reservoirs, against an environment at
 *  T0.  Declared, round numbers of the example. */
export const RESERVOIRS = { Q_kJ: 100, T0_K: 300, T_hot_K: 600, T_warm_K: 350 } as const;

/** The exergy of heat Q exchanged reversibly with a reservoir at CONSTANT
 *  temperature T, with an environment at T0: B_Q = Q (1 - T0/T).  Not a
 *  stream's exergy and not a finite body's (whose temperature changes as it
 *  exchanges heat).  Exact; from the entropy balance alone. */
export function heatExergy(Q: number, T_K: number, T0_K: number): number {
  return Q * (1 - T0_K / T_K);
}

/** Physical exergy of an IDEAL GAS at the environment's temperature T0 and
 *  pressure P: h = h0 (ideal-gas enthalpy depends on T alone), s - s0 =
 *  -R ln(P/P0), so b = R T0 ln(P/P0)  [J/mol].  Exact for the ideal gas; the
 *  engine's number adds the residual of the equation of state. */
export function isothermalIdealGasExergy(T0_K: number, P_Pa: number,
                                         P0_Pa: number): number {
  return R_GAS * T0_K * Math.log(P_Pa / P0_Pa);
}

/** Rebuild b from the engine's two published terms and compare with the
 *  engine's own total.  Every input is an ENGINE number; the page only
 *  subtracts. */
export interface ExergyLedger {
  dh: number;        // h - h0, engine H_real at both states  [J/mol]
  T0ds: number;      // T0 * (s - s0), engine S_real at both  [J/mol]
  rebuilt: number;   // dh - T0ds, re-added by this page
  b: number;         // the engine's own b_physical
  gap: number;       // |rebuilt - b| -- the page's self-check
}
export function rebuildExergy(
  d: { [k: string]: number } | undefined,
): ExergyLedger | null {
  if (!d) return null;
  for (const k of ["dh", "T0ds", "b_physical"]) if (!(k in d)) return null;
  const rebuilt = d["dh"]! - d["T0ds"]!;
  return {
    dh: d["dh"]!, T0ds: d["T0ds"]!, rebuilt,
    b: d["b_physical"]!, gap: Math.abs(rebuilt - d["b_physical"]!),
  };
}

/** Gouy-Stodola: the exergy an irreversibility destroys, T0 * s_gen.
 *  Exact product -- the s_gen is the machine's own published KPI. */
export function lostWork(T0_K: number, sGen: number): number {
  return T0_K * sGen;
}

/** The second-law efficiency of a unit that is SUPPLIED work or heat exergy,
 *  as the ledger evaluates it (src/reporting/SecondLawLedger.cpp): one minus
 *  destroyed over supplied. */
export function secondLawEfficiency(destroyed: number, supplied: number): number {
  return 1 - destroyed / supplied;
}

//  A REAL MACHINE'S IRREVERSIBILITY, quoted from a golden and therefore
//  re-verified by every runTests (check_lesson_typed_numbers holds the
//  literal to the row `kpi compressor01 dS_gen` of the case's `expected`).
export const MACHINE = {
  case_: "compressor01_air",
  dS_gen: 4.22615345389,          // J/(mol·K) -- expected:15; drawn as 4.2262
  what: "an air compressor",
} as const;

/** The compressor's row of reports/balances/exergyBalance_byUnit.csv and the
 *  T0 of exergyBalance.meta, as a run of the case wrote them: a RECORDED run.
 *  The case declares the shaft power (10 kW), the isentropic efficiency
 *  (0.75) and a feed of 1 mol/s of 79/21 N2/O2 at 298.15 K and 1 bar. */
export const COMPRESSOR_LEDGER = {
  case: "compressor01_air",
  engineCommit: "cbcf72705d",
  T0_K: 298.15,
  W_kW: 10,
  Ex_in_kW: -59.25036,
  Ex_out_kW: -50.51038,
  Ex_destroyed_kW: 1.260027,
  efficiency: 0.874,
  eta_isentropic: 0.75,
  feed_mol_s: 1,
} as const;

/** The engine surfaces behind the chapter, each with the statement it carries.
 *  `line` and `note` carry their mathematics between `$` marks (KaTeX). */
export const EXERGY_META = [
  {
    name: "formula",
    line: "b_{\\mathrm{ph}} = (h - h_0) - T_0\\,(s - s_0)",
    what: "Physical exergy of one state",
    cite: "src/propertyOps/Exergy.cpp · Exergy::run",
    note: "Every term is the engine's own H_real / S_real at the same "
      + "composition; the operation subtracts and publishes both terms "
      + "(`dh`, `T0ds`) beside the total (`b_physical`).",
  },
  {
    name: "dead state",
    line: "\\text{deadState}\\ \\{\\,T_0;\\ P_0;\\,\\}",
    what: "The environment, declared by the case",
    cite: "src/propertyOps/Exergy.cpp · the check on `deadState`",
    note: "The operation stops with a message when the block is absent: a "
      + "defaulted 25 °C would give a plant in another climate a wrong number "
      + "with nothing on screen to show it.  The block holds the reference "
      + "temperature and pressure of the physical exergy; a complete "
      + "environment also needs a composition.",
  },
  {
    name: "zero",
    line: "b_{\\mathrm{ph}}(T_0, P_0, x) = 0",
    what: "The value at the restricted dead state",
    cite: "tutorials/props/molecular/exergy01_air_dead_state · b_dead",
    note: "The witness's second row evaluates $(T_0, P_0)$ at the same "
      + "composition: both terms are exactly zero, by construction, an "
      + "algebraic identity the recorded run pins.",
  },
  {
    name: "datum",
    line: "\\text{datum-independence}",
    what: "Reference offsets cancel in the two differences",
    cite: "src/propertyOps/Exergy.cpp · the comment above the four calls",
    note: "Only differences at fixed composition enter, so the enthalpy "
      + "datum, the $s^\\circ_{298}$ anchors, the ideal-mixing line and the "
      + "1 bar reference-pressure convention all drop out.",
  },
  {
    name: "destruction",
    line: "B_{\\mathrm{destroyed}} = T_0\\,S_{\\mathrm{gen}}",
    what: "Exergy destroyed by an irreversibility",
    cite: "src/unitOperations/rotating/IsentropicCore.cpp · dS_gen KPI; "
      + "src/reporting/SecondLawLedger.cpp · exergyBalance_byUnit.csv",
    note: "A compressor or a turbine publishes dS_gen, the entropy rise of "
      + "its stream, which is the generation because the machine is "
      + "adiabatic.  The ledger of a steady run evaluates $S_{\\mathrm{gen}}$ "
      + "of every unit with its heat terms and multiplies by $T_0$.",
  },
] as const;

/** What a reported exergy value states, to be complete. */
export const EXERGY_REPORT_ITEMS = [
  "The restricted dead state $(T_0, P_0)$ it is quoted against, and who "
    + "declared it.",
  "Whether it is the physical exergy alone or includes a chemical part, and, "
    + "if so, from which standard environment.",
  "For a unit: the exergy supplied, the exergy in the product and the exergy "
    + "destroyed, $T_0 S_{\\mathrm{gen}}$.",
  "The thermodynamic model behind $h$ and $s$; the value is independent of "
    + "the enthalpy datum and dependent on the model.",
  "That the relation used returns zero at the dead state itself (necessary, "
    + "not sufficient: a wrong relation that subtracts a state from itself "
    + "also returns zero).",
] as const;

// ---- visual pieces ----------------------------------------------------------

function M({ t }: { t: string }): JSX.Element {
  return <Tex src={t} mode="inline" />;
}

/** Prose with its mathematics between `$` marks, for the text that lives in
 *  data rather than in JSX. */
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

type Diag = { [k: string]: number } | undefined;
interface RunLike { result: { operationResults?: readonly { name: string; diagnostics?: { [k: string]: number } }[] } | null; err: string | null; busy: boolean }

function diagOf(run: RunLike, name: string): Diag {
  return run.result?.operationResults?.find((o) => o.name === name)?.diagnostics;
}

const j2 = (v: number): string => `${v >= 0 ? "+" : ""}${v.toFixed(2)}`;

function LegRows({ lg }: { lg: ExergyLedger }): JSX.Element {
  const row = (label: ReactNode, v: number, accent?: boolean) => (
    <Group justify="space-between" px="sm" py={4}
      style={{ borderBottom: `1px solid ${GRID}` }}>
      <Text size="sm" fw={accent ? 700 : 400}>{label}</Text>
      <Text size="sm" ff="monospace" fw={accent ? 700 : 400}
        c={accent ? ACCENT : undefined}>
        {j2(v)}
      </Text>
    </Group>
  );
  return (
    <>
      {row(<>enthalpy term <M t="h - h_0" /></>, lg.dh)}
      {row(<>entropy term <M t="T_0\,(s - s_0)" /></>, lg.T0ds)}
      {row(<><M t="b_{\mathrm{ph}} = (h - h_0) - T_0\,(s - s_0)" />, re-added on this page</>,
        lg.rebuilt, true)}
      {row("b_physical, the engine’s own total", lg.b, true)}
    </>
  );
}

/** The chapter's first object: the engine's table of one stream, with the
 *  stream's temperature and pressure as controls. */
function StreamTable({ run, T, P, onT, onP }: {
  run: RunLike; T: number; P: number;
  onT: (v: number) => void; onP: (v: number) => void;
}): JSX.Element {
  const [tDraft, setTDraft] = useState<number>(T);
  const [pDraft, setPDraft] = useState<number>(P);
  const d = diagOf(run, "b_state");
  const lg = rebuildExergy(d);
  return (
    <Box data-exergy-table="" style={BOX}>
      <Box px="sm" pt={6}>
        <OriginMark of={["engine", "page", "assumption"]}
          note="the two terms and the total are the engine's, from the witness run in this browser at the temperature and pressure set here; their re-addition is this page's"
          run={{ mode: "live", case: WITNESS_SHORT, responds: ["stream temperature", "stream pressure"], busy: run.busy }}
          arithmetic="(h - h0) - T0 (s - s0), from the two terms the engine publishes"
          set={["stream temperature", "stream pressure"]} />
      </Box>
      <Group justify="space-between" px="sm" py={6}
        style={{ borderBottom: `2px solid ${GRID}` }}>
        <Text size="xs" c={INK} fw={700} tt="uppercase">
          Physical exergy of a stream of 79/21 N₂/O₂ (mole), SRK  [J/mol]
        </Text>
        <Text size="xs" c={INK}>
          dead state declared by the case:{" "}
          <M t="T_0" /> = {(d?.["T0"] ?? DEAD_T0_K).toFixed(2)} K,{" "}
          <M t="P_0" /> = {((d?.["P0"] ?? DEAD_P0_PA) / 1e5).toFixed(2)} bar
        </Text>
      </Group>
      <Group px="sm" py={6} gap="lg" grow align="flex-start"
        style={{ borderBottom: `1px solid ${GRID}` }}>
        <Box>
          <Text size="sm">stream temperature <M t="T" /> = <Mono>{tDraft.toFixed(0)} K</Mono></Text>
          <Slider min={250} max={600} step={5} value={tDraft}
            onChange={setTDraft} onChangeEnd={onT} label={null} my={4}
            aria-label="stream temperature, K" />
        </Box>
        <Box>
          <Text size="sm">stream pressure <M t="P" /> = <Mono>{pDraft.toFixed(1)} bar</Mono></Text>
          <Slider min={0.5} max={20} step={0.5} value={pDraft}
            onChange={setPDraft} onChangeEnd={onP} label={null} my={4}
            aria-label="stream pressure, bar" />
        </Box>
      </Group>
      {run.busy && !lg && (
        <Group gap={8} px="sm" py={6}><Loader size="xs" />
          <Text size="sm" c="dimmed">the engine is evaluating the state</Text></Group>
      )}
      {run.err && (
        <Alert color="yellow" m={8}>
          The engine did not run here ({run.err}); the table needs the WASM
          build.  The case is tutorials/{EXERGY_WITNESS}.
        </Alert>
      )}
      {lg && <LegRows lg={lg} />}
      <Text size="xs" c={INK} px="sm" py={6}>
        Both terms carry the sign the engine publishes them at.
        {lg && <> The re-addition and the engine’s total agree to
        {" "}{lg.gap.toExponential(1)} J/mol at the published precision:
        <strong> an arithmetic consistency check, not a validation</strong> of
        the property model behind the two terms.</>}
        {" "}Controls: 250 to 600 K (inside the 250 to 1500 K window of the
        ideal-gas heat-capacity records of both components) and 0.5 to 20 bar
        (one gas phase).
      </Text>
    </Box>
  );
}

/** Example 4's control: the reservoir's temperature, the environment fixed. */
function ReservoirKnob() {
  const { Q_kJ, T0_K } = RESERVOIRS;
  const [T, setT] = useState<number>(RESERVOIRS.T_hot_K);
  const B = heatExergy(Q_kJ, T, T0_K);
  return (
    <Box px="sm" py={8} style={BOX}>
      <OriginMark of={["page", "assumption"]} note="Q (1 - T0/T) on this page, at the reservoir temperature set here"
        arithmetic="B_Q = Q (1 - T0/T), with Q = 100 kJ and T0 = 300 K"
        set={["reservoir temperature"]} />
      <Text size="sm" mt={4}>
        reservoir <M t="T" /> = <Mono>{T.toFixed(0)} K</Mono>
        {" "}(environment fixed at <M t="T_0 = 300\ \mathrm{K}" />)
      </Text>
      <Slider min={310} max={1200} step={5} value={T}
        onChange={setT} label={null} my={6} aria-label="reservoir temperature, K" />
      <Text size="sm">
        <M t="B_Q = Q\left(1 - \frac{T_0}{T}\right)" /> ={" "}
        <Mono>{B.toFixed(1)}</Mono> kJ of the {Q_kJ} kJ; Carnot factor{" "}
        <Mono>{(B / Q_kJ).toFixed(3)}</Mono>
      </Text>
    </Box>
  );
}

/** Example 5's control: the environment's temperature, the machine fixed. */
function GouyStodolaKnob() {
  const S_GEN = MACHINE.dS_gen;
  const [T0, setT0] = useState<number>(DEAD_T0_K);
  const w = lostWork(T0, S_GEN);
  return (
    <Box px="sm" py={8} style={BOX}>
      <OriginMark of={["engine", "page", "assumption"]} note="dS_gen is the recorded run of compressor01_air; T0 is set here; the product is this page's"
        run={{ mode: "recorded", case: COMPRESSOR_LEDGER.case, commit: COMPRESSOR_LEDGER.engineCommit }}
        arithmetic="b_destroyed = T0 s_gen, with s_gen the compressor's dS_gen"
        set={["environment temperature"]} />
      <Text size="sm" mt={4}>
        environment <M t="T_0" /> = <Mono>{T0.toFixed(0)} K</Mono>
      </Text>
      <Slider min={250} max={330} step={1} value={T0}
        onChange={setT0} label={null} my={6} aria-label="environment temperature, K" />
      <Text size="sm">
        <M t="b_{\mathrm{destroyed}} = T_0\,s_{\mathrm{gen}}" /> ={" "}
        <Mono>{T0.toFixed(0)} × {S_GEN.toFixed(4)} = {w.toFixed(0)}</Mono> J/mol
      </Text>
      <Text size="xs" c={INK} mt={4}>
        <M t="s_{\mathrm{gen}}" /> is that of {MACHINE.what} of the tutorials,
        {" "}<Mono>{MACHINE.case_}</Mono>, whose recorded run gives{" "}
        <Mono>dS_gen = {MACHINE.dS_gen}</Mono> J/(mol·K), re-checked by every
        regression run.  For a fixed entropy generation, a higher declared
        {" "}<M t="T_0" /> assigns a larger exergy destruction to the same
        irreversibility.  The control re-evaluates the product; the
        compressor, its outlet and its entropy generation are those the case
        computed.
      </Text>
    </Box>
  );
}

// ---- the chapter ------------------------------------------------------------

/** The chapter's sections, as the problems point back to them (by title). */
export const WHAT_IS_EXERGY_STEPS: readonly { n: number; title: string }[] = [
  { n: 1, title: "Physical exergy of a stream" },
  { n: 2, title: "Dead state" },
  { n: 3, title: "Exergy of heat" },
  { n: 4, title: "Exergy destruction" },
  { n: 5, title: "Second-law efficiency" },
  { n: 6, title: "Chemical, kinetic and potential exergy" },
];
const titleOf = (n: number): string => WHAT_IS_EXERGY_STEPS.find((s) => s.n === n)!.title;

export const WHAT_IS_EXERGY_QUIZ: readonly QuizQuestion[] = [
  {
    id: "same-heat", steps: [3],
    q: "Two reservoirs each supply 100 kJ of heat; the environment is at "
      + "300 K.  One reservoir is at 600 K and the other at 350 K.  Which "
      + "heat has the larger exergy?",
    options: [
      "The heat at 350 K, since the reservoir is closer to the environment",
      "Both equally, because the energy supplied is the same",
      "The heat at 600 K: 50 kJ against about 14.3 kJ",
      "It depends on the design of the heat engine, not on the temperatures",
    ],
    correct: 2,
    hint: "Evaluate the Carnot factor 1 - T0/T at each reservoir temperature.",
    hintStep: 3,
    feedback: "Heat received at T brings the entropy Q/T, which must be "
      + "passed on to the environment at T0, so the work obtainable is at "
      + "most Q(1 - T0/T): 100(1 - 300/600) = 50 kJ and 100(1 - 300/350) = "
      + "14.3 kJ.  The energy is the same; its exergy is not.",
  },
  {
    id: "declared-environment", steps: [2],
    q: "Why does the exergy operation require the case to declare a dead "
      + "state, instead of assuming one?",
    options: [
      "Because the exergy of a stream is a property of the stream alone",
      "Because an exergy is a statement about a state and an environment, "
        + "and the environment is a fact of the site, not of the engine",
      "Because the dead state fixes the stream's composition",
      "Because the enthalpy datum needs it",
    ],
    correct: 1,
    hint: "The same heat is worth more work against a winter environment than against a summer one.",
    hintStep: 2,
    feedback: "T0 (and P0 for a stream) is a declaration, not a constant of "
      + "nature: the same state has a different exergy against a different "
      + "environment.  The property operation stops without the block; the "
      + "exergy balance of a steady run takes 298.15 K unless the case "
      + "declares another value, and prints the value it used.",
  },
  {
    id: "compressed-gas", steps: [1],
    q: "An ideal gas is at the environment temperature T0 and at twice "
      + "the environment pressure.  Which term carries its physical exergy?",
    options: [
      "The enthalpy term, which is above the dead-state value",
      "Its temperature, which is above the dead-state value",
      "The entropy term alone: h equals h0 and s is below s0, so "
        + "b = R T0 ln(P/P0)",
      "Neither: its exergy is zero because its temperature equals T0",
    ],
    correct: 2,
    hint: "The enthalpy of an ideal gas depends on temperature alone.",
    hintStep: 1,
    feedback: "The enthalpy of an ideal gas depends on temperature alone, "
      + "so h - h0 is zero, while T0(s - s0) = -R T0 ln(P/P0) is negative: "
      + "the stream absorbs heat from the environment on its reversible "
      + "path to the dead state, and that heat leaves as work.",
  },
  {
    id: "destroyed", steps: [4],
    q: "A real compressor generates entropy S_gen.  What does the "
      + "Gouy-Stodola relation state?",
    options: [
      "Energy is destroyed in proportion to S_gen",
      "Exergy equal to T0 times S_gen is destroyed, while energy is "
        + "conserved",
      "S_gen is recovered as heat in the next unit",
      "The exergy destroyed is independent of the environment temperature",
    ],
    correct: 1,
    hint: "Compare the energy balance and the exergy balance of the same machine.",
    hintStep: 4,
    feedback: "The exergy destroyed is T0 S_gen, in energy units, relative "
      + "to the declared environment.  The energy balance of the machine "
      + "is unchanged: the work that was not recovered leaves as a hotter "
      + "outlet stream.",
  },
  {
    id: "second-law-efficiency", steps: [5], origins: ["engine", "page"],
    q: "An adiabatic compressor is supplied 10 kW of shaft power; its "
      + "exergy balance shows 1.26 kW destroyed and its isentropic "
      + "efficiency is 0.75.  What is its second-law efficiency?",
    options: [
      "0.75, the isentropic efficiency under another name",
      "0.874: one minus the exergy destroyed over the work supplied",
      "0.126, the exergy destroyed over the work supplied",
      "1, because an adiabatic machine loses no heat",
    ],
    correct: 1,
    hint: "The work above the isentropic work heats the outlet stream, and a hotter stream carries exergy.",
    hintStep: 5,
    feedback: "The efficiency is 1 - 1.26/10 = 0.874.  It is above the "
      + "isentropic efficiency because the 2.5 kW in excess of the "
      + "isentropic work is not all destroyed: it raises the outlet "
      + "temperature, and part of it remains in the stream as exergy.",
  },
];

export const WHAT_IS_EXERGY_LIMITS: readonly LessonLimit[] = [
  {
    id: "physical-only",
    title: "Physical exergy only",
    body: "Chemical, kinetic and potential exergy are outside every number "
      + "of this chapter.  A stream at (T0, P0) with a composition different "
      + "from the environment's has zero physical exergy and a chemical "
      + "exergy this chapter does not evaluate.",
  },
  {
    id: "one-phase",
    title: "Single-phase evaluation",
    body: "The exergy operation evaluates the enthalpy and the entropy at "
      + "(T, P, z) and at (T0, P0, z) and performs no phase-equilibrium "
      + "calculation of its own.  The controls of the table stay where the "
      + "air stream is one gas phase.",
  },
  {
    id: "model",
    title: "Dependence on the thermodynamic model",
    body: "The table is the answer of the case's SRK package with the "
      + "catalogue's ideal-gas heat capacities.  Nothing in it is compared "
      + "with a measurement; the agreement of the re-addition with the "
      + "engine's total is arithmetic.",
  },
  {
    id: "recorded",
    title: "Recorded compressor run",
    body: "Examples 5 and 6 quote compressor01_air: its dS_gen from the "
      + "case's golden record and its exergy-balance row from a run of the "
      + "engine at the commit named beside it.  They do not follow the "
      + "controls of the table, and the compressor case uses its own "
      + "property package.",
  },
  {
    id: "lower-bound",
    title: "Lower bound on the exergy destroyed with heat transfer",
    body: "The exergy balance of a steady run takes each heat at the stream "
      + "temperature of the unit that favours it (received at the hottest "
      + "stream, rejected at the coldest), because a case declares a duty "
      + "and not the temperature of its source.  A real source is hotter and "
      + "a real sink colder, so the real destruction is larger.",
  },
];

const EXERGY_OPENING =
  "Exergy is the maximum useful work obtainable when a system, or a transfer of energy, is brought "
  + "reversibly to equilibrium with a specified environment, the dead state, at temperature \\(T_0\\) and "
  + "pressure \\(P_0\\).  Heat \\(Q\\) exchanged at temperature \\(T\\) carries the exergy "
  + "\\(Q\\,(1 - T_0/T)\\); a flowing stream carries the physical exergy "
  + "\\(b_{\\mathrm{ph}} = (h - h_0) - T_0\\,(s - s_0)\\), in J/mol, with \\(h_0\\) and \\(s_0\\) evaluated at "
  + "\\((T_0, P_0)\\) and the stream's own composition.  Energy is conserved and exergy is not: an "
  + "irreversible process destroys \\(T_0\\,S_{\\mathrm{gen}}\\) (the Gouy-Stodola relation), and the "
  + "second-law efficiency of a unit is the fraction of the exergy supplied to it that is not destroyed.  "
  + "The engine evaluates \\(b_{\\mathrm{ph}}\\) in the exergy property operation, against a dead state the "
  + "case declares, and writes an exergy balance of every unit of a steady run.  The table below is that "
  + "operation on a stream of air, run in this browser.";

/** The sections of the chapter, as data: the engine's table first, then one
 *  section per quantity.  Exported so a test can read the sequence. */
export function exergyBlocks(parts: {
  table: ReactNode; stream: ReactNode; dead: ReactNode; heat: ReactNode;
  destruction: ReactNode; efficiency: ReactNode; other: ReactNode;
}): LessonBlock[] {
  const bench = (node: ReactNode): Piece => ({ kind: "bench", node });
  return [
    //  The table stands before its own text: its top is on the first screen.
    { id: "stream", title: titleOf(1), pieces: [bench(parts.table), bench(parts.stream)] },
    { id: "dead-state", title: titleOf(2), pieces: [bench(parts.dead)] },
    { id: "heat", title: titleOf(3), pieces: [bench(parts.heat)] },
    { id: "destruction", title: titleOf(4), pieces: [bench(parts.destruction)] },
    { id: "efficiency", title: titleOf(5), pieces: [bench(parts.efficiency)] },
    { id: "other-terms", title: titleOf(6), pieces: [bench(parts.other)] },
  ];
}

const FIXED_ISO = stateOverrides(ISOTHERMAL_STATE.T_K, ISOTHERMAL_STATE.P_bar);
const FIXED_COLD = stateOverrides(COLD_STATE.T_K, COLD_STATE.P_bar);

export function WhatIsExergyTool(): JSX.Element {
  const [T, setT] = useState<number>(STATE_DEFAULT.T_K);
  const [P, setP] = useState<number>(STATE_DEFAULT.P_bar);
  const liveOv = useMemo(() => stateOverrides(T, P), [T, P]);
  const run = useMethodRun(EXERGY_WITNESS, liveOv, `state-${T}-${P}`, "choupoProps");
  const iso = useMethodRun(EXERGY_WITNESS, FIXED_ISO, "isothermal", "choupoProps");
  const cold = useMethodRun(EXERGY_WITNESS, FIXED_COLD, "cold", "choupoProps");

  const lg = rebuildExergy(diagOf(run, "b_state"));
  const zero = rebuildExergy(diagOf(run, "b_dead"));
  const lgIso = rebuildExergy(diagOf(iso, "b_state"));
  const lgCold = rebuildExergy(diagOf(cold, "b_state"));

  const { Q_kJ, T0_K, T_hot_K, T_warm_K } = RESERVOIRS;
  const bIso = isothermalIdealGasExergy(DEAD_T0_K, ISOTHERMAL_STATE.P_bar * 1e5, DEAD_P0_PA);
  const C = COMPRESSOR_LEDGER;
  const destroyedPage_kW = lostWork(C.T0_K, MACHINE.dS_gen) * C.feed_mol_s / 1000;
  const etaPage = secondLawEfficiency(destroyedPage_kW, C.W_kW);

  // ---- Physical exergy of a stream ------------------------------------------
  const stream = (
    <Stack gap="sm">
      <Para>
        <strong>Definition.</strong> The physical (thermo-mechanical) flow
        exergy of a stream is the maximum useful work obtainable as the
        flowing stream is brought reversibly to <M t="(T_0, P_0)" />,
        exchanging heat with the environment at <M t="T_0" /> only and
        with its composition held fixed:
      </Para>
      <Tex mode="display"
        src="b_{\mathrm{ph}} = (h - h_0) - T_0\,(s - s_0)" />
      <Para>
        with <M t="b_{\mathrm{ph}}" />, <M t="h" /> in J/mol and{" "}
        <M t="s" /> in J/(mol·K) on one basis (molar here), and{" "}
        <M t="h_0" />, <M t="s_0" /> the enthalpy and entropy at{" "}
        <M t="(T_0, P_0)" /> with the stream’s own composition.  It follows
        from the energy and entropy balances of a steady reversible device
        between the stream’s state and the dead state: the work is{" "}
        <M t="h - h_0" /> less the heat <M t="T_0\,(s - s_0)" /> exchanged
        with the environment.
      </Para>
      <Para>
        <strong>As the engine evaluates it.</strong> The exergy property
        operation (<Mono>src/propertyOps/Exergy.cpp</Mono>) calls the
        package’s real-fluid enthalpy and entropy four times, at{" "}
        <M t="(T, P, z)" /> and at <M t="(T_0, P_0, z)" /> with the same
        normalised composition <M t="z" />, and publishes{" "}
        <Mono>dh</Mono> <M t="= h - h_0" />, <Mono>T0ds</Mono>{" "}
        <M t="= T_0\,(s - s_0)" /> and <Mono>b_physical</Mono>, their
        difference, per mole of stream.  Each property is the ideal-gas value
        plus the residual of the equation of state
        (<Mono>src/thermo/ThermoPackage.H</Mono>): in the case run here,
        temperature-dependent ideal-gas heat capacities and the SRK residual.
        The operation performs no phase-equilibrium calculation of its own.
      </Para>
      <Para>
        <strong>The textbook closed form.</strong> For an ideal gas of
        constant heat capacity <M t="c_p" />,
      </Para>
      <Tex mode="display"
        src="b_{\mathrm{ph}} = c_p\left[(T - T_0) - T_0 \ln\frac{T}{T_0}\right] + R\,T_0 \ln\frac{P}{P_0}" />
      <Para>
        with <M t="R" /> the gas constant.  The first bracket is zero at{" "}
        <M t="T = T_0" /> and positive on both sides of it; the second term
        has the sign of <M t="P - P_0" />.  The engine does not use this
        form: its number differs from it by the temperature dependence of{" "}
        <M t="c_p" /> and by the residual of the equation of state
        (Example 2).
      </Para>
      <Para>
        <strong>Sign of the entropy term.</strong>{" "}
        <M t="T_0\,(s - s_0)" /> is the heat the stream exchanges with the
        environment on its reversible path to the dead state.  Positive, it
        is rejected to the environment and <M t="b_{\mathrm{ph}}" /> is
        smaller than the enthalpy drop.  Negative, the stream absorbs heat
        from the environment and the work exceeds the enthalpy drop.  It is
        not always a loss.
      </Para>
      <Para>
        <strong>Sign of the flow exergy.</strong> Unlike the exergy of a
        closed system, the flow exergy of a stream is negative where the
        pressure term outweighs the thermal one below <M t="P_0" />: work must
        be supplied to discharge a sub-atmospheric stream into the
        environment.  The table shows it at 250 K and 0.5 bar.
      </Para>
      <Example n={1} title="The stream of the table, term by term">
        {lg ? (
          <Para>
            At <Mono>{T.toFixed(0)} K</Mono> and <Mono>{P.toFixed(1)} bar</Mono>
            {" "}the engine gives <M t="h - h_0" /> = <Mono>{j2(lg.dh)}</Mono> J/mol
            and <M t="T_0\,(s - s_0)" /> = <Mono>{j2(lg.T0ds)}</Mono> J/mol, so{" "}
            <M t="b_{\mathrm{ph}}" /> = <Mono>{j2(lg.dh)} − ({j2(lg.T0ds)}) = {j2(lg.rebuilt)}</Mono>
            {" "}J/mol; the engine’s own total is <Mono>{j2(lg.b)}</Mono> J/mol.
            {" "}{lg.T0ds >= 0
              ? "The entropy term is positive: the stream rejects heat on its path to the dead state, and its exergy is smaller than its enthalpy drop."
              : "The entropy term is negative: the stream absorbs heat from the environment on its path to the dead state, and its exergy exceeds its enthalpy drop."}
          </Para>
        ) : <Para>The engine’s numbers appear here when the run of the table ends.</Para>}
        <OriginMark of={["engine", "page"]}
          run={{ mode: "live", case: WITNESS_SHORT, responds: ["stream temperature", "stream pressure"], busy: run.busy }}
          arithmetic="the subtraction of the two published terms" />
      </Example>
      <Example n={2} title="A gas compressed at the temperature of the environment">
        <Para>
          An ideal gas at <M t="T_0" /> and pressure <M t="P" /> has{" "}
          <M t="h = h_0" /> (its enthalpy depends on temperature alone) and{" "}
          <M t="s - s_0 = -R\ln(P/P_0) < 0" />, so
        </Para>
        <Tex mode="display" src="b_{\mathrm{ph}} = R\,T_0 \ln\frac{P}{P_0}" />
        <Para>
          At 298.15 K and 2 bar against 1 bar:{" "}
          <Mono>{R_GAS} × 298.15 × ln 2 = {bIso.toFixed(1)}</Mono> J/mol, all
          of it from the entropy term.
          {lgIso && <> The engine, for the air stream at the same state:{" "}
            <M t="h - h_0" /> = <Mono>{j2(lgIso.dh)}</Mono>,{" "}
            <M t="T_0\,(s - s_0)" /> = <Mono>{j2(lgIso.T0ds)}</Mono>,{" "}
            <M t="b_{\mathrm{ph}}" /> = <Mono>{j2(lgIso.b)}</Mono> J/mol.  The
            difference from the closed form,{" "}
            <Mono>{j2(lgIso.b - bIso)}</Mono> J/mol, is the SRK residual: the
            real gas has a small enthalpy change with pressure at constant
            temperature, and its entropy change is not exactly{" "}
            <M t="-R\ln(P/P_0)" />.</>}
        </Para>
        <OriginMark of={["engine", "page"]}
          run={{ mode: "live", case: WITNESS_SHORT, busy: iso.busy }}
          arithmetic="R T0 ln(P/P0) with R = 8.314462618 J/(mol K), T0 = 298.15 K, P/P0 = 2" />
      </Example>
      <Example n={3} title="A stream colder than the environment">
        {lgCold ? (
          <Para>
            At 250 K and 1 bar, against 298.15 K and 1 bar, the engine gives{" "}
            <M t="h - h_0" /> = <Mono>{j2(lgCold.dh)}</Mono> J/mol and{" "}
            <M t="T_0\,(s - s_0)" /> = <Mono>{j2(lgCold.T0ds)}</Mono> J/mol: both
            negative, and <M t="b_{\mathrm{ph}}" /> = <Mono>{j2(lgCold.b)}</Mono>
            {" "}J/mol, positive.  A stream below <M t="T_0" /> can drive a heat
            engine that takes heat from the environment and rejects it to the
            stream; physical exergy is not heat above ambient.
          </Para>
        ) : <Para>The engine’s numbers appear here when its run ends.</Para>}
        <OriginMark of="engine"
          run={{ mode: "live", case: WITNESS_SHORT, busy: cold.busy }} />
      </Example>
    </Stack>
  );

  // ---- Dead state -----------------------------------------------------------
  const dead = (
    <Stack gap="sm">
      <Para>
        <strong>Definition.</strong> The dead state is the state of
        equilibrium with the environment.  The <em>restricted dead state</em>
        {" "}is thermal and mechanical equilibrium only: the stream at{" "}
        <M t="(T_0, P_0)" /> with its composition held fixed.  The complete
        dead state adds chemical equilibrium with an environment of declared
        composition.  <M t="T_0" /> and <M t="P_0" /> are not constants of
        nature: they are the temperature and pressure of the surroundings
        the process finally exchanges with, and the same state has a
        different exergy at another site or season.
      </Para>
      <Para>
        <strong>As the engine takes it.</strong> The property operation and
        the exergy balance of a steady run differ.
        The exergy property operation refuses to run without a{" "}
        <Mono>deadState {"{"} T0; P0; {"}"}</Mono> block: the environment is
        a fact of the case, and no default is supplied.  The exergy balance
        of a steady run (<Mono>src/reporting/SecondLawLedger.cpp</Mono>)
        takes <M t="T_0" /> = 298.15 K unless the energy-balance report
        declares <Mono>T0</Mono>, prints the value it used in{" "}
        <Mono>exergyBalance.meta</Mono>, and uses no <M t="P_0" />: its
        stream term is <M t="H - T_0 S" /> on the elements datum, of which
        only the difference across a unit has a meaning.
      </Para>
      <Para>
        <strong>Value at the dead state.</strong>{" "}
        {zero
          ? <>The second row of the case evaluates the dead state itself:{" "}
            <M t="b_{\mathrm{ph}}" />(restricted dead state) ={" "}
            <Mono>{zero.b.toFixed(2)}</Mono> J/mol, both terms exactly zero. </>
          : <>The second row of the case evaluates the dead state itself. </>}
        The state and the reference are the same state, so this is an{" "}
        <strong>algebraic identity</strong>: a check any correct
        implementation passes, and not a validation, because a wrong formula
        also returns zero when it subtracts a state from itself.  At{" "}
        <M t="(T_0, P_0)" /> with the composition held fixed no
        thermo-mechanical work potential remains; a chemical difference from
        the environment is neither computed nor set to zero.
      </Para>
      {zero && <OriginMark of="engine" note="the b_dead row of the witness run in this browser"
        run={{ mode: "live", case: WITNESS_SHORT, busy: run.busy }} />}
      <Para>
        <strong>Datum independence.</strong>{" "}
        <M t="b_{\mathrm{ph}}" /> is built from <em>differences</em> at
        fixed composition, so additive reference offsets common to both
        states (the enthalpy datum, the <M t="s^\circ_{298}" /> anchors, the
        ideal-mixing line, which depends on composition only, and the 1 bar
        reference-pressure convention) all drop out.  Physical exergy is
        therefore <strong>datum-independent, not model-independent</strong>:
        different thermodynamic models predict different{" "}
        <M t="\Delta h" /> and <M t="\Delta s" /> and hence different
        exergies, and those are differences of physical model, not of
        reference zero.
      </Para>
    </Stack>
  );

  // ---- Exergy of heat -------------------------------------------------------
  const heat = (
    <Stack gap="sm">
      <Para>
        <strong>Definition.</strong> Heat <M t="Q" /> received reversibly at
        temperature <M t="T" /> brings the entropy <M t="Q/T" /> (the
        transfer term of the entropy balance).  Work carries none, so a
        cyclic device that converts this heat to work must pass that entropy
        on to the environment at <M t="T_0" />, as heat{" "}
        <M t="T_0\,Q/T" />.  The remainder is the most work obtainable:
      </Para>
      <Tex mode="display"
        src="B_Q = Q\left(1 - \frac{T_0}{T}\right)" />
      <Para>
        with <M t="Q" /> and <M t="B_Q" /> in J (or W for rates) and both
        temperatures in K.  The factor <M t="1 - T_0/T" /> is the Carnot
        factor: the efficiency of a reversible engine between <M t="T" /> and
        {" "}<M t="T_0" />.  Validity: heat from a reservoir at{" "}
        <em>constant</em> temperature.  It is not the exergy of a stream, and
        not that of a finite body whose temperature changes as it exchanges
        heat, for which the factor is integrated,{" "}
        <M t="B_Q = \int (1 - T_0/T)\,\delta Q" />; the stream relation of the
        first section is that integral with the pressure term.
      </Para>
      <Para>
        <strong>Below the environment’s temperature</strong> the Carnot
        factor is negative: exergy flows opposite to the heat.  Removing
        heat <M t="Q" /> from a space at <M t="T < T_0" /> requires at least
        the work <M t="Q\,(T_0/T - 1)" />, and a cold reservoir is a source
        of work.
      </Para>
      <Para>
        <strong>As the engine evaluates it.</strong> In the exergy balance
        of a steady run each heat item of a unit carries{" "}
        <M t="\dot Q - T_0\,\dot Q/T" />, signed, with <M t="T" /> the
        temperature the entropy balance used: the hottest stream of the unit
        for a heat received, the coldest for a heat rejected, since a case
        declares a duty and not the temperature of its source.  A utility
        that enters and leaves the unit as streams is in the stream terms
        instead.
      </Para>
      <Example n={4} title="The same heat from two reservoirs">
        <Para>
          Two reservoirs at constant temperature each supply{" "}
          <M t="Q = 100\ \mathrm{kJ}" />; the environment is at{" "}
          <M t="T_0 = 300\ \mathrm{K}" />.  At {T_hot_K} K:{" "}
          <M t="B_Q = 100\,(1 - 300/600)" /> ={" "}
          <Mono>{heatExergy(Q_kJ, T_hot_K, T0_K).toFixed(1)}</Mono> kJ.  At{" "}
          {T_warm_K} K: <M t="B_Q = 100\,(1 - 300/350)" /> ={" "}
          <Mono>{heatExergy(Q_kJ, T_warm_K, T0_K).toFixed(1)}</Mono> kJ.  The
          energy supplied is the same; its exergy is not, and as{" "}
          <M t="T" /> falls toward <M t="T_0" /> it goes to zero with no
          energy lost.
        </Para>
        <ReservoirKnob />
      </Example>
    </Stack>
  );

  // ---- Exergy destruction ---------------------------------------------------
  const destruction = (
    <Stack gap="sm">
      <Para>
        <strong>Definition.</strong> The exergy balance of a steady unit is
        the energy balance less <M t="T_0" /> times the entropy balance:
      </Para>
      <Tex mode="display"
        src="\sum_{\mathrm{in}} \dot n\,b \;+\; \sum_k \dot Q_k\left(1 - \frac{T_0}{T_k}\right) \;+\; \dot W \;=\; \sum_{\mathrm{out}} \dot n\,b \;+\; \dot B_{\mathrm{destroyed}}" />
      <Tex mode="display"
        src="B_{\mathrm{destroyed}} = T_0\,S_{\mathrm{gen}} \ge 0" />
      <Para>
        with <M t="\dot n" /> the molar flows (mol/s),{" "}
        <M t="\dot Q_k" /> the heats received at <M t="T_k" />,{" "}
        <M t="\dot W" /> the work received (W) and{" "}
        <M t="S_{\mathrm{gen}}" /> the entropy generated (W/K).  The second
        line is the Gouy–Stodola relation.  Energy is conserved in the real
        process; exergy is destroyed, in energy units, relative to the
        declared environment.
      </Para>
      <Para>
        <strong>As the engine evaluates it.</strong> Two quantities are
        published.  A
        compressor or a turbine publishes the KPI <Mono>dS_gen</Mono>{" "}
        <M t="= s_{\mathrm{out}} - s_{\mathrm{in}}" />, in J/(mol·K)
        (<Mono>src/unitOperations/rotating/Compressor.cpp</Mono>,{" "}
        <Mono>Turbine.cpp</Mono>): the entropy rise of the stream, which
        equals the generation because these machines are adiabatic; a unit
        with heat transfer needs the boundary term as well.  The exergy
        balance of a steady run evaluates, for every unit,{" "}
        <M t="\dot S_{\mathrm{gen}} = \sum_{\mathrm{out}} F s - \sum_{\mathrm{in}} F s - \sum_k \dot Q_k/T_k" />
        {" "}and writes <M t="T_0\,\dot S_{\mathrm{gen}}" /> as{" "}
        <Mono>Ex_destroyed_kW</Mono> in{" "}
        <Mono>reports/balances/exergyBalance_byUnit.csv</Mono>.  With the
        heat temperatures chosen as stated under the exergy of heat, that
        value is a lower bound of the real destruction.  The balance is an
        alarm: it is printed and counted, and it changes neither the
        convergence nor the exit code of the run.
      </Para>
      <Example n={5} title="Exergy destroyed in an air compressor">
        <Para>
          <Mono>{MACHINE.case_}</Mono>: {C.feed_mol_s} mol/s of 79/21
          N₂/O₂ from 298.15 K and 1 bar, {C.W_kW} kW of shaft power,
          isentropic efficiency {C.eta_isentropic}.  The machine’s KPI is{" "}
          <Mono>dS_gen = {MACHINE.dS_gen.toFixed(4)}</Mono> J/(mol·K).  At{" "}
          <M t="T_0" /> = {C.T0_K} K:{" "}
          <Mono>{C.T0_K} × {MACHINE.dS_gen.toFixed(4)} × {C.feed_mol_s} = {(destroyedPage_kW * 1000).toFixed(1)}</Mono>
          {" "}W.  The run’s exergy balance writes{" "}
          <Mono>Ex_destroyed_kW = {C.Ex_destroyed_kW}</Mono>.
        </Para>
        <GouyStodolaKnob />
      </Example>
    </Stack>
  );

  // ---- Second-law efficiency ------------------------------------------------
  const efficiency = (
    <Stack gap="sm">
      <Para>
        <strong>Definition.</strong> The second-law (exergetic) efficiency
        of a unit is the exergy recovered in its product over the exergy
        supplied to drive it,
      </Para>
      <Tex mode="display"
        src="\eta_{\mathrm{II}} = \frac{B_{\mathrm{recovered}}}{B_{\mathrm{supplied}}} = 1 - \frac{B_{\mathrm{destroyed}}}{B_{\mathrm{supplied}}}" />
      <Para>
        dimensionless, between 0 and 1; the second form holds where no exergy
        leaves unused.  A first-law efficiency compares energies of
        different quality; this one compares work equivalents.  What counts
        as supplied and as recovered is a choice that must be stated with
        the value.
      </Para>
      <Para>
        <strong>As the engine evaluates it.</strong> The exergy balance of a
        steady run prints an efficiency only where a driving exergy is
        named (<Mono>src/reporting/SecondLawLedger.cpp</Mono>).  Supplied is
        the work received plus the heat exergy received,{" "}
        <M t="\max(\dot W, 0) + \max(\dot B_Q, 0)" />; where it is positive,{" "}
        <M t="\eta = 1 - \dot B_{\mathrm{destroyed}}/\mathrm{supplied}" />.
        For a unit that delivers work and is supplied none,{" "}
        <M t="\eta = \dot W_{\mathrm{delivered}}/(\dot W_{\mathrm{delivered}} + \dot B_{\mathrm{destroyed}})" />,
        which for an adiabatic turbine is the textbook{" "}
        <M t="\dot W/(\dot n\,(b_{\mathrm{in}} - b_{\mathrm{out}}))" />.  The
        column is left empty where neither applies or the value leaves
        [0, 1].  This differs from the textbook for a heat exchanger between
        two process streams: the textbook ratio, exergy gained by the cold
        stream over exergy given up by the hot one, is not printed, because
        the unit is supplied neither work nor a heat item; its destruction
        is.
      </Para>
      <Example n={6} title="Second-law and isentropic efficiency of the compressor">
        <Para>
          The exergy-balance row of <Mono>{C.case}</Mono>:{" "}
          <Mono>W_kW = {C.W_kW}</Mono>,{" "}
          <Mono>Ex_destroyed_kW = {C.Ex_destroyed_kW}</Mono>,{" "}
          <Mono>efficiency = {C.efficiency.toFixed(4)}</Mono>.  By hand, from
          Example 5: <Mono>1 − {destroyedPage_kW.toFixed(4)}/{C.W_kW} = {etaPage.toFixed(4)}</Mono>.
          {" "}The stream terms of the same row, <Mono>Ex_in_kW = {C.Ex_in_kW}</Mono>
          {" "}and <Mono>Ex_out_kW = {C.Ex_out_kW}</Mono>, are negative because
          they are <M t="H - T_0 S" /> on the elements datum; their
          difference, <Mono>{(C.Ex_out_kW - C.Ex_in_kW).toFixed(3)}</Mono> kW,
          is the exergy the stream gained, and with the feed at{" "}
          <M t="(T_0, P_0)" /> it is the physical exergy of the outlet.
        </Para>
        <Para>
          The isentropic efficiency of the same machine is{" "}
          {C.eta_isentropic}.  The two differ because the{" "}
          {(C.W_kW * (1 - C.eta_isentropic)).toFixed(1)} kW above the
          isentropic work is not all destroyed: it leaves as a hotter outlet,
          and a stream above <M t="T_0" /> carries exergy.  The isentropic
          efficiency compares the machine with a reversible one reaching the
          same pressure; the second-law efficiency charges it only with
          what no later process can recover.
        </Para>
        <OriginMark of={["engine", "page"]}
          run={{ mode: "recorded", case: C.case, commit: C.engineCommit }}
          arithmetic="1 - T0 dS_gen F / W, with T0 = 298.15 K, F = 1 mol/s, W = 10 kW" />
      </Example>
    </Stack>
  );

  // ---- Chemical, kinetic and potential exergy -------------------------------
  const other = (
    <Stack gap="sm">
      <Para>
        <strong>Definitions.</strong> The total exergy of a stream adds to
        the physical part the chemical exergy, the work obtainable as the
        stream at the restricted dead state comes to chemical equilibrium
        with the environment (by reaction to, and diffusion into, the
        environment’s reference substances), and the kinetic and potential
        exergies, equal to the kinetic and potential energies themselves.
      </Para>
      <Para>
        <strong>As the engine treats them.</strong> Chemical exergy is
        refused by name in the exergy operation
        (<Mono>chemical true;</Mono>): it needs a standard-environment model
        (Szargut’s reference substances, or another), which is a curated,
        primary-cited data decision and not a formula to transcribe.  The
        exergy balance of a steady run carries the stream term{" "}
        <M t="H - T_0 S" /> on the elements datum across each unit, reaction
        included, with no dead-state composition, so it gives the exergy
        destroyed in a unit and not the chemical exergy of a stream.
        Kinetic and potential terms are absent from both: streams carry
        neither velocity nor elevation.
      </Para>
      <Title order={5}>Engine surfaces</Title>
      <Box>
        {EXERGY_META.map((m) => (
          <Box key={m.name} px="sm" py={6}
            style={{ borderLeft: `3px solid ${GRID}`, marginBottom: 6 }}>
            <Group justify="space-between">
              <Text size="sm" fw={700}><M t={m.line} /></Text>
              <Text size="xs" c={INK}>{m.what}</Text>
            </Group>
            <Text size="xs" mt={2}><Md s={m.note} /></Text>
            <Text size="xs" c={INK} ff="monospace" mt={2}>{m.cite}</Text>
          </Box>
        ))}
      </Box>
      <Title order={5}>Reporting an exergy value</Title>
      <Box px="sm" py={8} style={{ borderLeft: `3px solid ${ACCENT}` }}>
        {EXERGY_REPORT_ITEMS.map((q) => (
          <Text size="sm" key={q} mb={4}>· <Md s={q} /></Text>
        ))}
      </Box>
    </Stack>
  );

  const doc: LessonDoc = {
    form: "handbook",
    title: "Exergy",
    question: EXERGY_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {lg
            ? <>Air (79/21 N₂/O₂) at {T.toFixed(0)} K and {P.toFixed(1)} bar,
              against {DEAD_T0_K} K and {DEAD_P0_PA / 1e5} bar:{" "}
              <M t="b_{\mathrm{ph}}" /> = <Mono>{j2(lg.b)}</Mono> J/mol.</>
            : <>Air (79/21 N₂/O₂) at {T.toFixed(0)} K and {P.toFixed(1)} bar,
              against {DEAD_T0_K} K and {DEAD_P0_PA / 1e5} bar: the engine is
              evaluating <M t="b_{\mathrm{ph}}" />.</>}
        </Text>
        <OriginMark of="engine"
          run={{ mode: "live", case: WITNESS_SHORT, responds: ["stream temperature", "stream pressure"], busy: run.busy }} />
      </Group>
    ),
    steps: WHAT_IS_EXERGY_STEPS, quiz: WHAT_IS_EXERGY_QUIZ,
    limits: WHAT_IS_EXERGY_LIMITS,
    blocks: exergyBlocks({
      table: <StreamTable run={run} T={T} P={P} onT={setT} onP={setP} />,
      stream, dead, heat, destruction, efficiency, other,
    }),
  };
  return <LessonDocument tool="what-is-exergy" doc={doc} />;
}
