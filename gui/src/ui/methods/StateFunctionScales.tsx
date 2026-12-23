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
  StateFunctionScales -- the three-scale figure of the step "State functions
  and path quantities: d and delta" (BACKLOG C751b): the same two paths and the
  same doubling of the volume seen as a piston and its diagrams (macro), as
  molecules in two halves of a box (molecular, classical), and as the levels of
  a particle in a box (quantum), under ONE scale control.

  COLOURS (theme tokens, one meaning each, the same in all three panels):
  path 1 blue, path 2 orange, entropy purple.
  WHAT IS THE ENGINE'S: T, P, h, s of the states and the heats and entropy
  changes of stateFunctionFacts.  WHAT IS THE PAGE'S: stateFunctionScales.ts
  (work, positions along a leg, 2^N, level spacing), declared at each mark.
  WHAT IS AN ILLUSTRATION: every movement, the molecule positions, the dots on
  the levels.  Reduced motion: no clock, the final state, still.
\*---------------------------------------------------------------------------*/

import { useEffect, useRef, useState } from "react";
import { Box, Button, Group, Slider, Table, Text, Title } from "@mantine/core";
import { useReducedMotion } from "@mantine/hooks";

import type { RunResult } from "../../adapters/SolverAdapter.js";
import { OriginMark } from "./origin.js";
import { arrangements, gasStates, twoPaths, type GasState, type Leg, type StateName } from "./stateFunctionFacts.js";
import {
  ENTROPY_COLOR, PATH1_COLOR, PATH2_COLOR, arrangement, atProgress, drawLevels, legPoint, legWork,
  levelsBelow, omega, type Scale,
} from "./stateFunctionScales.js";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const g4 = sig(4), g5 = sig(5);
const TEXT = "var(--mantine-color-text)";
const DIM = "var(--mantine-color-dimmed)";
const BORDER = "var(--mantine-color-default-border)";
const CARD = { border: `1px solid ${BORDER}`, borderRadius: 4 } as const;
const E_MAX = 16;
const LOOP_S = 6;

/** PAGE: a triangle wave between lo and hi, for the illustrated motion of a molecule. */
const bounce = (x0: number, speed: number, t: number, lo: number, hi: number): number => {
  const w = hi - lo, s = (((x0 - lo) + speed * t) % (2 * w) + 2 * w) % (2 * w);
  return lo + (s <= w ? s : 2 * w - s);
};

/** A row of toggle buttons (not radio inputs): the selected one has aria-pressed. */
function Choice<T extends string>({ value, onChange, options, label }: {
  value: T; onChange: (v: T) => void; options: readonly { value: T; label: string }[]; label: string;
}): JSX.Element {
  return (
    <Group gap={4} wrap="nowrap" role="group" aria-label={label}>
      {options.map((o) => (
        <Button key={o.value} size="compact-sm" variant={o.value === value ? "filled" : "default"}
          aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</Button>
      ))}
    </Group>
  );
}

export function Legend(): JSX.Element {
  const item = (c: string, label: string, k: string) => (
    <Group gap={4} wrap="nowrap" data-legend={k}>
      <svg width={22} height={8} aria-hidden="true"><line x1={1} y1={4} x2={21} y2={4} stroke={c} strokeWidth={3} data-color={c} /></svg>
      <Text size="xs">{label}</Text>
    </Group>
  );
  return (
    <Group gap="md" wrap="wrap" data-legend-row="">
      {item(PATH1_COLOR, "path 1: heat, then compress", "path1")}
      {item(PATH2_COLOR, "path 2: compress, then heat", "path2")}
      {item(ENTROPY_COLOR, "entropy: the count of arrangements, s", "entropy")}
    </Group>
  );
}

function Arrow({ x, y, len, dir, color, label, dashed }: {
  x: number; y: number; len: number; dir: 1 | -1; color: string; label: string; dashed?: boolean;
}): JSX.Element {
  const L = Math.max(0, len);
  return (
    <g data-arrow={label} aria-hidden="true">
      <line x1={x} y1={y} x2={x + dir * L} y2={y} stroke={color} strokeWidth={3} strokeDasharray={dashed ? "5 3" : undefined} />
      <polygon points={`${x + dir * L},${y} ${x + dir * (L - 7)},${y - 4} ${x + dir * (L - 7)},${y + 4}`} fill={color} />
    </g>
  );
}

interface MacroProps {
  S: Record<StateName, GasState>; legs: readonly Leg[]; path: 1 | 2; u: number; R: number | null; p: ReturnType<typeof twoPaths> & object;
}

function MacroPanel({ S, legs, path, u, R, p }: MacroProps): JSX.Element {
  const color = path === 1 ? PATH1_COLOR : PATH2_COLOR;
  const { leg, f } = atProgress(u);
  const l = legs[leg]!;
  const pt = legPoint(l, S, f);
  const names: StateName[] = ["A", "C1", "B", "C2"];
  const vmax = Math.max(...names.map((n) => S[n].T / (S[n].P / 1e5)));
  const Pmax = Math.max(...names.map((n) => S[n].P / 1e5));
  const smin = Math.min(...names.map((n) => S[n].s)), smax = Math.max(...names.map((n) => S[n].s));
  const Tmin = Math.min(...names.map((n) => S[n].T)), Tmax = Math.max(...names.map((n) => S[n].T));
  // diagram frames, 220 x 200 with a 34 px margin
  const X = (v: number) => 34 + (v / vmax) * 150, YP = (P: number) => 176 - (P / Pmax) * 150;
  const XS = (s: number) => 34 + ((s - smin) / (smax - smin)) * 150, YT = (T: number) => 176 - ((T - Tmin) / (Tmax - Tmin)) * 150;
  const pathsOf = (ls: readonly Leg[], c: string, key: string, fx: (q: ReturnType<typeof legPoint>) => [number, number]) => (
    <polyline key={key} data-path={key} stroke={c} strokeWidth={2.5} fill="none"
      points={ls.flatMap((lg) => Array.from({ length: 25 }, (_, i) => fx(legPoint(lg, S, i / 24)).join(","))).join(" ")} />
  );
  const stateDots = (fx: (n: StateName) => [number, number]) => names.map((n) => {
    const [x, y] = fx(n);
    return (<g key={n}><circle cx={x} cy={y} r={3.5} fill={TEXT} /><text x={n === "C2" ? x - 5 : x + 5} y={y - 5} fontSize={11} fill={TEXT} textAnchor={n === "C2" ? "end" : "start"}>{n}</text></g>);
  });
  // piston: height proportional to v = T / P (page arithmetic), full height 100 px
  const h = (pt.v / vmax) * 100;
  const Qs = legs.map((lg) => lg.Q), Ws = R === null ? [] : legs.map((lg) => legWork(lg, S, R));
  const big = Math.max(...Qs.map(Math.abs), ...Ws.map(Math.abs)) || 1;
  const k = 60 / big; // px per J/mol, declared drawing scale
  const Qn = l.Q, Wn = R === null ? null : legWork(l, S, R);
  return (
    <Box data-panel="macro">
      <Box style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))" }}>
        <svg viewBox="0 0 220 220" width="100%" role="img" data-fig="piston"
          aria-label={`Piston and cylinder following path ${path}; heat ${g5(Qn)} J/mol and work ${g5(Wn)} J/mol on the current leg`}>
          <rect x={60} y={20} width={100} height={110} fill="none" stroke={TEXT} strokeWidth={2} />
          <rect x={61} y={130 - h} width={98} height={h} fill={ENTROPY_COLOR} opacity={0.18} />
          <rect x={58} y={130 - h - 8} width={104} height={8} fill={TEXT} />
          <line x1={110} y1={130 - h - 8} x2={110} y2={14} stroke={TEXT} strokeWidth={3} />
          <Arrow x={110} y={180} len={Math.abs(Qn) * k} dir={Qn >= 0 ? 1 : -1} color={color} label="Q" />
          <text x={20} y={170} fontSize={11} fill={color}>Q {g4(Qn)} J/mol</text>
          {Wn !== null && (<>
            <Arrow x={110} y={206} len={Math.abs(Wn) * k} dir={Wn >= 0 ? 1 : -1} color={color} label="W" dashed />
            <text x={20} y={197} fontSize={11} fill={color}>W on gas {g4(Wn)} J/mol</text>
          </>)}
          <text x={166} y={60} fontSize={11} fill={TEXT}>T {g4(pt.T)} K</text>
          <text x={166} y={76} fontSize={11} fill={TEXT}>P {g4(pt.P / 1e5)} bar</text>
        </svg>
        <svg viewBox="0 0 220 220" width="100%" role="img" data-fig="Pv"
          aria-label="Pressure against molar volume, both paths from A to B and the four states A, C1, B, C2">
          <line x1={34} y1={176} x2={210} y2={176} stroke={TEXT} /><line x1={34} y1={176} x2={34} y2={14} stroke={TEXT} />
          <text x={122} y={210} fontSize={11} fill={TEXT} textAnchor="middle">v ∝ T / P</text>
          <text x={8} y={20} fontSize={11} fill={TEXT}>P</text>
          {pathsOf(p.path1, PATH1_COLOR, "path1", (q) => [X(q.v), YP(q.P / 1e5)])}
          {pathsOf(p.path2, PATH2_COLOR, "path2", (q) => [X(q.v), YP(q.P / 1e5)])}
          {stateDots((n) => [X(S[n].T / (S[n].P / 1e5)), YP(S[n].P / 1e5)])}
          <circle cx={X(pt.v)} cy={YP(pt.P / 1e5)} r={6} fill={color} stroke={TEXT} data-marker="Pv" />
        </svg>
        <svg viewBox="0 0 220 220" width="100%" role="img" data-fig="Ts"
          aria-label="Temperature against molar entropy; both paths reach the same state B">
          <line x1={34} y1={176} x2={210} y2={176} stroke={TEXT} /><line x1={34} y1={176} x2={34} y2={14} stroke={TEXT} />
          <text x={122} y={210} fontSize={11} fill={TEXT} textAnchor="middle">s</text>
          <text x={8} y={20} fontSize={11} fill={TEXT}>T</text>
          {pathsOf(p.path1, PATH1_COLOR, "path1", (q) => [XS(q.s), YT(q.T)])}
          {pathsOf(p.path2, PATH2_COLOR, "path2", (q) => [XS(q.s), YT(q.T)])}
          {stateDots((n) => [XS(S[n].s), YT(S[n].T)])}
          <line x1={XS(pt.s)} y1={176} x2={XS(pt.s)} y2={YT(pt.T)} stroke={ENTROPY_COLOR} strokeWidth={2} strokeDasharray="4 3" />
          <circle cx={XS(pt.s)} cy={YT(pt.T)} r={6} fill={ENTROPY_COLOR} stroke={TEXT} data-marker="Ts" />
        </svg>
      </Box>
      <Text size="xs" mt={4} data-macro-readout="">
        Path {path}, leg {l.from} → {l.to}: Q = {g5(Qn)} J/mol and Δs = {g5(l.dS)} J/(mol K) (engine and page, as in the
        tables above); s now {g5(pt.s)} J/(mol K).  Whole path: Q = {g5(path === 1 ? p.Q1 : p.Q2)} J/mol,
        Δs(A → B) = {g5(path === 1 ? p.dS1 : p.dS2)} J/(mol K).  The other path ends at the same B with
        Δs = {g5(path === 1 ? p.dS2 : p.dS1)} J/(mol K) and Q = {g5(path === 1 ? p.Q2 : p.Q1)} J/mol.
      </Text>
      <OriginMark of="engine"
        note="T, P, s of the four states and the heats and entropy changes of the legs are those of the example above" />
      <OriginMark of="page"
        arithmetic="work on the gas: isobar W = −R (T₂ − T₁) with R = (s(D) − s(A)) / ln 2 from the engine; isotherm W = −Q.  Position along a leg: isobar T linear, isotherm P = P₁ (P₂/P₁)^f.  Piston height ∝ T / P; arrow length = 60 px × |value| / the largest |Q| or |W| of the four legs"
        note="the work, the positions and the drawing scales are the page's arithmetic on engine numbers" />
    </Box>
  );
}

function MolecularPanel({ N, doubled, k, t, motion, R, dsOverLn2 }: {
  N: number; doubled: boolean; k: number; t: number; motion: boolean; R: number | null; dsOverLn2: number | null;
}): JSX.Element {
  const sides = doubled ? arrangement(N, k) : (Array.from({ length: N }, () => 0) as (0 | 1)[]);
  const W0 = 20, W1 = 280, M = 150, top = 14, bot = 104;
  const mol = sides.map((side, i) => {
    const lo = side === 0 ? W0 + 10 : M + 10, hi = side === 0 ? M - 10 : W1 - 10;
    const x0 = lo + ((i * 37 + 11) % 100) / 100 * (hi - lo), y0 = top + 12 + ((i * 53 + 7) % 100) / 100 * (bot - top - 24);
    return motion
      ? { x: bounce(x0, 40 + 13 * i, t, lo, hi), y: bounce(y0, 31 + 9 * i, t, top + 10, bot - 10) }
      : { x: x0, y: y0 };
  });
  const cw = Math.min(46, 250 / N);
  return (
    <Box data-panel="molecular">
      <svg viewBox="0 0 300 240" width="100%" style={{ maxWidth: 440 }} role="img" data-fig="box"
        aria-label={`A box with ${N} molecules, ${doubled ? "partition removed" : "partition in place"}; arrangement ${k + 1} of ${omega(N)} on the grid of counting cells`}>
        <rect x={W0} y={top} width={W1 - W0} height={bot - top} fill="none" stroke={TEXT} strokeWidth={2} />
        {!doubled && <line x1={M} y1={top} x2={M} y2={bot} stroke={TEXT} strokeWidth={3} data-partition="in" />}
        {doubled && <line x1={M} y1={top} x2={M} y2={bot} stroke={DIM} strokeDasharray="3 4" data-partition="out" />}
        {mol.map((m, i) => (
          <g key={i} data-molecule={i}>
            <circle cx={m.x} cy={m.y} r={9} fill={ENTROPY_COLOR} opacity={0.85} />
            <text x={m.x} y={m.y + 4} fontSize={11} fill={TEXT} textAnchor="middle">{i + 1}</text>
          </g>
        ))}
        <text x={W0} y={top - 2} fontSize={10} fill={DIM}>left half</text>
        <text x={W1} y={top - 2} fontSize={10} fill={DIM} textAnchor="end">right half</text>
        <text x={150} y={126} fontSize={11} fill={TEXT} textAnchor="middle">counting cells: one per molecule and half</text>
        {sides.map((side, i) => (
          <g key={i} data-cell-col={i}>
            {[0, 1].map((half) => (
              <rect key={half} x={150 - (N * cw) / 2 + i * cw + 2} y={134 + half * 30} width={cw - 4} height={26}
                fill={side === half && (doubled || half === 0) ? ENTROPY_COLOR : "none"}
                opacity={side === half ? 0.8 : 1} stroke={DIM} data-cell={`${i}-${half}`} data-on={side === half ? "yes" : "no"} />
            ))}
          </g>
        ))}
        <text x={14} y={152} fontSize={10} fill={DIM} textAnchor="start">L</text>
        <text x={14} y={182} fontSize={10} fill={DIM} textAnchor="start">R</text>
      </svg>
      <Table withTableBorder withColumnBorders fz="xs" data-counter="">
        <Table.Tbody>
          <Table.Tr><Table.Td>arrangements before / after</Table.Td>
            <Table.Td data-omega="">Ω₁ = 1 and Ω₂ = 2<sup>{N}</sup> = {omega(N)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>ratio</Table.Td><Table.Td data-ratio="">Ω₂ / Ω₁ = 2<sup>N</sup> = {omega(N)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>entropy gained</Table.Td>
            <Table.Td>ΔS = k ln (Ω₂ / Ω₁) = N k ln 2 → n R ln 2, with N = n N<sub>A</sub></Table.Td></Table.Tr>
          <Table.Tr><Table.Td>engine, same doubling</Table.Td>
            <Table.Td data-engine-ratio="">(s(D) − s(A)) / ln 2 = {g5(dsOverLn2)} J/(mol K), R = {g5(R)} J/(mol K)</Table.Td></Table.Tr>
        </Table.Tbody>
      </Table>
      <OriginMark of="page" arithmetic="Ω₂/Ω₁ = 2^N (each molecule has twice the places); ΔS = k ln 2^N = N k ln 2; per mole n R ln 2"
        note="the count is the page's argument and is exact; the last row is the engine's number (states D and A of the example), the value the count predicts" />
      <OriginMark of="assumption" assumed="the motion and the positions of the molecules are an illustration; only the sides (left or right) are counted"
        note="illustration" />
    </Box>
  );
}

function QuantumPanel({ N, L, doubled, zoom, t, motion }: {
  N: number; L: number; doubled: boolean; zoom: number; t: number; motion: boolean;
}): JSX.Element {
  const H = 190, y0 = 214;
  const { lines, band } = drawLevels(E_MAX, L, H);
  const n1 = levelsBelow(E_MAX, doubled ? L / 2 : L), n2 = levelsBelow(E_MAX, doubled ? L : L * 2);
  const nLow = lines.length;
  const dots = Array.from({ length: N }, (_, i) => {
    const y = nLow > 0 ? lines[Math.min(nLow - 1, (i * 3) % nLow)]! : (band ? band[0] : 0);
    const x0 = 80 + ((i * 41 + 13) % 100) / 100 * 170;
    return { x: motion ? bounce(x0, 20 + 7 * i, t, 70, 262) : x0, y };
  });
  return (
    <Box data-panel="quantum">
      <svg viewBox="0 0 300 240" width="100%" style={{ maxWidth: 440 }} role="img" data-fig="levels"
        aria-label={`Energy levels of a particle in a box of length ${L} below one energy; ${levelsBelow(E_MAX, L)} levels, ${lines.length} drawn as lines and the rest merged into a band`}>
        <line x1={40} y1={y0} x2={40} y2={y0 - H - 8} stroke={TEXT} />
        <text x={8} y={20} fontSize={11} fill={TEXT}>E</text>
        {band && (
          <rect x={44} y={y0 - band[1]} width={236} height={Math.max(1.5, band[1] - band[0])}
            fill={ENTROPY_COLOR} opacity={0.35} data-band="" />
        )}
        {lines.map((y, i) => (
          <line key={i} x1={44} y1={y0 - y} x2={280} y2={y0 - y} stroke={ENTROPY_COLOR} strokeWidth={1.5} data-level="" />
        ))}
        <line x1={44} y1={y0 - H} x2={280} y2={y0 - H} stroke={DIM} strokeDasharray="4 3" />
        <text x={46} y={y0 - H - 4} fontSize={9} fill={DIM}>E max</text>
        {dots.map((d, i) => (<circle key={i} cx={d.x} cy={y0 - d.y - 5} r={4.5} fill={TEXT} data-dot={i} />))}
        <text x={150} y={236} fontSize={10} fill={DIM} textAnchor="middle">box length L = {L} (units of the first box)</text>
      </svg>
      <Table withTableBorder withColumnBorders fz="xs" data-levels-count="">
        <Table.Tbody>
          <Table.Tr><Table.Td>levels below E max, box L</Table.Td><Table.Td data-n1="">⌊L √E<sub>max</sub>⌋ = {n1} for L = {doubled ? L / 2 : L}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>levels below E max, box 2L</Table.Td><Table.Td data-n2="">{n2}: twice as many, so 2<sup>N</sup> = {omega(N)} for N = {N} molecules</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>level spacing</Table.Td><Table.Td>E<sub>n+1</sub> − E<sub>n</sub> ∝ (2n + 1) / L²; {zoom > 0 ? "zoomed out, the lines closer than 3 px are drawn as one band, the continuum of the molecular panel" : "full detail"}</Table.Td></Table.Tr>
        </Table.Tbody>
      </Table>
      <OriginMark of="page" arithmetic="E_n ∝ n² / L² (particle in a box); levels below E_max: ⌊L √E_max⌋; drawing: E_max = 16 in units of the first level of the first box, 190 px high"
        note="the counts and the spacings are the page's arithmetic; no energy in joules is shown" />
      <OriginMark of="assumption" assumed="the dots on the levels and their motion are an illustration (which levels the molecules occupy is not computed)"
        note="illustration" />
      <Text size="xs" mt={4} data-quantum-note="">
        Quantum mechanics fixes the size of the counting cell (h) and the N! of identical molecules, so the tables
        hold absolute entropies (third law, Sackur-Tetrode).  A ΔS, the difference of two entropies of one gas,
        needs neither.
      </Text>
    </Box>
  );
}

export function StateFunctionScales({ run, reducedMotion }: { run: RunResult | null; reducedMotion?: boolean }): JSX.Element {
  const hook = useReducedMotion() ?? false;
  const reduced = reducedMotion ?? hook;
  const S0 = gasStates(run), p = twoPaths(run), a = arrangements(run);
  const [scale, setScale] = useState<Scale>("macro");
  const [path, setPath] = useState<1 | 2>(1);
  const [u, setU] = useState(1);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [doubled, setDoubled] = useState(true);
  const [N, setN] = useState(4);
  const [k, setK] = useState(0);
  const [zoomExp, setZoomExp] = useState(0);
  const clock = useRef(0);
  useEffect(() => {
    if (!playing || reduced) return undefined;
    let raf = 0, last = performance.now(), shown = last;
    const tick = (now: number) => {
      clock.current += (now - last) / 1000; last = now;
      if (now - shown > 40) { shown = now; setT(clock.current); setU(Math.min(1, (clock.current % LOOP_S) / (LOOP_S - 1))); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, reduced]);
  useEffect(() => { if (reduced) setPlaying(false); }, [reduced]);
  const motion = playing && !reduced;
  const total = omega(N);
  const L = 2 ** zoomExp * (doubled ? 2 : 1);
  const ok = !!(S0.A && S0.C1 && S0.B && S0.C2 && p);
  const S = S0 as Record<StateName, GasState>;
  const dim = (s: Scale) => (scale === s ? 1 : 0.55);
  return (
    <Box p="xs" mt="sm" style={CARD} data-card="state-function-scales" data-animated={motion ? "yes" : "no"}
      data-reduced-motion={reduced ? "yes" : "no"}>
      <Title order={5}>Example 2. The same change at three scales</Title>
      <Text size="sm" mt={4}>
        One colour per meaning in every panel: path 1, path 2, and the entropy.  The scale control picks the panel in
        focus; the other two stay visible.  Moving along the two paths of Example 1 is the macroscopic view; doubling
        the volume (state A to state D) is counted in the molecular and the quantum panels.
      </Text>
      <Legend />
      <Group gap="sm" mt={6} wrap="wrap" align="center" data-controls="">
        <Choice<Scale> value={scale} onChange={setScale} label="Scale in focus"
          options={[{ value: "macro", label: "Macro" }, { value: "molecular", label: "Molecular" }, { value: "quantum", label: "Quantum" }]} />
        <Choice<"1" | "2"> value={String(path) as "1" | "2"} onChange={(v) => setPath(v === "2" ? 2 : 1)} label="Path shown in the macro panel"
          options={[{ value: "1", label: "Path 1" }, { value: "2", label: "Path 2" }]} />
        <Button size="compact-sm" variant="default" disabled={reduced} aria-pressed={playing}
          onClick={() => { if (!playing) { clock.current = 0; } setPlaying(!playing); }}>{playing ? "Pause" : "Animate"}</Button>
        <Button size="compact-sm" variant="default" aria-pressed={doubled} onClick={() => setDoubled(!doubled)}>
          {doubled ? "Put the partition back" : "Remove the partition"}
        </Button>
        {reduced && <Text size="xs" c="dimmed">reduced motion: still pictures; the sliders move them</Text>}
      </Group>
      <Group gap="sm" mt={4} wrap="wrap" align="center">
        <Text size="xs">progress on the path</Text>
        <Slider style={{ flex: "1 1 140px", minWidth: 110 }} min={0} max={1} step={0.01} value={u}
          onChange={(v) => { setPlaying(false); setU(v); }} label={(v) => `${Math.round(v * 100)} %`} aria-label="Progress along the path" />
        <Text size="xs">molecules N = {N}</Text>
        <Slider style={{ flex: "0 1 100px", minWidth: 80 }} min={1} max={4} step={1} value={N}
          onChange={(v) => { setN(v); setK(Math.min(k, omega(v) - 1)); }} aria-label="Number of molecules" />
        <Text size="xs">zoom: box length ×{2 ** zoomExp}</Text>
        <Slider style={{ flex: "0 1 100px", minWidth: 80 }} min={0} max={5} step={1} value={zoomExp}
          onChange={setZoomExp} aria-label="Zoom out the energy levels" />
      </Group>
      <Text size="xs" c="dimmed" mt={2}>Scale control: the colours are the same, the objects become smaller from top to bottom.</Text>

      <Box mt="sm" style={{ opacity: dim("macro") }} data-focus={scale === "macro" ? "yes" : "no"}>
        <Title order={6}>1. Macro: piston, P-v and T-s</Title>
        {ok ? <MacroPanel S={S} legs={path === 1 ? p!.path1 : p!.path2} path={path} u={u}
          R={a ? a.ratio : null} p={p!} /> : <Text size="xs" c="dimmed" data-panel="macro">waiting for the engine run</Text>}
      </Box>
      <Box mt="sm" style={{ opacity: dim("molecular") }} data-focus={scale === "molecular" ? "yes" : "no"}>
        <Title order={6}>2. Molecular, classical: counting arrangements</Title>
        <MolecularPanel N={N} doubled={doubled} k={k} t={t} motion={motion} R={a ? a.ratio : null} dsOverLn2={a ? a.ratio : null} />
        <Group gap="sm" wrap="wrap" align="center" data-arrangements="">
          <Button size="compact-xs" variant="default" disabled={!doubled} onClick={() => setK((k + total - 1) % total)}>Previous</Button>
          <Text size="xs" data-arrangement-index="">arrangement {doubled ? k + 1 : 1} of {doubled ? total : 1}</Text>
          <Button size="compact-xs" variant="default" disabled={!doubled} onClick={() => setK((k + 1) % total)}>Next</Button>
          <Slider style={{ flex: "1 1 120px", minWidth: 100 }} min={0} max={total - 1} step={1} value={Math.min(k, total - 1)}
            disabled={!doubled} onChange={setK} aria-label="Arrangement shown" />
        </Group>
      </Box>
      <Box mt="sm" style={{ opacity: dim("quantum") }} data-focus={scale === "quantum" ? "yes" : "no"}>
        <Title order={6}>3. Quantum: the levels of a particle in a box</Title>
        <QuantumPanel N={N} L={L} doubled={doubled} zoom={zoomExp} t={t} motion={motion} />
      </Box>
    </Box>
  );
}
