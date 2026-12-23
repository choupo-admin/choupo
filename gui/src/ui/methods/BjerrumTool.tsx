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
  CARBONATE SPECIATION AGAINST pH: THE BJERRUM DIAGRAM -- a handbook chapter
  with a live engine (C535, docs/design/c535-handbook-chapter.md).

  The chapter runs props/electrolyte/bjerrum01_carbonate_pH in the browser
  with choupoProps: 44 `speciate` operations, each an equilibrium
  calculation whose pH came back from its own charge balance (`pH solve;`).
  Two controls are written into the case's own `variables` block by
  methodRun's textual override: the temperature T and the total carbonate C_T.

    * the main run feeds the figure and Examples 1 to 5;
    * the temperature sweep (four runs of the same case) is Example 6 and
      the exponents of Example 7;
    * the stored result of the case at its own controls (298.15 K, 1 mmol/kg)
      is quoted as recorded where an example states it.  The numbers 0.9997
      (the smallest water activity of the 44 solutions, row base_8p0 aw of the
      golden) and those of bjerrumLesson.ts are kept as the golden prints them.

  THE POINTS ARE PLOTTED IN THE ORDER OF THE pH THAT CAME OUT of each
  calculation, never of the titrant that went in.  The page holds no
  equilibrium constant: an apparent exponent, an activity ratio, an
  interpolated crossing and Davies' relation are its arithmetic, in
  bjerrumBench.ts, marked as the page's.  The text is in bjerrumLesson.ts.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { Alert, Badge, Box, Group, Loader, Slider, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun, useMethodRunSweep, type ScalarOverride } from "../../case/methodRun.js";
import { KnobField } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark, type EngineRun } from "./origin.js";
import { Tex } from "./lessonStep.js";
import {
  BJERRUM_LIMITS, BJERRUM_OPENING, BJERRUM_QUIZ, BJERRUM_RECORDED, BJERRUM_STEPS,
} from "./bjerrumLesson.js";
import {
  apparentPK, baseRatio, BJERRUM_DAVIES, closure, crossing, fractions, logActivityRatio,
  logGammaRatioAt, nearestRatio, pkSpread, readBeakers, titrantOf, type Beaker, type Spread,
} from "./bjerrumBench.js";

/** A solution as the reader sees it: its titrant and the amount of it. */
function solutionName(name: string | undefined): string {
  const t = name === undefined ? null : titrantOf(name);
  if (!t) return name ?? "—";
  return t.mmol === 0 ? "no titrant" : `${t.mmol} mmol/kg ${t.kind === "Na" ? "NaOH" : "HCl"}`;
}

export const BJERRUM_WITNESS = "props/electrolyte/bjerrum01_carbonate_pH";
export const BJERRUM_PROPS_DICT = "system/propsDict";

const INK = "var(--mantine-color-dimmed)";
const GRID = "var(--mantine-color-default-border)";
const CARD = { border: `1px solid ${GRID}`, borderRadius: 6 } as const;

/** The three carbon-bearing species the diagram draws, in protonation order,
 *  with the colour each keeps everywhere in the chapter. */
export const BJERRUM_SPECIES = [
  { key: "m_CO2aq", label: "CO2(aq)", colour: "#c2410c" },
  { key: "m_HCO3", label: "HCO3-", colour: "#0369a1" },
  { key: "m_CO3", label: "CO3--", colour: "#15803d" },
] as const;

export interface BjerrumPoint {
  pH: number;
  /** Fraction of the three drawn forms read on this point, one per species above. */
  f: number[];
  /** The three drawn forms over those and the ion pair: 1 where no pair is reported. */
  closure: number;
  gammaCO3: number;
  I: number;
}

/** Read the diagram out of the run: points sorted by the pH that came OUT of
 *  each calculation.  The ion pair is optional by construction: in a solution
 *  without sodium the species is not in the engine's table, and an absent
 *  diagnostic counts as nothing, not as an invented zero. */
export function readBjerrum(
  ops: readonly { name?: string; diagnostics?: Record<string, number> }[] | undefined,
): BjerrumPoint[] {
  const num = (d: Record<string, number>, k: string): number | null => {
    const v = d[k];
    return typeof v === "number" && Number.isFinite(v) ? v : null;
  };
  const out: BjerrumPoint[] = [];
  for (const o of ops ?? []) {
    const d = o.diagnostics;
    if (!d) continue;
    const pH = num(d, "pH");
    if (pH === null) continue;
    const m: number[] = [];
    let ok = true;
    for (const sp of BJERRUM_SPECIES) {
      const v = num(d, sp.key);
      if (v === null) { ok = false; break; }
      m.push(v);
    }
    if (!ok) continue;
    const drawn = m.reduce((a, b) => a + b, 0);
    if (!(drawn > 0)) continue;
    const pair = num(d, "m_NaHCO3aq") ?? 0;
    const gamma = num(d, "gamma_CO3");
    const ionic = num(d, "I");
    out.push({
      pH, f: m.map((v) => v / drawn), closure: drawn / (drawn + pair),
      gammaCO3: gamma === null ? NaN : gamma, I: ionic === null ? NaN : ionic,
    });
  }
  out.sort((a, b) => a.pH - b.pH);
  return out;
}

/** Where two curves cross, by linear interpolation between the two points that
 *  bracket the crossing; null where the run holds none (a crossing placed
 *  beyond the data would be a pK the run never computed). */
export function crossover(
  pts: readonly BjerrumPoint[], a: number, b: number,
): number | null {
  const gap = (q: BjerrumPoint | undefined): number | null => {
    if (!q) return null;
    const fa = q.f[a], fb = q.f[b];
    return (typeof fa === "number" && typeof fb === "number") ? fa - fb : null;
  };
  for (let i = 1; i < pts.length; i++) {
    const p0 = pts[i - 1], p1 = pts[i];
    const d0 = gap(p0), d1 = gap(p1);
    if (d0 === null || d1 === null || !p0 || !p1) continue;
    if (d0 === 0) return p0.pH;
    if (d0 * d1 < 0) {
      const t = d0 / (d0 - d1);
      return p0.pH + t * (p1.pH - p0.pH);
    }
  }
  return null;
}

// ---- the figure ------------------------------------------------------------

const W = 620, H = 380, ML = 52, MR = 16, MT = 14, MB = 40;

export function BjerrumPlot({ pts }: { pts: readonly BjerrumPoint[] }): JSX.Element {
  if (pts.length < 2) {
    return (
      <Box style={{ height: H, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Text size="sm" c={INK}>the engine's run has yet to arrive</Text>
      </Box>
    );
  }
  const first = pts[0], last = pts[pts.length - 1];
  if (!first || !last) return <Box style={{ height: H }} />;
  const pLo = Math.floor(first.pH), pHi = Math.ceil(last.pH);
  const x = (p: number) => ML + (p - pLo) / (pHi - pLo) * (W - ML - MR);
  const y = (f: number) => H - MB - f * (H - MT - MB);
  const path = (k: number) => {
    let d = "", pen = false;
    for (const q of pts) {
      const f = q.f[k];
      if (typeof f !== "number" || !Number.isFinite(f)) { pen = false; continue; }
      d += `${pen ? "L" : "M"}${x(q.pH).toFixed(1)},${y(f).toFixed(1)} `;
      pen = true;
    }
    return d.trim();
  };
  const ticks: number[] = [];
  for (let p = pLo; p <= pHi; p++) ticks.push(p);
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="carbonate speciation against pH">
      {[0, 0.25, 0.5, 0.75, 1].map((f) => (
        <g key={f}>
          <line x1={ML} y1={y(f)} x2={W - MR} y2={y(f)} stroke={GRID} strokeWidth={f === 0 || f === 1 ? 1 : 0.5} />
          <text x={ML - 8} y={y(f) + 4} fontSize={10} textAnchor="end" fill="currentColor" opacity={0.6}>{f.toFixed(2)}</text>
        </g>
      ))}
      {ticks.map((p) => (
        <g key={p}>
          <line x1={x(p)} y1={H - MB} x2={x(p)} y2={H - MB + 4} stroke={GRID} />
          <text x={x(p)} y={H - MB + 16} fontSize={10} textAnchor="middle" fill="currentColor" opacity={0.6}>{p}</text>
        </g>
      ))}
      <text x={(ML + W - MR) / 2} y={H - 6} fontSize={11} textAnchor="middle" fill="currentColor" opacity={0.75}>
        pH of each solution (a result of its charge balance)
      </text>
      <text x={14} y={(MT + H - MB) / 2} fontSize={11} textAnchor="middle" fill="currentColor" opacity={0.75}
        transform={`rotate(-90 14 ${(MT + H - MB) / 2})`}>
        fraction of the three drawn forms
      </text>
      {BJERRUM_SPECIES.map((s, k) => (
        <path key={s.key} d={path(k)} fill="none" stroke={s.colour} strokeWidth={2} />
      ))}
      {pts.map((q, i) => BJERRUM_SPECIES.map((s, k) => {
        const f = q.f[k];
        if (typeof f !== "number" || !Number.isFinite(f)) return null;
        return <circle key={`${i}-${s.key}`} cx={x(q.pH)} cy={y(f)} r={1.8} fill={s.colour} opacity={0.85} />;
      }))}
    </svg>
  );
}

// ---- the controls ------------------------------------------------------------

export interface BjerrumKnobs { T: number; C_T: number; }
export const BJERRUM_KNOB_DEFAULTS: BjerrumKnobs = { T: 298.15, C_T: 1.0 };

/** knob -> dict scalar.  Both keys live in the case's `variables` block, so each
 *  appears once in the file (applyScalarOverride refuses an ambiguous key).  The
 *  slot of C_T is in mol/kg and is checked: the control is in mmol/kg and divides. */
export function bjerrumOverrides(k: BjerrumKnobs): ScalarOverride[] {
  return [
    { file: BJERRUM_PROPS_DICT, key: "T", value: k.T, unit: "K" },
    { file: BJERRUM_PROPS_DICT, key: "C_T", value: k.C_T / 1000, unit: "mol/kg" },
  ];
}

/** Temperatures of the sweep (Examples 6 and 7), K. */
export const BJERRUM_SWEEP_T = [278.15, 298.15, 323.15, 348.15] as const;

// ---- formatting ----------------------------------------------------------------

const fx = (v: number | null | undefined, d: number): string =>
  (v !== null && v !== undefined && Number.isFinite(v) ? v.toFixed(d) : "…");
const fs = (v: number | null | undefined, d: number): string =>
  (v !== null && v !== undefined && Number.isFinite(v) ? (v > 0 ? "+" : "") + v.toFixed(d) : "…");
const fe = (v: number | null | undefined): string =>
  (v === null || v === undefined || !Number.isFinite(v) ? "…" : v === 0 ? "0" : v.toExponential(3));

/** A worked example: headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

const WAIT = <Text size="sm" c="dimmed">The example is evaluated once the engine's runs are in hand.</Text>;
const NONE = "none within the 44 solutions";

/** The stored result of the case at its own controls (298.15 K, 1 mmol/kg). */
const RECORDED: EngineRun = {
  mode: "recorded", case: BJERRUM_WITNESS, commit: "2b86fb1a20",
};

export function BjerrumTool(): JSX.Element {
  const [knobs, setKnobs] = useState<BjerrumKnobs>(BJERRUM_KNOB_DEFAULTS);
  const key = JSON.stringify(knobs);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const overrides = useMemo(() => bjerrumOverrides(knobs), [key]);
  const run = useMethodRun(BJERRUM_WITNESS, overrides, key, "choupoProps");

  const sets = useMemo(
    () => BJERRUM_SWEEP_T.map((T) => bjerrumOverrides({ T, C_T: knobs.C_T })),
    [knobs.C_T]);
  const sweep = useMethodRunSweep(BJERRUM_WITNESS, sets, `sweep-${knobs.C_T}`, "choupoProps");

  const live: EngineRun = { mode: "live", case: BJERRUM_WITNESS, busy: run.busy, runKey: key };
  const liveS: EngineRun = { mode: "live", case: BJERRUM_WITNESS, busy: sweep.busy, runKey: `sweep-${knobs.C_T}` };

  const pts = useMemo(() => readBjerrum(run.result?.operationResults), [run.result]);
  const bs = useMemo(() => readBeakers(run.result?.operationResults), [run.result]);
  const sweepBs = useMemo(
    () => sweep.results.map((r) => (r ? readBeakers(r.operationResults) : [])), [sweep.results]);
  const sweepReady = sweepBs.length === BJERRUM_SWEEP_T.length && sweepBs.every((b) => b.length > 0);

  const x1 = crossover(pts, 0, 1);
  const x2 = crossover(pts, 1, 2);
  const ready = bs.length > 0;
  const pk1 = ready ? pkSpread(bs, 0) : null;
  const pk2 = ready ? pkSpread(bs, 1) : null;

  const errs = [run.err, ...sweep.errs].filter((e): e is string => !!e);
  const alerts = errs.length > 0 ? (
    <Alert color="red" variant="light" title="The engine stopped a run">
      <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{errs[0]}</Text>
    </Alert>
  ) : null;

  // ---- the figure and its controls: first on the page -----------------------------
  const figureBench = (
    <Stack gap="xs" data-card="bjerrum-figure">
      <Text size="xs" c={INK}>
        Fractions of CO2(aq), HCO3- and CO3-- against the pH of 44 solutions of one total carbonate, each with its
        own amount of strong acid or base, at {knobs.T.toFixed(2)} K and a total carbonate of {knobs.C_T.toFixed(1)} mmol/kg.
      </Text>
      <Box style={{ display: "grid", gap: 14, gridTemplateColumns: "minmax(200px, 240px) 1fr" }}>
        <Stack gap={10}>
          <OriginMark of="assumption" set={["temperature", "total carbonate"]} note="the two inputs of the diagram" />
          <KnobField label={`temperature = ${knobs.T.toFixed(2)} K`}>
            <Slider min={278.15} max={348.15} step={1} value={knobs.T}
              onChange={(v) => setKnobs({ ...knobs, T: v })} label={null} />
          </KnobField>
          <KnobField label={`total carbonate = ${knobs.C_T.toFixed(1)} mmol/kg`}>
            <Slider min={0.1} max={5} step={0.1} value={knobs.C_T}
              onChange={(v) => setKnobs({ ...knobs, C_T: v })} label={null} />
          </KnobField>
          {(run.busy || sweep.busy) && (
            <Group gap={6} wrap="nowrap">
              <Loader size="xs" />
              <Text size="xs" c={INK}>the engine is running the case…</Text>
            </Group>
          )}
          <Stack gap={2}>
            {BJERRUM_SPECIES.map((s) => (
              <Group key={s.key} gap={6}>
                <svg width={18} height={8}><line x1={0} y1={4} x2={18} y2={4} stroke={s.colour} strokeWidth={2} /></svg>
                <Text size="xs">{s.label}</Text>
              </Group>
            ))}
          </Stack>
        </Stack>
        <Box style={{ minWidth: 0 }}>
          <OriginMark of="engine" run={live} set={["temperature", "total carbonate"]}
            note="every point is one speciation operation of the case, run in this browser" />
          <BjerrumPlot pts={pts} />
        </Box>
      </Box>
    </Stack>
  );

  // ---- Example 1: apparent dissociation exponents ------------------------------------
  const thin = (arr: readonly Beaker[], n: number): Beaker[] => {
    if (arr.length <= n) return [...arr];
    return Array.from({ length: n }, (_, i) => arr[Math.round(i * (arr.length - 1) / (n - 1))]!);
  };
  const spreadRow = (label: string, s: Spread | null) => (
    <Table.Tr key={label}>
      <Table.Td>{label}</Table.Td>
      <Table.Td>{s ? s.n : "…"}</Table.Td>
      <Table.Td>{fx(s?.lo, 4)}</Table.Td><Table.Td>{fx(s?.hi, 4)}</Table.Td><Table.Td>{fx(s?.mean, 4)}</Table.Td>
    </Table.Tr>
  );
  const awWorst = ready ? Math.max(...bs.map((b) => Math.abs(Math.log10(b.aw)))) : null;
  const example1 = (
    <Example n={1} title="Apparent dissociation exponents of the 44 solutions">
      <OriginMark of="engine" run={live} set={["temperature", "total carbonate"]}
        note="pH, m and gamma of CO2(aq), HCO3- and CO3--, and a_w, from the diagnostics of each speciation operation" />
      <OriginMark of="page" arithmetic="pK1 = pH − log10(γ_HCO3 m_HCO3 / (γ_CO2 m_CO2)); pK2 = pH − log10(γ_CO3 m_CO3 / (γ_HCO3 m_HCO3)); solutions with the two forms within one decade of each other" />
      <OriginMark of="reference" note="logK25 of CO2aq-formation, 6.352, and of CO3-formation, −10.329, in data/standards/chemistry (USGS PHREEQC database, public domain)" />
      {ready ? (
        <>
          <Table.ScrollContainer minWidth={520}>
            <Table withTableBorder withColumnBorders fz="xs" data-example-pk="">
              <Table.Thead><Table.Tr>
                <Table.Th>exponent</Table.Th><Table.Th>solutions used</Table.Th>
                <Table.Th>smallest</Table.Th><Table.Th>largest</Table.Th><Table.Th>mean</Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>{spreadRow("pK1", pk1)}{spreadRow("pK2", pk2)}</Table.Tbody>
            </Table>
          </Table.ScrollContainer>
          <Table.ScrollContainer minWidth={560}>
            <Table withTableBorder withColumnBorders fz="xs" data-example-pk-rows="">
              <Table.Thead><Table.Tr>
                <Table.Th>solution</Table.Th><Table.Th>pH</Table.Th>
                <Table.Th>log10(a_HCO3/a_CO2)</Table.Th><Table.Th>pK1</Table.Th>
                <Table.Th>log10(a_CO3/a_HCO3)</Table.Th><Table.Th>pK2</Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                {thin(bs, 8).map((b) => (
                  <Table.Tr key={b.name}>
                    <Table.Td>{solutionName(b.name)}</Table.Td><Table.Td>{fx(b.pH, 3)}</Table.Td>
                    <Table.Td>{fx(logActivityRatio(b, 0), 3)}</Table.Td><Table.Td>{fx(apparentPK(b, 0), 4)}</Table.Td>
                    <Table.Td>{fx(logActivityRatio(b, 1), 3)}</Table.Td><Table.Td>{fx(apparentPK(b, 1), 4)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
          <Text size="sm">
            The apparent exponent is the same in every solution in which both forms are present in comparable amount,
            whatever its pH, ionic strength or composition: the constants are those of the record at the temperature
            set, and the pH, the molalities and the activity coefficients are the engine's.  The largest
            |log10 a_w| of the 44 solutions is {fe(awWorst)}, the size of the water-activity factor left out of the
            exponents.  At the temperature set the exponents are those of the record evaluated at {knobs.T.toFixed(2)} K;
            the record values quoted above are those of 298.15 K.
          </Text>
        </>
      ) : WAIT}
      <Stack gap={4} data-example-recorded="">
        <OriginMark of="engine" run={RECORDED}
          note="the stored results of the case at its own controls (298.15 K, 1 mmol/kg), apparent exponents formed from its rows" />
        <Text size="sm">
          Stored result at 298.15 K and 1 mmol/kg: the apparent exponents are 6.3520 and 10.3290 in every solution
          within a decade, equal to the exponents of the records to the four decimals printed, and the smallest water
          activity of the 44 solutions is 0.9997 (the solution with 8 mmol/kg NaOH).
        </Text>
      </Stack>
    </Example>
  );

  // ---- Example 2: electroneutrality ---------------------------------------------------
  const maxRes = ready ? Math.max(...bs.map((b) => Math.abs(b.chargeResidual))) : null;
  const nImposed = ready ? bs.filter((b) => b.chargeImposed !== 0).length : null;
  const example2 = (
    <Example n={2} title="Charge balance of the 44 solutions">
      <OriginMark of="engine" run={live} set={["temperature", "total carbonate"]}
        note="pH, I, chargeResidual and chargeImposed from the diagnostics of each speciation operation" />
      {ready ? (
        <Table.ScrollContainer minWidth={420}>
          <Table withTableBorder withColumnBorders fz="xs" data-example-charge="">
            <Table.Thead><Table.Tr><Table.Th>quantity</Table.Th><Table.Th>value</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              <Table.Tr><Table.Td>solutions read</Table.Td><Table.Td>{bs.length}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>solutions with electroneutrality imposed, pH solved (chargeImposed = 1)</Table.Td><Table.Td>{nImposed}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>largest |chargeResidual|</Table.Td><Table.Td>{fe(maxRes)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>pH, lowest and highest</Table.Td>
                <Table.Td>{fx(bs[0]?.pH, 3)} ({solutionName(bs[0]?.name)}) and {fx(bs[bs.length - 1]?.pH, 3)} ({solutionName(bs[bs.length - 1]?.name)})</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>ionic strength, lowest and highest, mol/kg</Table.Td>
                <Table.Td>{fe(Math.min(...bs.map((b) => b.I)))} and {fe(Math.max(...bs.map((b) => b.I)))}</Table.Td></Table.Tr>
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      ) : WAIT}
      <Text size="sm">
        Every pH of the series is the output of its own charge balance: the residual of the balance is at the level
        of round-off, and the ionic strength is smallest where the solution is nearest to pure dissolved CO2 and
        largest at the two ends of the titration, where the strong electrolyte is the titrant.
      </Text>
    </Example>
  );

  // ---- Example 3: the pH of the middle solutions ---------------------------------------
  const landmarks = ready ? ([0, 1, 2] as const).map((r) => ({ r, b: nearestRatio(bs, knobs.C_T, r) })) : [];
  const pkMean1 = pk1?.mean ?? null, pkMean2 = pk2?.mean ?? null;
  const example3 = (
    <Example n={3} title="pH at Na/C_T = 0, 1 and 2 against the mean of the exponents">
      <OriginMark of="engine" run={live} set={["temperature", "total carbonate"]}
        note="pH, m and gamma of the solutions nearest to the three titration ratios" />
      <OriginMark of="page" arithmetic="Na/C_T = sodium of the operation's name (mmol/kg) / C_T; estimate = ½(pK1 + pK2) with the means of Example 1; shift = ½ log10(a_CO3/a_CO2) from the engine's molalities and coefficients" />
      {ready && pkMean1 !== null && pkMean2 !== null ? (
        <Table.ScrollContainer minWidth={640}>
          <Table withTableBorder withColumnBorders fz="xs" data-example-landmarks="">
            <Table.Thead><Table.Tr>
              <Table.Th>solution</Table.Th><Table.Th>Na/C_T</Table.Th><Table.Th>pH of the engine</Table.Th>
              <Table.Th>f(CO2), f(HCO3), f(CO3)</Table.Th>
              <Table.Th>½(pK1 + pK2)</Table.Th><Table.Th>½ log10(a_CO3/a_CO2)</Table.Th>
              <Table.Th>sum</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {landmarks.map(({ r, b }) => {
                if (!b) return <Table.Tr key={r}><Table.Td colSpan={7}>no solution at Na/C_T = {r}</Table.Td></Table.Tr>;
                const f = fractions(b);
                const shift = 0.5 * (Math.log10(b.g[2] * b.m[2]) - Math.log10(b.g[0] * b.m[0]));
                const mean = 0.5 * (pkMean1 + pkMean2);
                return (
                  <Table.Tr key={r}>
                    <Table.Td>{solutionName(b.name)}</Table.Td><Table.Td>{fx(baseRatio(b.name, knobs.C_T), 2)}</Table.Td>
                    <Table.Td>{fx(b.pH, 4)}</Table.Td>
                    <Table.Td>{f.map((v) => v.toPrecision(3)).join(", ")}</Table.Td>
                    <Table.Td>{fx(mean, 4)}</Table.Td><Table.Td>{fs(shift, 4)}</Table.Td>
                    <Table.Td>{fx(mean + shift, 4)}</Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      ) : WAIT}
      <Text size="sm">
        The sum of the mean of the exponents and the shift equals the pH of the engine in every row: the identity
        above follows from the two mass-action laws alone.  The textbook estimate, the mean of the exponents, applies
        to the solution of sodium bicarbonate (Na/C_T = 1); the difference between it and the engine's pH is the shift,
        which is set by the unequal amounts of carbonate and dissolved CO2 in that solution and by the activity
        coefficient of the carbonate ion.  Where the titrant amounts of the case no longer reach a ratio, the nearest
        solution is the one tabulated and its own ratio is given.
      </Text>
    </Example>
  );

  // ---- Example 4: the crossings ----------------------------------------------------------
  const crossRows = ready && pkMean1 !== null && pkMean2 !== null
    ? ([[0, 1, pkMean1, "CO2(aq) and HCO3-", "γ(HCO3)/γ(CO2)"], [1, 2, pkMean2, "HCO3- and CO3--", "γ(CO3)/γ(HCO3)"]] as const).map(
      ([a, b, pk, label, ratio]) => {
        const c = crossing(bs, a, b);
        const lg = c ? logGammaRatioAt(bs, c, a, b) : null;
        return { label, ratio, pk, c, lg };
      })
    : [];
  const example4 = (
    <Example n={4} title="The two crossings against the dissociation exponents">
      <OriginMark of="engine" run={live} set={["temperature", "total carbonate"]}
        note="the fractions and activity coefficients of the 44 solutions" />
      <OriginMark of="page" arithmetic="crossing: pH interpolated linearly in the fraction difference between the two solutions that bracket it; log10 of the activity-coefficient ratio interpolated with the same weight; pK from Example 1" />
      {ready && crossRows.length > 0 ? (
        <Table.ScrollContainer minWidth={620}>
          <Table withTableBorder withColumnBorders fz="xs" data-example-crossings="">
            <Table.Thead><Table.Tr>
              <Table.Th>forms in equal amount</Table.Th><Table.Th>pH of the crossing</Table.Th><Table.Th>pK (mean)</Table.Th>
              <Table.Th>pH − pK</Table.Th><Table.Th>log10 of the coefficient ratio</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {crossRows.map((r) => (
                <Table.Tr key={r.label}>
                  <Table.Td>{r.label}</Table.Td>
                  <Table.Td>{r.c ? fx(r.c.pH, 3) : NONE}</Table.Td><Table.Td>{fx(r.pk, 3)}</Table.Td>
                  <Table.Td>{r.c ? fs(r.c.pH - r.pk, 3) : "…"}</Table.Td>
                  <Table.Td>{r.c ? `${fs(r.lg, 3)} (${r.ratio})` : "…"}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      ) : WAIT}
      <Text size="sm">
        Each crossing lies below the exponent of its step by the logarithm of the ratio of the activity coefficients
        of the two forms, the relation above.  The two columns agree to the accuracy of the interpolation between
        solutions a fraction of a pH unit apart.  A crossing reads as absent where the series of solutions does not
        pass through it, which happens when the total carbonate is large against the fixed titrant amounts of the
        case.
      </Text>
      <Stack gap={4} data-example-recorded-crossings="">
        <OriginMark of="engine" run={RECORDED}
          note="the stored results of the case at its own controls, crossings interpolated from its rows" />
        <Text size="sm">
          Stored result at 298.15 K and 1 mmol/kg: the crossings lie at pH {BJERRUM_RECORDED.crossing1} and pH {BJERRUM_RECORDED.crossing2}, against the
          exponents 6.352 and 10.329; the activity coefficient of the carbonate ion is {BJERRUM_RECORDED.gamma1} at the
          first crossing and {BJERRUM_RECORDED.gamma2} at the second.
        </Text>
      </Stack>
    </Example>
  );

  // ---- Example 5: ion pair and closure -----------------------------------------------------
  const worst = ready ? bs.reduce((m, b) => (closure(b) < closure(m) ? b : m), bs[0]!) : null;
  const nAbsent = ready ? bs.filter((b) => b.pair === null).length : null;
  const example5 = (
    <Example n={5} title="Closure of the three drawn forms and the ion pair NaHCO3(aq)">
      <OriginMark of="engine" run={live} set={["temperature", "total carbonate"]}
        note="m of the three forms and of NaHCO3(aq) where the engine reports it" />
      <OriginMark of="page" arithmetic="φ = (m_CO2 + m_HCO3 + m_CO3) / (m_CO2 + m_HCO3 + m_CO3 + m_NaHCO3); an absent pair counts as nothing" />
      {ready && worst ? (
        <>
          <Table.ScrollContainer minWidth={520}>
            <Table withTableBorder withColumnBorders fz="xs" data-example-closure="">
              <Table.Thead><Table.Tr>
                <Table.Th>solution</Table.Th><Table.Th>pH</Table.Th><Table.Th>m(NaHCO3), mol/kg</Table.Th><Table.Th>φ</Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                {[...new Set([worst, ...landmarks.map((l) => l.b).filter((b): b is Beaker => !!b)])].map((b) => (
                  <Table.Tr key={b.name}>
                    <Table.Td>{solutionName(b.name)}{b === worst ? " (smallest φ)" : ""}</Table.Td><Table.Td>{fx(b.pH, 3)}</Table.Td>
                    <Table.Td>{b.pair === null ? "not reported" : fe(b.pair)}</Table.Td>
                    <Table.Td>{closure(b).toFixed(5)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
          <Box px="sm" py={6} style={{ borderLeft: `3px solid ${GRID}` }}>
            <Tex mode="display" src={String.raw`\varphi_{\min} = ` + closure(worst).toFixed(5)} />
          </Box>
          <Text size="sm">
            In {nAbsent} of the {bs.length} solutions the engine reports no ion pair, the solution holding no sodium;
            the diagnostic is then absent, which is a different statement from a reported zero.
          </Text>
        </>
      ) : WAIT}
    </Example>
  );

  // ---- Example 6: temperature -----------------------------------------------------------------
  const sweepRows = sweepReady ? BJERRUM_SWEEP_T.map((T, i) => {
    const b = sweepBs[i]!;
    const s1 = pkSpread(b, 0), s2 = pkSpread(b, 1);
    const c1 = crossing(b, 0, 1), c2 = crossing(b, 1, 2);
    return { T, s1, s2, c1, c2 };
  }) : [];
  const example6 = (
    <Example n={6} title="Exponents and crossings against temperature">
      <OriginMark of="engine" run={liveS} set={["total carbonate"]}
        note="four runs of the case, at the temperatures of the table, at the total carbonate set" />
      <OriginMark of="page" arithmetic="pK = pH − log10 of the activity ratio (Example 1), means over the solutions within a decade; crossings interpolated (Example 4)" />
      {sweepReady ? (
        <Table.ScrollContainer minWidth={560}>
          <Table withTableBorder withColumnBorders fz="xs" data-example-temperature="">
            <Table.Thead><Table.Tr>
              <Table.Th>T, K</Table.Th><Table.Th>pK1</Table.Th><Table.Th>pK2</Table.Th>
              <Table.Th>first crossing</Table.Th><Table.Th>second crossing</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {sweepRows.map((r) => (
                <Table.Tr key={r.T}>
                  <Table.Td>{r.T.toFixed(2)}</Table.Td>
                  <Table.Td>{fx(r.s1?.mean, 4)}</Table.Td><Table.Td>{fx(r.s2?.mean, 4)}</Table.Td>
                  <Table.Td>{r.c1 ? fx(r.c1.pH, 3) : NONE}</Table.Td><Table.Td>{r.c2 ? fx(r.c2.pH, 3) : NONE}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      ) : <Text size="sm" c="dimmed">{sweep.busy ? "the engine is running the four temperatures…" : "the engine's runs have yet to arrive"}</Text>}
      <Text size="sm">
        Both exponents change with temperature by different amounts, and neither follows a straight line in the
        temperature: the engine evaluates the analytic expression of the record, whose terms in log10 T and 1/T^2
        bend the curve, where the textbook relation with one constant enthalpy of reaction is a straight line in
        1/T.  The crossings follow their exponents, shifted by the activity-coefficient terms of Example 4.
      </Text>
    </Example>
  );

  // ---- Example 7: ionic strength (Davies) --------------------------------------------------------
  const base298 = sweepReady ? sweepBs[BJERRUM_SWEEP_T.indexOf(298.15)] : null;
  const pk298 = base298 ? [pkSpread(base298, 0)?.mean ?? null, pkSpread(base298, 1)?.mean ?? null] : [null, null];
  const example7 = (
    <Example n={7} title="Effect of the ionic strength on the crossings (Davies)">
      <OriginMark of={["engine", "page"]} run={{ mode: "recorded", case: BJERRUM_WITNESS, commit: "recorded rows" }}
        arithmetic="first crossing = pK1 + log10 γ1; second crossing = pK2 + log10(γ2/γ1); the ion pairs are left out"
        note={`I, γ of the univalent ion (bicarbonate) and γ of the divalent ion (carbonate) are the engine's rows at ${BJERRUM_DAVIES.T_K} K: the witness with the chloride of four acid beakers set to ${BJERRUM_DAVIES.rows.map((r) => r.Cl_molkg).join(", ")} mol/kg; Davies' law, log10 γ_z = −A z² (√I/(1+√I) − 0.3 I), with the engine's A at that temperature (SpeciationSolver::daviesA)`} />
      <OriginMark of="engine" run={liveS} set={["total carbonate"]} note="pK1 and pK2 at 298.15 K from the sweep of Example 6" />
      {pk298[0] !== null && pk298[1] !== null ? (
        <Table.ScrollContainer minWidth={560}>
          <Table withTableBorder withColumnBorders fz="xs" data-example-davies="">
            <Table.Thead><Table.Tr>
              <Table.Th>chloride set, mol/kg</Table.Th><Table.Th>I, mol/kg</Table.Th><Table.Th>γ (z = 1)</Table.Th><Table.Th>γ (z = 2)</Table.Th>
              <Table.Th>first crossing</Table.Th><Table.Th>second crossing</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {BJERRUM_DAVIES.rows.map((r) => {
                const g1 = r.gamma_z1, g2 = r.gamma_z2;
                return (
                  <Table.Tr key={r.beaker}>
                    <Table.Td>{r.Cl_molkg}</Table.Td><Table.Td>{r.I.toPrecision(3)}</Table.Td>
                    <Table.Td>{g1.toFixed(3)}</Table.Td><Table.Td>{g2.toFixed(3)}</Table.Td>
                    <Table.Td>{(pk298[0]! + Math.log10(g1)).toFixed(2)}</Table.Td>
                    <Table.Td>{(pk298[1]! + Math.log10(g2 / g1)).toFixed(2)}</Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      ) : WAIT}
      <Text size="sm">
        At one ionic strength the coefficient of a univalent ion is the fourth root of that of a divalent ion, so the
        divalent carbonate falls fastest as the ionic strength rises and the second crossing moves furthest.  The
        table is the effect of the activity coefficients alone, at {BJERRUM_DAVIES.T_K} K: the two coefficients and
        the ionic strength of each row are the engine's, in a strong acid that sets the ionic strength (the
        ionic strength the engine prints is its own sum over the species present, a little under the chloride set).
        The values at the ionic strengths of the witness itself are those of Example 4.
      </Text>
    </Example>
  );

  // ---- the chapter: one section per quantity ------------------------------------------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "carbonate-equilibria", title: BJERRUM_STEPS[0]!.title,
      pieces: [bench(figureBench), { kind: "step", n: 1 }, bench(example1)] },
    { id: "electroneutrality", title: BJERRUM_STEPS[1]!.title, pieces: [{ kind: "step", n: 2 }, bench(example2)] },
    { id: "titration-coordinate", title: BJERRUM_STEPS[2]!.title, pieces: [{ kind: "step", n: 3 }, bench(example3)] },
    { id: "crossings", title: BJERRUM_STEPS[3]!.title, pieces: [{ kind: "step", n: 4 }, bench(example4)] },
    { id: "ion-pairing", title: BJERRUM_STEPS[4]!.title, pieces: [{ kind: "step", n: 5 }, bench(example5)] },
    { id: "temperature-ionic-strength", title: BJERRUM_STEPS[5]!.title,
      pieces: [{ kind: "step", n: 6 }, bench(example6), bench(example7)] },
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Carbonate speciation against pH: the Bjerrum diagram",
    question: BJERRUM_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {pts.length > 0 ? (
            <>
              {pts.length} equilibrium calculations span pH {fx(pts[0]?.pH, 2)} to {fx(pts[pts.length - 1]?.pH, 2)}.
              {x1 !== null ? <> CO2(aq) and HCO3<sup>−</sup> are present in equal amounts at pH {x1.toFixed(3)}</> : <> No crossing of CO2(aq) and HCO3<sup>−</sup> lies within the series</>}
              {x2 !== null ? <>, HCO3<sup>−</sup> and CO3<sup>2−</sup> at pH {x2.toFixed(3)}.</> : <>; none of HCO3<sup>−</sup> and CO3<sup>2−</sup> lies within it.</>}
            </>
          ) : "The engine's run has yet to arrive."}
        </Text>
        <OriginMark of={["engine", "page"]} run={live} set={["temperature", "total carbonate"]}
          note="the crossings are interpolated by the chapter's own arithmetic between the engine's points" />
        {pts.length > 0 && <Badge variant="light" tt="none">{BJERRUM_SPECIES.map((s) => s.label).join(", ")}</Badge>}
      </Group>
    ),
    steps: BJERRUM_STEPS, quiz: BJERRUM_QUIZ, limits: BJERRUM_LIMITS,
    blocks,
  };
  return <LessonDocument tool="bjerrum" doc={doc} alerts={alerts} />;
}

export default BjerrumTool;

export { BJERRUM_LIMITS, BJERRUM_OPENING, BJERRUM_QUIZ, BJERRUM_STEPS };
