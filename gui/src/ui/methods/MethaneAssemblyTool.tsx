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
  MethaneAssemblyTool -- the EduTool `methane-assembly`, the chapter "Assembly
  of a methane combustion mechanism" (C458, C535 handbook form,
  docs/design/c535-handbook-chapter.md).

  The figure is drawn by the engine on opening: the six shipped cases of
  tutorials/batch/combustion (methane01 to methane06, one Petersen, Davidson
  and Hanson 1999 point, the same vessel, only the reaction sets differ) run
  one after another in the engine's batch binary, the assembled case first,
  and the stage the figure shows is chosen by its control.  The sensitivity
  (methane07: one integration per reaction) starts on its own button, because
  it takes minutes.  Every number of the ladder and of the sensitivity is read
  from what the engine wrote; the comparison with the measurements is a
  recorded table (the review's scans, a reference), summarised here by the
  chapter's own arithmetic, which each example marks as such.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import {
  Alert, Badge, Box, Button, Group, Loader, SegmentedControl, Stack, Table, Text, Title,
} from "@mantine/core";

import type { RunResult } from "../../adapters/SolverAdapter.js";
import { tutorialByName } from "../../cases/tutorials.js";
import {
  CHAIN, PETERSEN, POINTS, SENSITIVITY_WITNESS, STAGES, VESSEL, addedBy, column, finalAmounts, finalT,
  ratioStats, sensitivityRows, shippedPoint, tauOfLog, METHANE_BINARY, type ModelKey, type Stage,
} from "../../case/methaneAssembly.js";
import { useWitnessSweep } from "../../case/methaneAssemblyRun.js";
import { useMethodRun } from "../../case/methodRun.js";
import { Wide, XYPlot, fmt } from "./AdsorptionIsothermsTool.js";
import { KnobField } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  METHANE_LIMITS, METHANE_OPENING, METHANE_QUIZ, METHANE_STEPS,
} from "./methaneAssemblyLesson.js";
import { OriginMark, type EngineRun } from "./origin.js";

type XY = readonly [number, number];
const COLORS = ["#2a78d6", "#d4572a", "#1baf7a", "#8e44ad", "#c2a100", "#6b6b6b"];
const INK = "var(--mantine-color-dimmed)";
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

/** The assembled case runs first: the opening number and the default figure need it. */
const ORDER = [5, 0, 1, 2, 3, 4] as const;
const WITNESSES: readonly string[] = ORDER.map((i) => STAGES[i]!.witness);

const liveOf = (caseName: string, busy: boolean, runKey: string): EngineRun =>
  ({ mode: "live", case: caseName, busy, runKey });

/** The start every case shares, read from the first case's own 0/ file. */
function startOf(): { T: string; P: string; V: string; mix: string } | null {
  const t = tutorialByName(STAGES[0]!.witness)?.files.rawFiles?.[`0/internalStates/${VESSEL}`];
  if (!t) return null;
  const g = (re: RegExp) => re.exec(t)?.[1] ?? "?";
  const frac = (sp: string) => Number(new RegExp(`\\b${sp}\\s+([0-9.eE+-]+);`).exec(t)?.[1] ?? "0");
  return {
    T: g(/\bT\s+([0-9.eE+-]+)\s*K;/), P: g(/\bP\s+([0-9.eE+-]+)\s*atm;/), V: g(/\bV\s+([0-9.eE+-]+);/),
    mix: `CH4 ${fmt(frac("CH4"), 3)}, O2 ${fmt(frac("O2"), 3)}, N2 ${fmt(frac("N2"), 3)} (mole fractions)`,
  };
}

/** What one stage's run says: the delay, the final state, the amounts left. */
interface Outcome { tau: number | null; Tend: number | null; n: { [sp: string]: number }; }
function outcomeOf(r: RunResult | null | undefined): Outcome | null {
  if (!r || !r.trajectory) return null;
  return { tau: tauOfLog(r.log), Tend: finalT(r.trajectory), n: finalAmounts(r.trajectory) };
}

/** A worked example: headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

const WAIT = <Text size="sm" c={INK}>The example is evaluated once the engine's run is in hand.</Text>;
const us = (s: number | null): string => (s !== null ? fmt(s * 1e6, 3) : "none");
const mmol = (kmol: number | undefined): string => fmt((kmol ?? 0) * 1e6, 3);

function RunNote({ busy, done, total, errs }: { busy: boolean; done: number; total: number; errs: (string | null)[] }) {
  const err = errs.find((e) => e);
  return (
    <>
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c={INK}>{done} of {total} cases done…</Text></Group>}
      {err && <Alert color="red" variant="light" title="the engine did not finish"><Text size="sm">{err}</Text></Alert>}
    </>
  );
}

/** The reactions a stage adds, as the library prints them. */
function AddedReactions({ id }: { id: Stage["id"] }): JSX.Element {
  return (
    <Wide>
      <OriginMark of="reference" note="library records of data/standards/kinetics, each with the journal page it was read from" />
      <Table withTableBorder fz="xs" style={{ width: "auto" }}>
        <Table.Thead><Table.Tr>
          <Table.Th>label</Table.Th><Table.Th>reaction</Table.Th><Table.Th>journal page</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {addedBy(id).map((r) => (
            <Table.Tr key={r.record}>
              <Table.Td ff="monospace">{r.label}</Table.Td>
              <Table.Td ff="monospace">{r.equation}</Table.Td>
              <Table.Td ff="monospace">{r.page}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Wide>
  );
}

// ---------------------------------------------------------------------------------
//  The sensitivity (Example 6)
// ---------------------------------------------------------------------------------

function SensitivityExample({ n }: { n: number }): JSX.Element {
  const [ran, setRan] = useState(false);
  const run = useMethodRun(ran ? SENSITIVITY_WITNESS : null, [], ran ? "sens" : "off", METHANE_BINARY);
  const rows = sensitivityRows(run.result?.kpis?.[VESSEL]).slice(0, 8);
  const tau = run.result ? tauOfLog(run.result.log) : null;
  const smax = Math.max(1e-9, ...rows.map((r) => Math.abs(r.S)));
  return (
    <Example n={n} title="Reactions that govern the delay">
      <OriginMark of="engine" run={liveOf(SENSITIVITY_WITNESS, run.busy, "sens")}
        note="the assembled set, one integration per reaction, the coefficients the engine wrote" />
      <Group gap="md">
        <Button size="xs" onClick={() => setRan(true)} disabled={ran && run.busy}>
          {ran ? "sensitivity run again" : "sensitivity run (one integration per reaction)"}
        </Button>
        {run.busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c={INK}>integrating the vessel once per reaction…</Text></Group>}
      </Group>
      <Text size="xs" c={INK}>
        One integration per reaction at a tight tolerance takes minutes, longer in the browser than natively;
        the result appears when the engine returns.
      </Text>
      {run.err && <Alert color="red" variant="light" title="the engine did not finish"><Text size="sm">{run.err}</Text></Alert>}
      {rows.length === 0 && !run.err && !run.busy && (
        <Text size="sm" c={INK}>The example is evaluated once the sensitivity run is in hand.</Text>
      )}
      {rows.length > 0 && (
        <>
          <Text size="sm">
            Base ignition delay {tau !== null ? `${fmt(tau * 1e6, 3)} µs` : "—"} (the log line of the run).  The
            eight reactions of largest |S| among all those of the case; the bar is the size and the colour the
            sign (blue: a faster reaction brings the ignition forward).
          </Text>
          <Wide>
            <Table withTableBorder fz="xs" style={{ width: "auto" }}>
              <Table.Thead><Table.Tr>
                <Table.Th>label</Table.Th><Table.Th>reaction</Table.Th><Table.Th>added in</Table.Th>
                <Table.Th>S</Table.Th><Table.Th style={{ minWidth: 160 }}> </Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                {rows.map((r) => (
                  <Table.Tr key={r.label}>
                    <Table.Td ff="monospace">{r.label}</Table.Td>
                    <Table.Td ff="monospace">{r.equation}</Table.Td>
                    <Table.Td>{CHAIN.find((c) => c.id === r.stage)?.label ?? "the core"}</Table.Td>
                    <Table.Td ff="monospace">{fmt(r.S, 3)}</Table.Td>
                    <Table.Td>
                      <Box style={{
                        height: 10, width: `${Math.max(2, (Math.abs(r.S) / smax) * 100)}%`,
                        background: r.S < 0 ? COLORS[0] : COLORS[1], borderRadius: 2,
                      }} />
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Wide>
        </>
      )}
    </Example>
  );
}

// ---------------------------------------------------------------------------------
//  The comparison with the measurements (Example 7)
// ---------------------------------------------------------------------------------

const MODELS: readonly { key: ModelKey; label: string }[] = [
  { key: "assembled_us", label: "assembled set" },
  { key: "c1Chain_us", label: "C1 chain only" },
  { key: "millerBowmanFull_us", label: "whole Appendix A" },
  { key: "aramco_us", label: "AramcoMech 1.3" },
];

function ComparisonExample({ n }: { n: number }): JSX.Element {
  const shipped = shippedPoint();
  const lo = Math.min(...POINTS.map((p) => p.measured_us)) * 0.6;
  const hi = Math.max(...POINTS.flatMap((p) => [p.measured_us, p.assembled_us, p.millerBowmanFull_us])) * 1.5;
  const series = [
    ...MODELS.map((m, k) => ({
      name: m.label, color: COLORS[k]!,
      points: POINTS.map((p): XY => [p.measured_us, p[m.key]]),
    })),
    { name: "model = measurement", color: COLORS[5]!, dash: "6 4", line: [[lo, lo], [hi, hi]] as XY[] },
  ];
  return (
    <Example n={n} title="Four models against the measured delays">
      <OriginMark of={["page", "reference"]}
        note="recorded scans: every point run by the engine under each model, docs/reviews/2026-11-22-methane-lesson/; the measured delays are Table 2 of the paper; not run in this browser"
        arithmetic="geometric mean of tau_model / tau_reference over the points, and exp of the standard deviation of the logarithms" />
      <Text size="sm">
        {POINTS.length} points of the two nitrogen mixtures of the shock-tube paper, at pressures from{" "}
        {fmt(Math.min(...POINTS.map((p) => p.P_atm)), 3)} to {fmt(Math.max(...POINTS.map((p) => p.P_atm)), 3)}{" "}
        atmospheres, run under each model in the vessel of the stages above.  The point of the stages
        is {PETERSEN.P_atm} atm, {PETERSEN.T_K} K{shipped ? ` (measured ${shipped.measured_us} µs)` : ""}.
      </Text>
      <XYPlot xlog ylog ariaLabel="model ignition delay against measured ignition delay"
        xLabel="measured delay [µs]" yLabel="model delay [µs]" series={series} />
      <Wide>
        <Table withTableBorder fz="xs" style={{ width: "auto" }}>
          <Table.Thead><Table.Tr>
            <Table.Th>model</Table.Th><Table.Th>against the measured delays: mean ratio</Table.Th>
            <Table.Th>scatter</Table.Th><Table.Th>lowest, highest</Table.Th>
            <Table.Th>against the whole appendix: mean ratio</Table.Th><Table.Th>scatter</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {MODELS.map((m) => {
              const a = ratioStats(POINTS, m.key, "measured_us");
              const b = m.key === "millerBowmanFull_us" ? null : ratioStats(POINTS, m.key, "millerBowmanFull_us");
              return (
                <Table.Tr key={m.key}>
                  <Table.Td>{m.label}</Table.Td>
                  <Table.Td ff="monospace">{fmt(a.mean, 3)}</Table.Td>
                  <Table.Td ff="monospace">×{fmt(a.scatter, 3)}</Table.Td>
                  <Table.Td ff="monospace">{fmt(a.lo, 2)}, {fmt(a.hi, 3)}</Table.Td>
                  <Table.Td ff="monospace">{b ? fmt(b.mean, 3) : "—"}</Table.Td>
                  <Table.Td ff="monospace">{b ? `×${fmt(b.scatter, 3)}` : "—"}</Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Wide>
      <Wide>
        <Table withTableBorder fz="xs" style={{ width: "auto" }}>
          <Table.Thead><Table.Tr>
            <Table.Th>mixture</Table.Th><Table.Th>P [atm]</Table.Th><Table.Th>T [K]</Table.Th>
            <Table.Th>measured [µs]</Table.Th>
            {MODELS.map((m) => <Table.Th key={m.key}>{m.label} [µs]</Table.Th>)}
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {POINTS.map((p) => (
              <Table.Tr key={`${p.mixture}-${p.P_atm}-${p.T_K}`}>
                <Table.Td>{p.mixture}</Table.Td>
                <Table.Td ff="monospace">{p.P_atm}</Table.Td>
                <Table.Td ff="monospace">{p.T_K}</Table.Td>
                <Table.Td ff="monospace">{p.measured_us}</Table.Td>
                {MODELS.map((m) => <Table.Td key={m.key} ff="monospace">{fmt(p[m.key], 3)}</Table.Td>)}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Wide>
    </Example>
  );
}

// ---------------------------------------------------------------------------------
//  The chapter
// ---------------------------------------------------------------------------------

export function MethaneAssemblyTool(): JSX.Element {
  const start = startOf();
  const [rung, setRung] = useState(5);
  const witnesses = useMemo(() => WITNESSES, []);
  const sweep = useWitnessSweep(witnesses, "ladder");
  //  results arrive in ORDER; the stages are read by their own index
  const runOf = (i: number): RunResult | null => sweep.results[ORDER.indexOf(i as (typeof ORDER)[number])] ?? null;
  const keyOf = (i: number) => liveOf(STAGES[i]!.witness, sweep.busy, "ladder");
  const out = STAGES.map((_, i) => outcomeOf(runOf(i)));
  const measured = PETERSEN.measured_us * 1e-6;

  const stage = STAGES[rung]!;
  const run = runOf(rung);
  const traj = run?.trajectory ?? null;
  const o = out[rung] ?? null;
  const plots = useMemo(() => {
    if (!traj) return null;
    const T = column(traj, "T");
    const tT: XY[] = T ? traj.t.map((t, i): XY => [t * 1e6, T[i]!]) : [];
    const sp = stage.watch.map((s, k) => {
      const c = column(traj, s);
      return c ? { name: s, color: COLORS[k % COLORS.length]!, line: traj.t.map((t, i): XY => [t * 1e6, c[i]! * 1e6]) } : null;
    }).filter((x): x is NonNullable<typeof x> => x !== null);
    return { tT, sp };
  }, [traj, stage]);
  const nUpTo = (i: number) => STAGES.slice(0, i + 1).reduce((a, x) => a + addedBy(x.id).length, 0);

  // ---- the figure: one stage of the assembly, drawn by the engine on opening -------
  const figureBench = (
    <Stack gap="xs" data-card="methane-assembly-figure">
      <Text size="xs" c={INK}>
        Gas temperature and amounts against time in a closed adiabatic vessel of constant volume
        {start ? ` (${start.V} m3)` : ""}, charged with {start ? `${start.mix}` : "the mixture of the case"}
        {start ? ` at ${start.T} K and ${start.P} atm` : ""}, for the stage of the mechanism selected.
        The shock tube measured an ignition delay of {PETERSEN.measured_us} µs at this point.
      </Text>
      <Box style={{ display: "grid", gap: 14, gridTemplateColumns: "minmax(200px, 250px) 1fr" }}>
        <Stack gap={10}>
          <OriginMark of={["reference", "assumption"]} assumed="the start of the vessel"
            note="Petersen, Davidson and Hanson 1999, Table 1 (mixture 2) and Table 2, page 86; the vessel is the case's declared holdup" />
          <KnobField label="stage of the mechanism">
            <SegmentedControl size="xs" orientation="vertical" fullWidth value={String(rung)}
              onChange={(v) => setRung(Number(v))}
              data={STAGES.map((s, i) => ({ value: String(i), label: `${i + 1}. ${s.title}` }))} />
          </KnobField>
          <RunNote busy={sweep.busy} done={sweep.done} total={STAGES.length} errs={sweep.errs} />
        </Stack>
        <Box style={{ minWidth: 0 }}>
          <OriginMark of="engine" run={keyOf(rung)}
            note={`the shipped case ${stage.witness}, run by the engine's batch binary`} />
          {run && plots ? (
            <Stack gap="xs">
              <Group gap="lg">
                <Badge size="lg" variant="light" tt="none">
                  ignition delay {o?.tau != null ? `${fmt(o.tau * 1e6, 3)} µs` : "none: the temperature never rose by 200 K"}
                </Badge>
                <Badge size="lg" variant="light" color="gray" tt="none">
                  final temperature {o?.Tend != null ? `${fmt(o.Tend, 5)} K` : "—"}
                </Badge>
              </Group>
              <XYPlot tight ariaLabel={`temperature against time, ${stage.title}`} xLabel="t [µs]" yLabel="T [K]"
                series={[{ name: "gas temperature", color: COLORS[1]!, line: plots.tT }]} />
              <XYPlot ariaLabel={`amounts against time, ${stage.title}`} xLabel="t [µs]" yLabel="amount [mmol]"
                series={plots.sp} />
            </Stack>
          ) : (
            <Text size="sm" c={INK}>{sweep.busy ? "running the cases…" : "the engine's run has yet to arrive"}</Text>
          )}
        </Box>
      </Box>
      {sweep.done > 0 && (
        <Wide>
          <OriginMark of="engine" run={keyOf(rung)} note="one row per shipped case" />
          <Table withTableBorder fz="xs" style={{ width: "auto" }}>
            <Table.Thead><Table.Tr>
              <Table.Th>stage</Table.Th><Table.Th>reactions</Table.Th><Table.Th>ignition delay [µs]</Table.Th>
              <Table.Th>final T [K]</Table.Th><Table.Th>CO left [mmol]</Table.Th><Table.Th>CO2 made [mmol]</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {STAGES.map((s, i) => {
                const x = out[i];
                if (!x) return null;
                return (
                  <Table.Tr key={s.id}>
                    <Table.Td>{s.title}</Table.Td>
                    <Table.Td ff="monospace">{nUpTo(i)}</Table.Td>
                    <Table.Td ff="monospace">{us(x.tau)}</Table.Td>
                    <Table.Td ff="monospace">{x.Tend !== null ? fmt(x.Tend, 5) : "—"}</Table.Td>
                    <Table.Td ff="monospace">{mmol(x.n["CO"])}</Table.Td>
                    <Table.Td ff="monospace">{mmol(x.n["CO2"])}</Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        </Wide>
      )}
    </Stack>
  );

  // ---- the examples -----------------------------------------------------------------
  const stageExample = (n: number, title: string, i: number, extra?: (x: Outcome) => React.ReactNode) => (
    <Example n={n} title={title}>
      <OriginMark of={["engine", "page"]} run={keyOf(i)}
        arithmetic="the amounts are the engine's final amounts in mmol; a ratio is one engine delay over another" />
      <Text size="sm">Case {STAGES[i]!.witness}; the sets it lists: {STAGES[i]!.sets.join(", ")}.</Text>
      {i > 0 && <AddedReactions id={STAGES[i]!.id} />}
      {out[i] ? (
        <Wide>
          <Table withTableBorder fz="xs" style={{ width: "auto" }}>
            <Table.Tbody>
              <Table.Tr><Table.Td>reactions listed by the case</Table.Td>
                <Table.Td ff="monospace">{nUpTo(i)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>ignition delay</Table.Td>
                <Table.Td ff="monospace">{out[i]!.tau !== null ? `${us(out[i]!.tau)} µs` : "none (T rose by less than 200 K)"}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>final temperature</Table.Td>
                <Table.Td ff="monospace">{out[i]!.Tend !== null ? `${fmt(out[i]!.Tend!, 5)} K` : "—"}</Table.Td></Table.Tr>
              {extra?.(out[i]!)}
            </Table.Tbody>
          </Table>
        </Wide>
      ) : WAIT}
    </Example>
  );
  const ratioRow = (label: string, a: number | null, b: number): JSX.Element => (
    <Table.Tr><Table.Td>{label}</Table.Td>
      <Table.Td ff="monospace">{a !== null ? fmt(a / b, 3) : "—"}</Table.Td></Table.Tr>
  );
  const example1 = stageExample(1, "Hydrogen and oxygen core on a methane mixture", 0, (x) => (
    <Table.Tr><Table.Td>CH3 formed [mmol]</Table.Td><Table.Td ff="monospace">{mmol(x.n["CH3"])}</Table.Td></Table.Tr>
  ));
  const example2 = stageExample(2, "Methane attack without a consuming reaction", 1, (x) => (
    <Table.Tr><Table.Td>CH3 at the end [mmol]</Table.Td><Table.Td ff="monospace">{mmol(x.n["CH3"])}</Table.Td></Table.Tr>
  ));
  const example3 = stageExample(3, "Ignition through methyl branching", 2, (x) => (
    <>
      {ratioRow("delay / measured delay", x.tau, measured)}
      <Table.Tr><Table.Td>CH2O at the end [mmol]</Table.Td><Table.Td ff="monospace">{mmol(x.n["HCHO"])}</Table.Td></Table.Tr>
      <Table.Tr><Table.Td>CO at the end [mmol]</Table.Td><Table.Td ff="monospace">{mmol(x.n["CO"])}</Table.Td></Table.Tr>
    </>
  ));
  const example4 = (
    <Example n={4} title="Delay and final temperature along the carbon chain">
      <OriginMark of={["engine", "page"]} run={keyOf(2)}
        arithmetic="delay of each stage over the delay of the methyl stage; both are engine delays" />
      {out[2] && out[3] && out[4] ? (
        <Wide>
          <Table withTableBorder fz="xs" style={{ width: "auto" }}>
            <Table.Thead><Table.Tr>
              <Table.Th>stage</Table.Th><Table.Th>delay [µs]</Table.Th><Table.Th>delay / delay of the methyl stage</Table.Th>
              <Table.Th>final T [K]</Table.Th><Table.Th>CO [mmol]</Table.Th><Table.Th>CO2 [mmol]</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {[2, 3, 4].map((i) => (
                <Table.Tr key={i}>
                  <Table.Td>{STAGES[i]!.title}</Table.Td>
                  <Table.Td ff="monospace">{us(out[i]!.tau)}</Table.Td>
                  <Table.Td ff="monospace">{out[i]!.tau !== null && out[2]!.tau !== null ? fmt(out[i]!.tau! / out[2]!.tau!, 3) : "—"}</Table.Td>
                  <Table.Td ff="monospace">{out[i]!.Tend !== null ? fmt(out[i]!.Tend!, 5) : "—"}</Table.Td>
                  <Table.Td ff="monospace">{mmol(out[i]!.n["CO"])}</Table.Td>
                  <Table.Td ff="monospace">{mmol(out[i]!.n["CO2"])}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Wide>
      ) : WAIT}
    </Example>
  );
  const example5 = (
    <Example n={5} title="Effect of the ethane route on the delay">
      <OriginMark of={["engine", "page"]} run={keyOf(5)}
        arithmetic="delay of the assembled stage over the delay of the C1 chain, and over the measured delay" />
      <AddedReactions id="ethane" />
      {out[4] && out[5] ? (
        <Wide>
          <Table withTableBorder fz="xs" style={{ width: "auto" }}>
            <Table.Tbody>
              <Table.Tr><Table.Td>delay of the C1 chain</Table.Td><Table.Td ff="monospace">{us(out[4]!.tau)} µs</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>delay of the assembled set</Table.Td><Table.Td ff="monospace">{us(out[5]!.tau)} µs</Table.Td></Table.Tr>
              {out[4]!.tau !== null && ratioRow("assembled / C1 chain", out[5]!.tau, out[4]!.tau)}
              {ratioRow("assembled / measured", out[5]!.tau, measured)}
            </Table.Tbody>
          </Table>
        </Wide>
      ) : WAIT}
    </Example>
  );

  // ---- the chapter: one section per quantity or method, titled by it ---------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: METHANE_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "ignition-delay", title: METHANE_STEPS[0]!.title, pieces: [bench(figureBench), { kind: "step", n: 1 }] },
    section("rate-constant", 2, bench(example1)),
    section("hydrogen-abstraction", 3, bench(example2)),
    section("chain-branching", 4, bench(example3)),
    section("carbon-oxidation", 5, bench(example4)),
    section("recombination", 6, bench(example5)),
    section("sensitivity", 7, bench(<SensitivityExample n={6} />)),
    section("comparison", 8, bench(<ComparisonExample n={7} />)),
  ];

  const asm = out[5];
  const doc: LessonDoc = {
    form: "handbook",
    title: "Assembly of a methane combustion mechanism",
    question: METHANE_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Assembled set at {PETERSEN.T_K} K and {PETERSEN.P_atm} atm: ignition delay {asm?.tau != null ? `${fmt(asm.tau * 1e6, 3)} µs` : "…"}
          from the engine, against {PETERSEN.measured_us} µs measured by the shock tube
          {asm?.tau != null ? ` (ratio ${fmt(asm.tau / measured, 3)})` : ""}.
        </Text>
        <OriginMark of={["engine", "reference"]} run={keyOf(5)} />
      </Group>
    ),
    steps: METHANE_STEPS, quiz: METHANE_QUIZ, limits: METHANE_LIMITS,
    blocks,
  };
  return <LessonDocument tool="methane-assembly" doc={doc} />;
}

export default MethaneAssemblyTool;

export { METHANE_LIMITS, METHANE_OPENING, METHANE_QUIZ, METHANE_STEPS };
