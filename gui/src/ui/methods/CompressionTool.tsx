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
  CompressionTool -- the chapter "Gas compression" (C535, the handbook form;
  the page was "Compressing a gas", DEV.md 4c C442), on the "Hydraulics &
  control" shelf.

  TWO WITNESSES run in the browser (choupoSolve):
    * compressor03_staged_design: air from 1 bar.  LIVE: the three controls of
      the figure (suction temperature, discharge pressure, discharge
      temperature limit) are written into the witness's own declared scalars
      (0/feed `T`, system/flowsheetDict `P_out`, system/postDict
      `maxDischargeT`; the last by this file's own replacement, because the
      witness declares it inline) and the engine solves the case again.  One run gives
      both calculations the chapter treats: the flowsheet unit's single
      adiabatic pass (its KPIs) and the staged design (the sheet
      design/compressor1/compressor).
    * ammonia02_full_plant: the make-up compressor, hydrogen and nitrogen,
      25 -> 245 bar, as shipped, for the real-gas example.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Every state, power, exponent
  and compressibility is read from the run.  The page's arithmetic is the
  closed forms of compression.ts on those numbers (each example names it), and
  the curve drawn between a section's two engine states.  The power for other
  numbers of sections (Example 8) holds the exponent of the engine's section 1;
  at the engine's own number it reproduces the engine's total
  (tests/compression.test.ts holds it).

  The control ranges keep the service inside the centrifugal region of the
  design's machine chart (the lesson's first note; the test recomputes the
  edge from the engine's table).
\*---------------------------------------------------------------------------*/

import { useMemo, useRef, useState, type ReactNode } from "react";

import { Alert, Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import type { RunResult } from "../../adapters/SolverAdapter.js";
import { findDesignSheet } from "../../case/designSheet.js";
import {
  methodCase, useCaseFilesRun, useMethodRun, type DictOverride, type MethodRunState,
} from "../../case/methodRun.js";
import type { CaseFiles } from "../../case/types.js";
import { filesToCaseFiles } from "../../cases/tutorials.js";
import {
  COMPRESSION_REAL_UNIT, COMPRESSION_REAL_WITNESS, COMPRESSION_UNIT, COMPRESSION_WITNESS,
  R_KMOL, aFromN, equalStageRatio, idealWorkFactor, isentropicEfficiency, maxStageRatio,
  polytropicEfficiency, readCompressionSheet, stage, staged,
  type CompressionSheet, type StagedOut,
} from "./compression.js";
import {
  COMPRESSION_LIMITS, COMPRESSION_OPENING, COMPRESSION_QUIZ, COMPRESSION_STEPS,
} from "./compressionLesson.js";
import { KnobSlider, PanelNote } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark, type EngineRun } from "./origin.js";

// ---- The controls: three declared scalars of the witness ---------------------

export interface CompressionKnobs { Tsuction: number; Pout: number; Tlimit: number }

/** The controls of the figure.  Each writes one declared scalar of the witness;
 *  `def` is the witness's own value. */
export const COMPRESSION_KNOBS = [
  { id: "Tsuction", label: "Suction temperature", unit: "K", min: 280, max: 320, step: 1, def: 298.15,
    file: "0/feed", dictKey: "T" },
  { id: "Pout", label: "Discharge pressure", unit: "bar", min: 2, max: 14, step: 0.5, def: 12,
    file: "system/flowsheetDict", dictKey: "P_out" },
  { id: "Tlimit", label: "Discharge temperature limit", unit: "K", min: 400, max: 520, step: 5, def: 450,
    file: "system/postDict", dictKey: "maxDischargeT" },
] as const;

export const DEFAULT_COMPRESSION_KNOBS: CompressionKnobs = {
  Tsuction: COMPRESSION_KNOBS[0].def, Pout: COMPRESSION_KNOBS[1].def, Tlimit: COMPRESSION_KNOBS[2].def,
};

/** The scalar overrides of the two controls whose key opens its own line (suction temperature,
 *  discharge pressure); none at the witness's own values. */
export function compressionOverrides(k: CompressionKnobs): DictOverride[] {
  return COMPRESSION_KNOBS
    .filter((d) => d.id !== "Tlimit" && k[d.id] !== d.def)
    .map((d) => ({ file: d.file, key: d.dictKey, value: k[d.id], unit: d.unit }));
}

/** Write the discharge temperature limit into the witness's postDict.  The witness declares it
 *  inline (`design { maxDischargeT 450.0 K; }`), where methodRun's scalar override, which wants
 *  the key at the start of a line, does not reach; this replaces the number of the ONE
 *  declaration `maxDischargeT <number> K;` and stops when there is not exactly one. */
export function writeDischargeLimit(postDict: string, T: number): string {
  const re = /(\bmaxDischargeT[ \t]+)([-+0-9.eE]+)([ \t]+K[ \t]*;)/g;
  const found = [...postDict.matchAll(re)];
  if (found.length !== 1)
    throw new Error(`the witness declares maxDischargeT ${found.length} times in system/postDict; one is needed`);
  return postDict.replace(re, (_m, a: string, _n: string, c: string) => `${a}${T}${c}`);
}

/** The witness with the service of the controls written into its declared scalars. */
export function compressionCase(k: CompressionKnobs): CaseFiles {
  const base = methodCase(COMPRESSION_WITNESS, compressionOverrides(k));
  const limit = COMPRESSION_KNOBS[2];
  if (k.Tlimit === limit.def) return base;
  const raw = base.rawFiles;
  const post = raw?.[limit.file];
  if (!raw || post === undefined) throw new Error(`the witness carries no ${limit.file}`);
  return filesToCaseFiles(COMPRESSION_WITNESS, { ...raw, [limit.file]: writeDischargeLimit(post, k.Tlimit) });
}

// ---- Small pieces --------------------------------------------------------------

const fx = (v: number | undefined, d: number): string =>
  (v !== undefined && Number.isFinite(v) ? v.toFixed(d) : "—");
const have = (...v: (number | undefined)[]): boolean => v.every((x) => x !== undefined && Number.isFinite(x));

const MONO = { size: "xs", ff: "monospace" } as const;
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

const LIMIT = "var(--mantine-color-orange-6)";
const OVER = "var(--mantine-color-red-6)";
const INK = "var(--mantine-color-text)";
const DIM = "var(--mantine-color-dimmed)";
const STAGED = "var(--mantine-color-blue-6)";

function Waiting({ run, what }: { run: MethodRunState; what: string }): JSX.Element | null {
  if (run.err !== null) {
    return (
      <Alert color="red" variant="light" title="The engine stopped; its message, verbatim">
        <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{run.err}</Text>
      </Alert>
    );
  }
  if (run.busy || run.result === null) {
    return (
      <Group gap="sm" wrap="nowrap" align="center">
        <Loader size="xs" />
        <Text size="xs" c="dimmed">{what}</Text>
      </Group>
    );
  }
  return null;
}

function PanTable({ children }: { children: ReactNode }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder withColumnBorders fz="xs" mt={6}>{children}</Table>
    </Box>
  );
}

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

const PENDING = (
  <Text size="sm" c="dimmed" data-example-pending="">
    The numbers of this example are read from the engine&apos;s run and appear when it has finished.
  </Text>
);

/** One key of a compressor sheet that `readCompressionSheet` does not carry. */
function sheetValue(result: RunResult | null, unit: string, key: string): number | undefined {
  return findDesignSheet(result?.designFiles, unit, "compressor")?.sizing.find((s) => s.key === key)?.value;
}

/** The inputs of compression.ts's `staged` from a sheet: the exponent, efficiency and
 *  compressibility of the engine's section 1, held for every section. */
export function stagedBase(sheet: CompressionSheet, Tcool = sheet.Tin) {
  const s1 = sheet.stages[0]!;
  return {
    Tcool, T1: sheet.Tin, P1: sheet.Pin, P2: sheet.Pout, n: s1.n, Z: s1.Zavg,
    MW: sheet.MW, mdot: sheet.mdot, etaP: s1.etaPoly, mech: sheet.mechLoss,
  };
}

// ---- The figure: temperature against pressure ----------------------------------

/** The compression path: the staged design's sections and intercoolers (solid),
 *  the single adiabatic pass (dashed, end states only), the discharge limit. */
export function PathChart({ sheet, busy }: { sheet: CompressionSheet; busy: boolean }): JSX.Element {
  const W = 560, H = 300, L = 46, Rm = 18, T = 24, B = 36;
  const lo = Math.log10(sheet.Pin), hi = Math.log10(sheet.Pout);
  const Tlo = Math.floor((Math.min(sheet.Tin, ...sheet.stages.map((s) => s.Tin)) - 15) / 50) * 50;
  const Thi = Math.ceil((Math.max(sheet.singlePassTout, sheet.TdischargeLimit, sheet.TdischargeMax) + 15) / 50) * 50;
  const x = (P: number): number => L + (W - L - Rm) * (Math.log10(P) - lo) / (hi - lo);
  const y = (t: number): number => T + (H - T - B) * (1 - (t - Tlo) / (Thi - Tlo));
  const pts: string[] = [];
  sheet.stages.forEach((s) => {
    const m = (s.n - 1) / s.n;
    for (let j = 0; j <= 12; ++j) {
      const P = s.Pin * Math.pow(s.Pout / s.Pin, j / 12);
      //  the end point is the engine's own; between the two the page draws T1 (P/P1)^((n-1)/n)
      const t = j === 12 ? s.Tout : s.Tin * Math.pow(P / s.Pin, m);
      pts.push(`${x(P).toFixed(1)},${y(t).toFixed(1)}`);
    }
  });
  const pTicks = [1, 2, 5, 10, 20, 50, 100, 200].filter((p) => p * 1e5 >= sheet.Pin * 0.999 && p * 1e5 <= sheet.Pout * 1.001);
  const tTicks: number[] = [];
  for (let t = Tlo; t <= Thi + 1e-9; t += (Thi - Tlo) > 300 ? 100 : 50) tTicks.push(t);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" data-compression-path=""
      aria-label="Gas temperature against pressure: staged design and single adiabatic pass"
      style={{ width: "100%", maxWidth: 640, height: "auto", opacity: busy ? 0.55 : 1 }}>
      <line x1={L} y1={H - B} x2={W - Rm} y2={H - B} stroke={DIM} />
      <line x1={L} y1={T} x2={L} y2={H - B} stroke={DIM} />
      {pTicks.map((p) => (
        <g key={p}>
          <line x1={x(p * 1e5)} y1={H - B} x2={x(p * 1e5)} y2={H - B + 4} stroke={DIM} />
          <text x={x(p * 1e5)} y={H - B + 15} fontSize={10} textAnchor="middle" fill={INK}>{p}</text>
        </g>
      ))}
      {tTicks.map((t) => (
        <g key={t}>
          <line x1={L - 4} y1={y(t)} x2={L} y2={y(t)} stroke={DIM} />
          <text x={L - 6} y={y(t) + 3} fontSize={10} textAnchor="end" fill={INK}>{t}</text>
        </g>
      ))}
      <text x={(L + W - Rm) / 2} y={H - 4} fontSize={10} textAnchor="middle" fill={DIM}>
        pressure [bar], logarithmic
      </text>
      <text x={4} y={T - 13} fontSize={10} fill={DIM}>T [K]</text>
      {/* the discharge temperature limit of a section */}
      <line x1={L} y1={y(sheet.TdischargeLimit)} x2={W - Rm} y2={y(sheet.TdischargeLimit)}
        stroke={LIMIT} strokeDasharray="5 3" />
      <text x={L + 6} y={y(sheet.TdischargeLimit) - 4} fontSize={10} fill={LIMIT}>
        limit {fx(sheet.TdischargeLimit, 0)} K
      </text>
      {/* the single adiabatic pass: two engine states, joined by a straight line */}
      <line x1={x(sheet.Pin)} y1={y(sheet.Tin)} x2={x(sheet.Pout)} y2={y(sheet.singlePassTout)}
        stroke={DIM} strokeDasharray="3 3" />
      <circle cx={x(sheet.Pout)} cy={y(sheet.singlePassTout)} r={3.5}
        fill={sheet.singlePassTout > sheet.TdischargeLimit ? OVER : DIM} />
      <text x={x(sheet.Pout) - 6} y={y(sheet.singlePassTout) - 6} fontSize={10} textAnchor="end" fill={INK}>
        single pass {fx(sheet.singlePassTout, 1)} K
      </text>
      {/* the staged design: sections and intercoolers */}
      <polyline points={pts.join(" ")} fill="none" stroke={STAGED} strokeWidth={2} />
      {sheet.stages.map((s, i) => (
        <g key={i}>
          <circle cx={x(s.Pout)} cy={y(s.Tout)} r={3.5} fill={s.Tout > sheet.TdischargeLimit ? OVER : STAGED} />
          {/* clear of the rising branch on the left: beside the point, and under the last one, at the frame */}
          <text x={x(s.Pout) + (i < sheet.stages.length - 1 ? 7 : 2)} y={y(s.Tout) + (i < sheet.stages.length - 1 ? 4 : 17)}
            fontSize={10} textAnchor={i < sheet.stages.length - 1 ? "start" : "middle"} fill={INK}>
            {fx(s.Tout, 1)}
          </text>
        </g>
      ))}
      <circle cx={x(sheet.Pin)} cy={y(sheet.Tin)} r={3.5} fill={INK} />
    </svg>
  );
}

/** Shaft power against the number of sections, on the page's closed forms. */
function PowerBars({ runs, chosen }: { runs: readonly StagedOut[]; chosen: number }): JSX.Element {
  const W = 320, H = 170, L = 44, B = 28, T = 16, Rm = 10;
  const vm = Math.max(...runs.map((r) => r.Wshaft / 1000)) * 1.1;
  const bw = (W - L - Rm) / runs.length;
  const y = (v: number): number => T + (H - T - B) * (1 - v / vm);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Shaft power against the number of sections"
      style={{ width: "100%", maxWidth: 380, height: "auto" }}>
      <line x1={L} y1={H - B} x2={W - Rm} y2={H - B} stroke={DIM} />
      <line x1={L} y1={T} x2={L} y2={H - B} stroke={DIM} />
      {runs.map((r, i) => {
        const v = r.Wshaft / 1000;
        return (
          <g key={i}>
            <rect x={L + i * bw + 5} y={y(v)} width={bw - 10} height={H - B - y(v)}
              fill={STAGED} opacity={i + 1 === chosen ? 1 : 0.4} />
            <text x={L + i * bw + bw / 2} y={H - B + 14} fontSize={10} textAnchor="middle" fill={INK}>{i + 1}</text>
            <text x={L + i * bw + bw / 2} y={y(v) - 3} fontSize={9} textAnchor="middle" fill={INK}>{fx(v, 0)}</text>
          </g>
        );
      })}
      <text x={4} y={T - 4} fontSize={9} fill={DIM}>kW</text>
      <text x={(L + W - Rm) / 2} y={H - 2} fontSize={9} textAnchor="middle" fill={DIM}>number of sections</text>
    </svg>
  );
}

// ---- The chapter -----------------------------------------------------------------

export function CompressionTool(): JSX.Element {
  const [knobs, setKnobs] = useState<CompressionKnobs>(DEFAULT_COMPRESSION_KNOBS);
  const runKey = JSON.stringify(knobs);
  const air = useCaseFilesRun(() => compressionCase(knobs), runKey, "choupoSolve");
  const real = useMethodRun(COMPRESSION_REAL_WITNESS, [], "shipped", "choupoSolve");

  //  While a new run is in flight the figure keeps the previous one, dimmed.
  const lastAir = useRef<RunResult | null>(null);
  if (air.result) lastAir.current = air.result;
  const airResult = air.result ?? lastAir.current;

  const airSheet = useMemo(
    () => airResult ? readCompressionSheet(airResult.designFiles, COMPRESSION_UNIT) : null, [airResult]);
  const realSheet = useMemo(
    () => real.result ? readCompressionSheet(real.result.designFiles, COMPRESSION_REAL_UNIT) : null,
    [real.result]);
  const sh = airSheet !== null && !("error" in airSheet) ? airSheet : null;
  const rg = realSheet !== null && !("error" in realSheet) ? realSheet : null;
  const k = airResult?.kpis?.[COMPRESSION_UNIT] ?? {};

  const run: EngineRun = {
    mode: "live", case: COMPRESSION_WITNESS, responds: ["the three controls of the figure"],
    busy: air.busy, runKey,
  };
  const realRun: EngineRun = { mode: "live", case: COMPRESSION_REAL_WITNESS };
  const marks = (arithmetic: string): JSX.Element => (
    <>
      <OriginMark of={["engine", "assumption"]} run={run} set={["the three controls of the figure"]} />
      <OriginMark of="page" arithmetic={arithmetic} />
    </>
  );

  // ---- the figure and its controls ------------------------------------------------
  const s1 = sh?.stages[0];
  const figure = (
    <Box data-compression-bench="">
      <Box style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(min(240px, 100%), 1fr))" }}>
        <Stack gap={8} style={{ maxWidth: 300 }}>
          <OriginMark of="assumption" set={["suction temperature, discharge pressure, discharge temperature limit"]} />
          {COMPRESSION_KNOBS.map((d) => (
            <KnobSlider key={d.id} knob={d} value={knobs[d.id]}
              onChange={(v) => setKnobs((p) => ({ ...p, [d.id]: Math.min(d.max, Math.max(d.min, v)) }))} />
          ))}
          <PanelNote>
            {sh && s1 && have(k["F"], k["eta_isen"])
              ? <>Air, {fx(k["F"]! * 3600, 0)} kmol/h, suction at {fx(sh.Pin / 1e5, 2)} bar.  Single pass:
                isentropic efficiency {fx(k["eta_isen"], 2)}.  Staged design: polytropic efficiency
                {" "}{fx(s1.etaPoly, 2)} per section; the intercoolers return the gas to the suction
                temperature.</>
              : <>The flow, the suction pressure and the two efficiencies are read from the engine&apos;s run.</>}
          </PanelNote>
        </Stack>
        <Stack gap={6} style={{ gridColumn: "span 2", minWidth: 0 }}>
          <OriginMark of={["engine", "page"]} run={run}
            arithmetic="the curve between the two engine states of a section, T1 (P/P1)^((n-1)/n) with the section's n; the straight line of the single pass" />
          {sh ? <PathChart sheet={sh} busy={air.busy} /> : (
            <Text size="sm" c="dimmed" data-figure-pending="">
              Temperature against pressure for the staged design and the single adiabatic pass: drawn from
              the engine&apos;s run when it has finished.
            </Text>
          )}
          {sh && (
            <PanTable>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>engine result</Table.Th><Table.Th>staged design</Table.Th>
                  <Table.Th>single adiabatic pass</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                <Table.Tr>
                  <Table.Td>sections</Table.Td>
                  <Table.Td>{sh.nStages}, ratio {fx(sh.rStage, 4)} each</Table.Td>
                  <Table.Td>1, ratio {fx(sh.Pout / sh.Pin, 2)}</Table.Td>
                </Table.Tr>
                <Table.Tr>
                  <Table.Td>hottest discharge [K]</Table.Td>
                  <Table.Td>{fx(sh.TdischargeMax, 1)}</Table.Td>
                  <Table.Td style={{ color: sh.singlePassTout > sh.TdischargeLimit ? OVER : undefined }}>
                    {fx(sh.singlePassTout, 1)}
                  </Table.Td>
                </Table.Tr>
                <Table.Tr>
                  <Table.Td>shaft power [kW]</Table.Td>
                  <Table.Td>{fx(sh.powerShaft, 1)}</Table.Td>
                  <Table.Td>{fx(sh.singlePassPower, 1)}</Table.Td>
                </Table.Tr>
                <Table.Tr>
                  <Table.Td>heat removed between sections [kW]</Table.Td>
                  <Table.Td>{fx(sh.Qintercoolers, 1)}</Table.Td>
                  <Table.Td>0</Table.Td>
                </Table.Tr>
              </Table.Tbody>
            </PanTable>
          )}
        </Stack>
      </Box>
    </Box>
  );

  // ---- Example 1: the isentropic path of the single pass ---------------------------
  const T1 = k["T_in"], T2s = k["T_out_isen"], r = k["ratio"], Wisen = k["W_isen"], F = k["F"];
  const aUnit = have(T1, T2s, r) ? Math.log(T2s! / T1!) / Math.log(r!) : undefined;
  const Rs = sh ? R_KMOL / sh.MW : undefined;
  const exampleIsentropic = (
    <Example n={1} title="Isentropic discharge temperature, work and head of the single pass">
      {marks("a = ln(T2s/T1)/ln r;  k_eff = 1/(1 - a);  head = W_isen/(mass flow);  textbook head = R_s T1 (r^a - 1)/a")}
      {!(have(T1, T2s, r, Wisen, F, aUnit, Rs) && sh) ? PENDING : (
        <>
          <Text size="sm">
            The unit finds the temperature at {fx(sh.Pout / 1e5, 2)} bar that has the entropy of the suction
            state ({fx(T1, 2)} K, {fx(sh.Pin / 1e5, 2)} bar): T2s = {fx(T2s, 2)} K.  The isentropic power is
            {" "}{fx(Wisen! / 1000, 1)} kW for {fx(F! * 1000, 2)} mol/s.
          </Text>
          <Text {...MONO} data-example-arithmetic="">
            w_s = {fx(Wisen! / (F! * 1000), 1)} J/mol;  isentropic head = {fx(Wisen! / sh.mdot, 0)} J/kg;
            {" "}a = ln({fx(T2s, 2)}/{fx(T1, 2)})/ln {fx(r, 3)} = {fx(aUnit, 4)};  k_eff = {fx(1 / (1 - aUnit!), 3)};
            {" "}textbook head with a = {fx(Rs! * T1! * (Math.pow(r!, aUnit!) - 1) / aUnit!, 0)} J/kg.
          </Text>
          <Text size="sm">
            The textbook expression evaluated with the engine&apos;s exponent differs from the engine&apos;s
            enthalpy difference by {fx(100 * (Rs! * T1! * (Math.pow(r!, aUnit!) - 1) / aUnit! / (Wisen! / sh.mdot) - 1), 2)} %:
            the heat capacity of the gas is not constant between {fx(T1, 0)} and {fx(T2s, 0)} K.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 2: the discharge of the single pass ----------------------------------
  const eta = k["eta_isen"], Wshaft = k["W_shaft"], T2 = k["T_out"], dS = k["dS_gen"];
  const T2text = have(T1, r, aUnit, eta) ? T1! * (1 + (Math.pow(r!, aUnit!) - 1) / eta!) : undefined;
  const exampleDischarge = (
    <Example n={2} title="Work and discharge temperature of the single adiabatic pass">
      {marks("w = w_s/eta_s;  textbook T2 = T1 [1 + (r^a - 1)/eta_s] with a of Example 1")}
      {!have(eta, Wshaft, Wisen, T2, T2text, dS, F) ? PENDING : (
        <>
          <Text {...MONO} data-example-arithmetic="">
            W = {fx(Wisen! / 1000, 1)} kW / {fx(eta, 2)} = {fx(Wisen! / eta! / 1000, 1)} kW;  engine W_shaft =
            {" "}{fx(Wshaft! / 1000, 1)} kW;  h2 - h1 = {fx(Wshaft! / (F! * 1000), 1)} J/mol;
            {" "}engine T2 = {fx(T2, 2)} K;  textbook T2 = {fx(T2text, 2)} K.
          </Text>
          <Text size="sm">
            The engine&apos;s discharge, from the inversion of the package&apos;s enthalpy, is
            {" "}{fx(Math.abs(T2text! - T2!), 2)} K {T2! <= T2text! ? "below" : "above"} the
            constant-heat-capacity formula.  Entropy generated: {fx(dS, 3)} J/(mol K).
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 3: section 1 of the staged design from the polytropic relations -------
  const mine = sh && s1 ? stage({ T1: s1.Tin, r: s1.ratio, n: s1.n, Z: s1.Zavg, MW: sh.MW,
    mdot: sh.mdot, etaP: s1.etaPoly, mech: sh.mechLoss }) : null;
  const row3 = (what: string, eng: number, page: number, d: number, unit: string): JSX.Element => (
    <Table.Tr key={what}>
      <Table.Td>{what}</Table.Td>
      <Table.Td>{fx(eng, d)} {unit}</Table.Td>
      <Table.Td>{fx(page, d)} {unit}</Table.Td>
    </Table.Tr>
  );
  const examplePolytropic = (
    <Example n={3} title="Head, discharge temperature and power of section 1 from the polytropic relations">
      <OriginMark of={["engine", "assumption"]} run={run} set={["the three controls of the figure"]} />
      <OriginMark of={["page", "reference"]}
        note="Brown (2005) Eqs 2.73, 2.78 and 5.16 evaluated on this page with the sheet's inlet state, ratio, exponent, efficiency and compressibility" />
      {!(sh && s1 && mine) ? PENDING : (
        <>
          <Text {...MONO} data-example-arithmetic="">
            T1 = {fx(s1.Tin, 2)} K;  r = {fx(s1.ratio, 4)};  n = {fx(s1.n, 5)};  (n-1)/n = {fx(mine.m, 4)};
            {" "}Z = {fx(s1.Zavg, 4)};  R_s = {fx(Rs, 2)} J/(kg K);  eta_p = {fx(s1.etaPoly, 3)};
            {" "}mass flow = {fx(sh.mdot, 4)} kg/s;  f_m = {fx(sh.mechLoss, 3)}.
          </Text>
          <PanTable>
            <Table.Thead>
              <Table.Tr><Table.Th>section 1</Table.Th><Table.Th>engine sheet</Table.Th><Table.Th>this page</Table.Th></Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {row3("discharge temperature", s1.Tout, mine.T2, 2, "K")}
              {row3("polytropic head", s1.head, mine.head, 0, "J/kg")}
              {row3("shaft power", s1.power, mine.Wshaft / 1000, 2, "kW")}
            </Table.Tbody>
          </PanTable>
          <Text size="sm">
            The two columns are the same relations, so they agree to the digits the sheet prints; the
            exponent is the engine&apos;s, from a = {fx(aFromN(s1.n, s1.etaPoly), 4)} of the package&apos;s
            isentropic path of this section.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 4: the two efficiencies -----------------------------------------------
  const aSec = s1 ? aFromN(s1.n, s1.etaPoly) : undefined;
  const one = sh ? staged({ ...stagedBase(sh), N: 1 }) : null;
  const exampleEfficiencies = (
    <Example n={4} title="Isentropic efficiency of a section and of the whole ratio at the same polytropic efficiency">
      {marks("eta_s = (r^a - 1)/(r^(a/eta_p) - 1) with a of section 1;  its inverse by bisection;  one section over the whole ratio at the exponent of section 1")}
      {!(sh && s1 && one && have(aSec, eta)) ? PENDING : (
        <>
          <Text {...MONO} data-example-arithmetic="">
            a = {fx(aSec, 4)};  eta_p = {fx(s1.etaPoly, 3)};  eta_s at the section ratio {fx(s1.ratio, 4)} =
            {" "}{fx(isentropicEfficiency(s1.ratio, aSec!, s1.etaPoly), 3)};  eta_s at the overall ratio
            {" "}{fx(sh.Pout / sh.Pin, 2)} = {fx(isentropicEfficiency(sh.Pout / sh.Pin, aSec!, s1.etaPoly), 3)};
            {" "}eta_p equivalent to the unit&apos;s eta_s = {fx(eta, 2)} over the overall ratio =
            {" "}{fx(polytropicEfficiency(sh.Pout / sh.Pin, aSec!, eta!), 3)}.
          </Text>
          <Text size="sm">
            One section over the whole ratio at the polytropic {fx(s1.etaPoly, 2)} would take
            {" "}{fx(one.Wshaft / 1000, 1)} kW (this page, with the 1 % mechanical loss); the flowsheet unit, at an
            isentropic {fx(eta, 2)}, takes {fx(sh.singlePassPower, 1)} kW (engine).  The staged design takes
            {" "}{fx(sh.powerShaft, 1)} kW in {sh.nStages} section{sh.nStages === 1 ? "" : "s"}
            {sh.powerShaft > sh.singlePassPower
              ? ", more than the single pass: the two are declared on different efficiency bases, and at this ratio that difference exceeds what intercooling saves."
              : "."}
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 5: the ratio limit and the number of sections ----------------------------
  const mSec = s1 ? (s1.n - 1) / s1.n : undefined;
  const rMax = sh && have(mSec) ? maxStageRatio(sh.Tin, sh.TdischargeLimit, mSec!) : undefined;
  const nMin = sh && have(rMax) ? Math.max(1, Math.ceil(Math.log(sh.Pout / sh.Pin) / Math.log(rMax!) - 1e-12)) : undefined;
  const exampleLimit = (
    <Example n={5} title="Largest ratio of a section and least number of sections">
      {marks("r_max = (T_lim/T1)^(n/(n-1));  N_min = ceil(ln R/ln r_max), with the exponent of section 1")}
      {!(sh && have(mSec, rMax, nMin)) ? PENDING : (
        <>
          <Text {...MONO} data-example-arithmetic="">
            r_max = ({fx(sh.TdischargeLimit, 0)}/{fx(sh.Tin, 2)})^(1/{fx(mSec, 4)}) = {fx(rMax, 3)};
            {" "}ln R/ln r_max = {fx(Math.log(sh.Pout / sh.Pin) / Math.log(rMax!), 3)};  N_min = {nMin};
            {" "}engine: {sh.nStages} section{sh.nStages === 1 ? "" : "s"}, ratio {fx(sh.rStage, 4)},
            hottest discharge {fx(sh.TdischargeMax, 2)} K.
          </Text>
          <Text size="sm">
            {nMin === sh.nStages
              ? "The closed form and the engine's search give the same number of sections."
              : "The engine's search, which includes the cooler pressure drops and the exponent of each section, gives a different number from the closed form."}
            {" "}The single adiabatic pass discharges at {fx(sh.singlePassTout, 1)} K,
            {sh.singlePassTout > sh.TdischargeLimit ? " above" : " within"} the limit of {fx(sh.TdischargeLimit, 0)} K.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 6: the real gas -----------------------------------------------------------
  const exampleRealGas = (
    <Example n={6} title="Compressibility, exponent and enthalpy closure of a hydrogen-nitrogen make-up compressor">
      <OriginMark of="engine" run={realRun} />
      <OriginMark of="page" arithmetic="head at Z = 1: the polytropic head with the sheet's exponent and the compressibility set to 1;  a = eta_p (n-1)/n;  k_eff = 1/(1 - a)" />
      {!rg ? PENDING : (
        <>
          <Text size="sm">
            Unit {rg.unit} of an ammonia plant, as shipped (not moved by the controls of the figure):
            {" "}{fx(rg.Pin / 1e5, 0)} to {fx(rg.Pout / 1e5, 0)} bar in {rg.nStages} sections, molar mass
            {" "}{fx(rg.MW, 3)} kg/kmol.
          </Text>
          <PanTable>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>section</Table.Th><Table.Th>ratio</Table.Th><Table.Th>n</Table.Th>
                <Table.Th>a</Table.Th><Table.Th>k_eff</Table.Th><Table.Th>Z mean</Table.Th>
                <Table.Th>T out [K]</Table.Th>
                <Table.Th>head, engine [J/kg]</Table.Th><Table.Th>head at Z = 1 [J/kg]</Table.Th>
                <Table.Th>shaft [kW]</Table.Th><Table.Th>closure [%]</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {rg.stages.map((s, i) => {
                const ideal = stage({ T1: s.Tin, r: s.ratio, n: s.n, Z: 1, MW: rg.MW,
                  mdot: rg.mdot, etaP: s.etaPoly, mech: rg.mechLoss });
                const a = aFromN(s.n, s.etaPoly);
                const dh = sheetValue(real.result, COMPRESSION_REAL_UNIT, `stage${i + 1}_dhCheck`);
                return (
                  <Table.Tr key={i}>
                    <Table.Td>{i + 1}</Table.Td><Table.Td>{fx(s.ratio, 4)}</Table.Td>
                    <Table.Td>{fx(s.n, 4)}</Table.Td><Table.Td>{fx(a, 4)}</Table.Td>
                    <Table.Td>{fx(1 / (1 - a), 3)}</Table.Td><Table.Td>{fx(s.Zavg, 4)}</Table.Td>
                    <Table.Td>{fx(s.Tout, 2)}</Table.Td>
                    <Table.Td>{fx(s.head, 0)}</Table.Td><Table.Td>{fx(ideal.head, 0)}</Table.Td>
                    <Table.Td>{fx(s.power, 0)}</Table.Td>
                    <Table.Td>{dh === undefined ? "—" : `${dh >= 0 ? "+" : ""}${fx(100 * dh, 2)}`}</Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </PanTable>
          <Text size="sm">
            The engine&apos;s head over the head at Z = 1 is the mean compressibility of the section.  The
            closure is the polytropic gas power against the package&apos;s enthalpy rise between the
            section&apos;s two states (sheet key stageN_dhCheck).
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 7: the sections of the engine's design -------------------------------------
  const exampleSections = (
    <Example n={7} title="Sections of the staged design and the ratio per section">
      {marks("R^(1/N);  the common ratio with the cooler drops by bisection (compression.ts, the engine's own procedure)")}
      {!sh ? PENDING : (
        <>
          <PanTable>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>section</Table.Th><Table.Th>ratio</Table.Th>
                <Table.Th>P in [bar]</Table.Th><Table.Th>P out [bar]</Table.Th>
                <Table.Th>T in [K]</Table.Th><Table.Th>T out [K]</Table.Th>
                <Table.Th>n</Table.Th><Table.Th>head [J/kg]</Table.Th><Table.Th>shaft [kW]</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {sh.stages.map((s, i) => (
                <Table.Tr key={i}>
                  <Table.Td>{i + 1}</Table.Td><Table.Td>{fx(s.ratio, 4)}</Table.Td>
                  <Table.Td>{fx(s.Pin / 1e5, 4)}</Table.Td><Table.Td>{fx(s.Pout / 1e5, 4)}</Table.Td>
                  <Table.Td>{fx(s.Tin, 2)}</Table.Td><Table.Td>{fx(s.Tout, 2)}</Table.Td>
                  <Table.Td>{fx(s.n, 5)}</Table.Td><Table.Td>{fx(s.head, 0)}</Table.Td>
                  <Table.Td>{fx(s.power, 2)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </PanTable>
          <Text {...MONO} data-example-arithmetic="">
            R = {fx(sh.Pout / sh.Pin, 3)};  N = {sh.nStages};  R^(1/N) = {fx(Math.pow(sh.Pout / sh.Pin, 1 / sh.nStages), 4)};
            {" "}engine ratio per section = {fx(sh.rStage, 4)};  this page, by bisection with the cooler drops =
            {" "}{fx(sh.nStages === 1 ? sh.Pout / sh.Pin : equalStageRatio(sh.Pin, sh.Pout, sh.nStages), 4)}.
          </Text>
          <Text size="sm">
            {sh.nStages === 1
              ? "One section: no intercooler and no pressure drop to recover."
              : `Each section starts at the pressure the preceding cooler leaves; the ${sh.nStages - 1} intercooler${sh.nStages === 2 ? "" : "s"} remove${sh.nStages === 2 ? "s" : ""} ${fx(sh.Qintercoolers, 1)} kW in total.`}
            {" "}Total shaft power {fx(sh.powerShaft, 1)} kW.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 8: power against the number of sections ------------------------------------
  const runs = useMemo(
    () => (sh ? [1, 2, 3, 4, 5, 6].map((N) => staged({ ...stagedBase(sh), N })) : []), [sh]);
  const examplePower = (
    <Example n={8} title="Shaft power for one to six sections">
      {marks("each section by the relations of Example 3 at the exponent of the engine's section 1, with the cooler drops;  drop-free ratio N (R^(m/N) - 1)/(R^m - 1)")}
      {!(sh && runs.length > 0 && have(mSec)) ? PENDING : (
        <>
          <Box style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(min(280px, 100%), 1fr))" }}>
            <PowerBars runs={runs} chosen={sh.nStages} />
            <PanTable>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>N</Table.Th><Table.Th>ratio</Table.Th><Table.Th>hottest [K]</Table.Th>
                  <Table.Th>shaft [kW]</Table.Th><Table.Th>W_N/W_1</Table.Th><Table.Th>drop-free</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {runs.map((x, i) => (
                  <Table.Tr key={i} style={{ fontWeight: i + 1 === sh.nStages ? 700 : undefined }}>
                    <Table.Td>{i + 1}</Table.Td><Table.Td>{fx(x.rStage, 4)}</Table.Td>
                    <Table.Td style={{ color: x.Tmax > sh.TdischargeLimit ? OVER : undefined }}>{fx(x.Tmax, 1)}</Table.Td>
                    <Table.Td>{fx(x.Wshaft / 1000, 1)}</Table.Td>
                    <Table.Td>{fx(x.Wshaft / runs[0]!.Wshaft, 3)}</Table.Td>
                    <Table.Td>{fx(idealWorkFactor(sh.Pout / sh.Pin, mSec!, i + 1) / idealWorkFactor(sh.Pout / sh.Pin, mSec!, 1), 3)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </PanTable>
          </Box>
          <Text size="sm">
            Bold row and solid bar: the engine&apos;s number of sections, {sh.nStages}, for which the engine
            prints {fx(sh.powerShaft, 1)} kW.  A discharge above the limit of {fx(sh.TdischargeLimit, 0)} K
            is in red.  Continuous cooling would need {fx(mSec! * Math.log(sh.Pout / sh.Pin) / (Math.pow(sh.Pout / sh.Pin, mSec!) - 1), 3)} of
            the power of one section.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 9: a warmer cooler return ----------------------------------------------------
  const warm = sh ? staged({ ...stagedBase(sh, sh.Tin + 20), N: sh.nStages }) : null;
  const cool = sh ? runs[sh.nStages - 1] ?? null : null;
  const exampleWarm = (
    <Example n={9} title="Intercoolers that return the gas 20 K above the first suction temperature">
      {marks("the sections of Example 8 at the engine's number of sections, the second and later ones starting 20 K warmer")}
      {!(sh && warm && cool) ? PENDING : sh.nStages === 1 ? (
        <Text size="sm">The design of the current service has one section and no intercooler.</Text>
      ) : (
        <>
          <Text {...MONO} data-example-arithmetic="">
            return at {fx(sh.Tin, 2)} K: {fx(cool.Wshaft / 1000, 1)} kW, hottest discharge {fx(cool.Tmax, 1)} K;
            {" "}return at {fx(sh.Tin + 20, 2)} K: {fx(warm.Wshaft / 1000, 1)} kW, hottest discharge {fx(warm.Tmax, 1)} K;
            {" "}increase {fx(100 * (warm.Wshaft / cool.Wshaft - 1), 1)} %.
          </Text>
          <Text size="sm">
            The first section is unchanged; each later section takes {fx(100 * 20 / sh.Tin, 1)} % more power, in
            proportion to its absolute suction temperature, and discharges hotter
            {warm.Tmax > sh.TdischargeLimit ? `, above the limit of ${fx(sh.TdischargeLimit, 0)} K` : ""}.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- the chapter: one section per quantity or method, titled by it -------------------------
  const bench = (node: ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: COMPRESSION_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "path", title: COMPRESSION_STEPS[0]!.title, pieces: [bench(figure), { kind: "step", n: 1 }] },
    section("isentropic-work", 2, bench(exampleIsentropic)),
    section("isentropic-efficiency", 3, bench(exampleDischarge)),
    section("polytropic-head", 4, bench(examplePolytropic)),
    section("efficiencies", 5, bench(exampleEfficiencies)),
    section("discharge-temperature", 6, bench(exampleLimit)),
    section("real-gas", 7, bench(exampleRealGas)),
    section("staging", 8, bench(exampleSections)),
    section("power-saved", 9, bench(examplePower), bench(exampleWarm)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Gas compression: work, head, efficiency and staging",
    question: COMPRESSION_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {sh
            ? <>The service of the figure: {sh.nStages} section{sh.nStages === 1 ? " takes" : "s take"}
              {" "}{fx(sh.powerShaft, 1)} kW at the shaft and discharge at {fx(sh.TdischargeMax, 1)} K at most;
              one adiabatic pass takes {fx(sh.singlePassPower, 1)} kW and discharges at
              {" "}{fx(sh.singlePassTout, 1)} K.</>
            : <>The numbers of the service of the figure are read from the engine&apos;s run and appear when
              it has finished.</>}
        </Text>
        <OriginMark of="engine" run={run} />
      </Group>
    ),
    steps: COMPRESSION_STEPS, quiz: COMPRESSION_QUIZ, limits: COMPRESSION_LIMITS,
    blocks,
  };
  const alerts = (
    <>
      <Waiting run={air} what="choupoSolve is solving the air compressor in this browser" />
      {airSheet && "error" in airSheet && (
        <Alert color="red" variant="light" title="The sheet could not be read">
          <Text size="xs" ff="monospace">{airSheet.error}</Text>
        </Alert>
      )}
      <Waiting run={real} what="choupoSolve is solving the ammonia plant in this browser" />
      {realSheet && "error" in realSheet && (
        <Alert color="red" variant="light" title="The sheet could not be read">
          <Text size="xs" ff="monospace">{realSheet.error}</Text>
        </Alert>
      )}
    </>
  );
  return <LessonDocument tool="compression" doc={doc} alerts={alerts} />;
}
