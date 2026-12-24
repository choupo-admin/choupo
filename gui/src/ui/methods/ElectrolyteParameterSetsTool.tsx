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
  ElectrolyteParameterSetsTool -- "Parameter sets and solubility", chapter 3 of
  the section "Electrolyte activity models" (C704).

  THE TASK: show that a parameter set declares its ion pairs AND its solubility
  constants, and that mixing sets counts one attraction twice, on the
  solubility of gypsum at 25 C, from pure water to 6 mol/kg of NaCl.

  WHAT IS THE ENGINE'S.  Four runs of `speciate` with `equilibrate { minerals
  ( gypsum ); }` (parameter sets A, B, C on pitzerHMW; D on Davies), the
  amount of gypsum that precipitates, and the two sentences the engine prints
  about the complexes left out and the constant the saturation index is on.
  RECORDED (C1060): gypsum on extendedUNIQUAC/Leal2025 at 25 C, and in NaCl at
  35 C on three models, beside the measurements.
  WHAT IS THE PAGE'S: the catalogue records read as text (the declarations are
  shown, two of them taken out to make states A and B), and ONE subtraction,
  the solubility as the total offered less what precipitated.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Checkbox, Group, Select, Stack, Table, Text, Title } from "@mantine/core";

import { useCaseFilesRun } from "../../case/methodRun.js";
import { filesToCaseFiles } from "../../cases/tutorials.js";
import { ink } from "../../theme/inks.js";
import { OriginMark } from "./origin.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  GYPSUM_STATES, GYP_CASE_NAME, GYP_NACL_SHOWN, GYP_TOTAL, chemistryNote, constantNote, daviesNote, legacyNote,
  declaredList, gypsumCaseFiles, gypsumConstants, pairRaw, solubility, DECLARING_PAIRS, type GypRun, type GypsumState,
} from "./electrolyteParameterSetsData.js";
import { EP_LIMITS, EP_OPENING, EP_PROBLEMS, EP_STEPS, type EpProblem } from "./electrolyteParameterSetsLesson.js";
import { BrineFigure } from "./ElectrolyteSolubilityFigures.js";
import {
  CROSSED, LINES, SOURCES, WATER_25, ZEN_COUNT, ZEN_WATER, off, solubilityOf, zenMean,
} from "./electrolyteSolubilityFacts.js";
import { Frame } from "./figureMarks.js";
import { Panel, Plot, Status, Wide, fmt, type Line, type SeriesStyle } from "./ElectrolyteModelsTool.js";

const GRID = "var(--mantine-color-default-border)";

const styles = (): Record<GypsumState, SeriesStyle> => ({
  A: { key: "A", label: "A: pairs and coefficients", color: ink("error") },
  B: { key: "B", label: "B: coefficients, catalogue constant", color: ink("warning"), dash: "10 4" },
  C: { key: "C", label: "C: the set as shipped", color: ink("info") },
  D: { key: "D", label: "Davies", color: ink("success"), dash: "4 3" },
});

/** The statement and the worked solution of a problem, from the engine's values at its NaCl molality;
 *  exported so a test holds the numbers. */
export function problemSolution(p: EpProblem, runs: Readonly<Record<GypsumState, GypRun | null>>):
  { statement: string; lines: string[]; error: string } | null {
  const v = (s: GypsumState, n: number): number => solubility(runs[s], n);
  const f4 = (x: number): string => x.toFixed(4);
  if (p.n === 3) {
    const { pitzer: x, set: y } = WATER_25, m3 = (v: number): string => v.toFixed(5), neg = (v: number): string => String(v).replace("-", "−");
    return {
      statement: `Gypsum in water at 25 °C. The Pitzer set gives log K = ${neg(x.logK)} and a mean activity coefficient of ${x.gamma} at saturation; the set Leal2025 gives ${neg(y.logK)} and ${y.gamma}. `
        + `The handbook has ${m3(WATER_25.measured)} mol/kg. Find the solubility on each set, and then with the constant of one and the coefficient of the other. Take the activity of water as 1.`,
      lines: [
        `Pitzer: S = 10^(${neg(x.logK)}/2) / ${x.gamma} = ${m3(solubilityOf(x.logK, x.gamma))} mol/kg. Leal2025: S = 10^(${neg(y.logK)}/2) / ${y.gamma} = ${m3(solubilityOf(y.logK, y.gamma))} mol/kg. Both are within 1 % of the handbook.`,
        `Constant of Leal2025 with the coefficient of Pitzer: ${m3(CROSSED.setConstant)} mol/kg, ${off(CROSSED.setConstant, WATER_25.measured).toFixed(0)} % too high.`,
        `Constant of Pitzer with the coefficient of Leal2025: ${m3(CROSSED.pitzerConstant)} mol/kg, ${Math.abs(off(CROSSED.pitzerConstant, WATER_25.measured)).toFixed(0)} % too low.`,
        "The exchange keeps the coefficient of each set at its own saturation; run to equilibrium, the numbers move a little and the conclusion stays.",
      ],
      error: "Taking the newer constant from one paper and leaving the coefficients of another in place. Each number is sound and the result is not.",
    };
  }
  const n = p.nacl;
  const [a, b, c, d] = (["A", "B", "C", "D"] as const).map((s) => v(s, n)) as [number, number, number, number];
  if (![a, b, c, d].every(Number.isFinite)) return null;
  if (p.n === 1) {
    return {
      statement: `Gypsum at 25 °C in ${n} mol/kg NaCl: the engine gives a solubility of ${f4(a)} mol/kg on set A, ${f4(b)} on set B `
        + `and ${f4(c)} on set C (the set as shipped). Find the ratio A / C, and the share of the excess A − C that is removed by `
        + `declaring the set (the step from A to B).`,
      lines: [
        `A / C = ${f4(a)} / ${f4(c)} = ${(a / c).toFixed(2)}.`,
        `The excess of A over C is ${f4(a)} − ${f4(c)} = ${f4(a - c)} mol/kg; the step from A to B removes ${f4(a)} − ${f4(b)} = ${f4(a - b)} mol/kg, `
          + `which is ${(100 * (a - b) / (a - c)).toFixed(1)} % of it.`,
        `The remainder, ${f4(b - c)} mol/kg, is the change of the constant from the one of the ion-pairing database to the one fitted with the coefficients.`,
      ],
      error: "Taking the whole excess for the double count: the second step, the constant of the set, is a separate and smaller correction.",
    };
  }
  const at3 = (s: GypsumState): number => v(s, 3);
  return {
    statement: `Gypsum at 25 °C in ${n} mol/kg NaCl: ${f4(a)} mol/kg on set A and ${f4(c)} mol/kg on set C. The same sets give ${f4(at3("A"))} and `
      + `${f4(at3("C"))} at 3 mol/kg. Say which curve has turned between 3 and ${n} mol/kg, and which one the measurements of Zen (1965) support.`,
    lines: [
      `Set A: ${f4(a)} / ${f4(at3("A"))} = ${(a / at3("A")).toFixed(3)}; ${a > at3("A") ? "the solubility is still rising" : "the solubility has fallen"}.`,
      `Set C: ${f4(c)} / ${f4(at3("C"))} = ${(c / at3("C")).toFixed(3)}; ${c < at3("C") ? "the solubility has fallen after its maximum" : "the solubility is still rising"}.`,
      `Zen's points are at 35 °C, where the solubility differs little from that at 25 °C. The two between 2.9 and 4.5 mol/kg have a mean of ${f4(zenMean(2.9, 4.5).measured)} mol/kg, and the four near the saturation of the salt ${f4(zenMean(5.5, 7).measured)}. `
        + `The measured curve has turned, and it lies at the level of set C, near half of set A.`,
    ],
    error: "Reading the agreement of two curves in pure water as agreement in salt: Davies and set C are close at zero NaCl and far apart from the first salt added.",
  };
}

type Runs = Readonly<Record<GypsumState, GypRun | null>>;

export function ElectrolyteParameterSetsTool({ runs }: { runs?: Partial<Record<GypsumState, GypRun>> } = {}): JSX.Element {
  const STYLE = styles();
  const [shown, setShown] = useState<GypsumState[]>(["A", "B", "C", "D"]);
  const [nPick, setNPick] = useState<string>("3");

  //  One run per parameter set, started on open; with `runs` given (a recorded fixture) none is started.
  const hooks = GYPSUM_STATES.map((s) => useCaseFilesRun(
    runs ? null : () => filesToCaseFiles(GYP_CASE_NAME, gypsumCaseFiles(s)), `GYP|${s}`, "choupoProps"));
  const all = Object.fromEntries(GYPSUM_STATES.map((s, k) =>
    [s, runs ? (runs[s] ?? null) : (hooks[k]!.result as GypRun | null)])) as Runs;
  const busy = hooks.some((h) => h.busy), err = hooks.map((h) => h.err).find((e) => e) ?? null;
  const sol = (s: GypsumState, n: number): number => solubility(all[s], n);
  const nSel = Number(nPick);
  const lineOf = (s: GypsumState): Line => ({ style: STYLE[s], pts: GYP_NACL_SHOWN.map((n) => [n, sol(s, n)] as [number, number]).filter(([, y]) => Number.isFinite(y)) });
  const yMax = Math.max(0.02, ...GYPSUM_STATES.filter((s) => shown.includes(s)).flatMap((s) => lineOf(s).pts.map((p) => p[1])));
  const states = GYPSUM_STATES.filter((s) => shown.includes(s));

  const bench = (
    <Stack gap="sm" data-card="bench">
      <Panel title="Parameter sets and NaCl molality" origin="assumption"
        originNote="the sets drawn and the NaCl molality of the table are set here; every figure and table follows them">
        <Checkbox.Group value={shown} onChange={(v) => setShown(v as GypsumState[])} label="parameter sets drawn">
          <Group mt={4}>
            {GYPSUM_STATES.map((s) => <Checkbox key={s} value={s} label={STYLE[s].label} />)}
          </Group>
        </Checkbox.Group>
        <Select label="NaCl, mol/kg" data={GYP_NACL_SHOWN.map(String)} value={nPick}
          onChange={(v) => { if (v) setNPick(v); }} allowDeselect={false} style={{ maxWidth: 220 }} />
        <Text size="sm">
          Gypsum at 25 °C, from totals of {fmt(GYP_TOTAL, 1)} mol/kg of Ca and of SO₄ in each NaCl molality; the solubility is
          that total less the amount the engine leaves precipitated.
        </Text>
      </Panel>
    </Stack>
  );

  // ---- section 2: the three states in pure water ------------------------------------------------
  const water: GypsumState[] = ["A", "B", "C"];
  const wMax = Math.max(...water.map((s) => sol(s, 0)).filter(Number.isFinite), 1e-9);
  const bars = (
    <Panel title="Gypsum in pure water, three parameter sets" origin={["engine", "page"]}
      originNote="each solubility is an engine run with the sets of the case; the bar is drawn to the largest of the three, and the solubility is the page's one subtraction, total less precipitated">
      <Status busy={busy} err={err} what="engine runs in progress: four sets, nine NaCl molalities each" />
      <Stack gap={6} data-bars="">
        {water.map((s) => (
          <Group key={s} gap="sm" wrap="nowrap" data-bar={s}>
            <Text size="xs" w={210} style={{ flexShrink: 0 }}>{STYLE[s].label}</Text>
            <Box style={{ flex: 1, minWidth: 0 }}>
              <Box style={{ height: 14, width: `${Number.isFinite(sol(s, 0)) ? 100 * sol(s, 0) / wMax : 0}%`, background: STYLE[s].color, borderRadius: 2 }} />
            </Box>
            <Text size="xs" w={70} ta="right" style={{ flexShrink: 0 }} data-bar-value="">{fmt(sol(s, 0), 5)}</Text>
          </Group>
        ))}
      </Stack>
      <Text size="xs" c="dimmed">solubility, mol/kg</Text>
      <Stack gap={4} data-engine-sentences="">
        <Text size="xs" fw={700}>The engine, on state A</Text>
        <Text size="xs" style={{ overflowWrap: "anywhere" }} data-sentence="legacy">{legacyNote(all.A, "Ca-SO4") ?? "—"}</Text>
        <Text size="xs" fw={700}>The engine, on state C</Text>
        <Text size="xs" style={{ overflowWrap: "anywhere" }} data-sentence="chemistry">{chemistryNote(all.C) ?? "—"}</Text>
        <Text size="xs" style={{ overflowWrap: "anywhere" }} data-sentence="constant">{constantNote(all.C) ?? "—"}</Text>
      </Stack>
    </Panel>
  );

  // ---- section 3: the curves in NaCl ----------------------------------------------------------------
  const curves = (
    <Panel title="Solubility of gypsum against the NaCl molality" origin={["engine", "page"]}
      originNote="each point is an engine run; the solubility is total less precipitated, the page's subtraction">
      <Plot aria="gypsum solubility against NaCl molality on four parameter sets" logX={false} x0={0} x1={6}
        y0={0} y1={yMax * 1.1} xLabel="NaCl, mol/kg" yLabel="gypsum solubility, mol/kg"
        lines={[...states].reverse().map(lineOf)} dots={{ label: "", pts: [] }} />
      <Group gap={14} wrap="wrap">
        {states.map((s) => (
          <Text key={s} size="xs"><Text span c={STYLE[s].color} fw={700}>{STYLE[s].dash ? "╌╌" : "——"}</Text> {STYLE[s].label}</Text>
        ))}
      </Group>
      <Wide>
        <Table fz="xs" striped withTableBorder style={{ minWidth: 420 }}>
          <Table.Thead><Table.Tr><Table.Th>set</Table.Th><Table.Th>solubility at {fmt(nSel, 1)} mol/kg NaCl</Table.Th><Table.Th>against C</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {GYPSUM_STATES.map((s) => (
              <Table.Tr key={s} data-set-row={s}>
                <Table.Td><Text span size="xs" fw={700} c={STYLE[s].color}>{STYLE[s].label}</Text></Table.Td>
                <Table.Td>{fmt(sol(s, nSel), 5)}</Table.Td>
                <Table.Td>{s === "C" ? "—" : `× ${fmt(sol(s, nSel) / sol("C", nSel), 2)}`}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="xs" c="dimmed" style={{ overflowWrap: "anywhere" }} data-sentence="davies">
        The engine, on Davies at {fmt(nSel, 1)} mol/kg NaCl: {daviesNote(all.D, nSel) ?? "no note: the ionic strength is inside the range the engine trusts"}
      </Text>
    </Panel>
  );

  // ---- section 4: what a record declares --------------------------------------------------------------
  const declTable = (
    <Panel title="What the catalogue's sulfate records declare" origin="reference"
      originNote="the two lists are read as text from the records of data/standards/parameters/Pitzer/pairs; nothing is typed on this page">
      <Wide>
        <Table fz="xs" striped withTableBorder style={{ minWidth: 520 }}>
          <Table.Thead><Table.Tr><Table.Th>pair record</Table.Th><Table.Th>complexes</Table.Th><Table.Th>solid phases fitted with it</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {DECLARING_PAIRS.map((stem) => {
              const raw = pairRaw(stem);
              const show = (l: string[] | null): string => l === null ? "not declared (legacy)" : l.length === 0 ? "( ) none" : `( ${l.join(" ")} )`;
              return (
                <Table.Tr key={stem} data-record={stem}>
                  <Table.Td>{stem}</Table.Td>
                  <Table.Td data-complexes="">{show(declaredList(raw, "complexes"))}</Table.Td>
                  <Table.Td data-solids="">{show(declaredList(raw, "solidPhases"))}</Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Wide>
    </Panel>
  );

  // ---- section 5: one solid, one saturation index --------------------------------------------------------
  const constants = gypsumConstants();
  const constTable = (
    <Panel title="The two constants of gypsum in the catalogue" origin="reference"
      originNote="read as text from data/standards/components/gypsum.dat; the third column is the line that makes one of them the same solid as the other">
      <Wide>
        <Table fz="xs" striped withTableBorder style={{ minWidth: 420 }}>
          <Table.Thead><Table.Tr><Table.Th>phase</Table.Th><Table.Th>log K, 25 °C</Table.Th><Table.Th>declares</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {constants.map((c) => (
              <Table.Tr key={c.phase} data-phase={c.phase}>
                <Table.Td>{c.phase}</Table.Td>
                <Table.Td>{fmt(c.logK25, 4)}</Table.Td>
                <Table.Td>{c.sameSolidAs ? `sameSolidAs ${c.sameSolidAs}` : "—"}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="xs" style={{ overflowWrap: "anywhere" }}>The engine, on state C: {constantNote(all.C) ?? "—"}</Text>
    </Panel>
  );

  // ---- section 6: the measurements --------------------------------------------------------------------
  const inWater: [string, string, number][] = [
    ...GYPSUM_STATES.map((s): [string, string, number] => [s, STYLE[s].label, sol(s, 0)]),
    ["Leal2025", "Leal2025: pairs and solids of one paper", WATER_25.set.s],
  ];
  const measuredWater = (
    <Panel title="Gypsum in pure water at 25 °C, against the handbook" origin={["engine", "reference", "page"]}
      originNote={`states A to D are the runs of this page; Leal2025 is a recorded run; measured: ${SOURCES.gypsum}; the deviation is the page's arithmetic`}>
      <Wide>
        <Table fz="xs" striped withTableBorder>
          <Table.Thead><Table.Tr><Table.Th>set</Table.Th><Table.Th>solubility, mol/kg</Table.Th><Table.Th>against the handbook</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {inWater.map(([id, name, v]) => (
              <Table.Tr key={id} data-water-row={id}>
                <Table.Td>{name}</Table.Td><Table.Td>{fmt(v, 5)}</Table.Td>
                <Table.Td>{Number.isFinite(v) ? `${off(v, WATER_25.measured) > 0 ? "+" : "−"}${Math.abs(off(v, WATER_25.measured)).toFixed(1)} %` : "—"}</Table.Td>
              </Table.Tr>
            ))}
            <Table.Tr data-water-row="measured"><Table.Td fw={700}>handbook</Table.Td><Table.Td fw={700}>{fmt(WATER_25.measured, 5)}</Table.Td><Table.Td /></Table.Tr>
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="xs" style={{ overflowWrap: "anywhere" }} data-sentence="set-constant">The engine, on Leal2025: {LINES.constant.replace("[chemistry] ", "")}</Text>
    </Panel>
  );
  const measuredBrine = (
    <Panel title="Gypsum in sodium chloride at 35 °C: three models and the measurements" origin={["engine", "reference"]}
      originNote={`recorded speciate runs with gypsum allowed to precipitate, on pitzerHMW, extendedUNIQUAC/Leal2025 and davies; measured: ${SOURCES.zen}, the runs that ended with gypsum`}>
      <Frame id="brine" caption={`Points: ${ZEN_COUNT} runs of Zen (1965); six of them in pure water run from ${ZEN_WATER.low.toFixed(4)} to ${ZEN_WATER.high.toFixed(4)} mol/kg, which shows their scatter. `
        + "All three lines start together. By 1 mol/kg of sodium chloride they have parted, and the points follow the Pitzer line up, over its maximum and down to the saturation of the salt."}>
        <BrineFigure />
      </Frame>
    </Panel>
  );

  // ---- problems -----------------------------------------------------------------------------------------------
  const problems = (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["engine", "page"]}
        arithmetic="a total less a precipitated amount, a ratio and a share of a difference, evaluated on the engine's values of each statement" />
      {EP_PROBLEMS.map((p) => {
        const sl = problemSolution(p, all);
        return (
          <Box key={p.n} p="xs" data-problem={p.n} style={{ border: `1px solid ${GRID}`, borderRadius: 6 }}>
            <Title order={5}>Problem {p.n}. {p.title}</Title>
            <Text size="sm" mt={4} data-problem-statement="">{sl ? sl.statement : "the engine runs have not answered yet"}</Text>
            {sl && (
              <details data-problem-solution="" style={{ marginTop: 6 }}>
                <summary style={{ cursor: "pointer", fontSize: "var(--mantine-font-size-sm)" }}>Worked solution</summary>
                <Stack gap={2} mt={4}>
                  {sl.lines.map((l) => <Text key={l} size="sm">{l}</Text>)}
                  <Text size="sm" c="dimmed">Frequent error. {sl.error}</Text>
                </Stack>
              </details>
            )}
          </Box>
        );
      })}
    </Stack>
  );

  const node = (n: React.ReactNode): Piece => ({ kind: "bench", node: n });
  const titleOf = (n: number): string => EP_STEPS.find((x) => x.n === n)!.title;
  const blocks: LessonBlock[] = [
    { id: "two-ways", title: titleOf(1), pieces: [node(bench), { kind: "step", n: 1 }] },
    { id: "gypsum-water", title: titleOf(2), pieces: [{ kind: "step", n: 2 }, node(bars)] },
    { id: "gypsum-nacl", title: titleOf(3), pieces: [{ kind: "step", n: 3 }, node(curves)] },
    { id: "declared", title: titleOf(4), pieces: [{ kind: "step", n: 4 }, node(declTable)] },
    { id: "one-solid", title: titleOf(5), pieces: [{ kind: "step", n: 5 }, node(constTable)] },
    { id: "measured", title: titleOf(6), pieces: [{ kind: "step", n: 6 }, node(measuredWater), node(measuredBrine)] },
    { id: "problems", title: "Problems", pieces: [node(problems)] },
  ];
  const doc: LessonDoc = {
    form: "handbook", title: "Parameter sets and solubility", question: EP_OPENING,
    steps: EP_STEPS, quiz: [], limits: EP_LIMITS, blocks,
  };
  return <LessonDocument tool="electrolyte-parameter-sets" doc={doc} />;
}

export default ElectrolyteParameterSetsTool;
