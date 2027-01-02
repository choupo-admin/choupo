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
  The ultrafiltration bench page (tool id `uf-virtual-lab`; C702 slice S2):
  the flow sheet of the LabStak M20 bench with the engine's numbers, the two
  record tables of the protocol as forms, the three figures of the report, the
  optimum concentration by its three readings, the two student groups' data
  as measured, and four problems.  Every number is read through
  ufBenchModel.ts (one home); the page holds no k, no c_g, no flux.
\*---------------------------------------------------------------------------*/

import { Suspense, lazy, useMemo, useState } from "react";
import { Box, Button, Group, NumberInput, SegmentedControl, Stack, Switch, Table, Text, Title } from "@mantine/core";

import type { LessonBlock, Piece } from "../lessonDocument.js";
import { OriginMark } from "../origin.js";
import { UF_STEPS } from "../ufBenchLesson.js";
import { useNarrowViewport } from "../methodsChrome.js";
import { useUfBenchRun } from "./useUfBenchRun.js";
import {
  RUN, cgOverE, isOnPlateau, checkTable3Row, checkTable5Row, declaredCg, declaredK, diafiltrationTimeFactor, diavolumes, fitGel,
  fluxLMH, gelFlux, measuredPoints, optimumTotalTime, parabolaOptimum, parabolaThrough, permeanceThroughOrigin,
  permeateMLs, plateauPoints, readings, rejectionNaClPct, totalTimeFactor, type RowVerdict, type Table3Row, type Table5Row, type UfRun,
} from "./ufBenchModel.js";

const UfBench3D = lazy(() => import("./ufBench3d/UfBench3D.js"));

export const UF_THEORY_LABEL = "sec:uf-gel-plateau";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const g3 = sig(3), g4 = sig(4);
export const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
export const PALETTE = ["blue", "teal", "orange", "grape", "red", "cyan"].map((c) => `var(--mantine-color-${c}-6)`);
const INK = "var(--mantine-color-text)";
const GRID = "var(--mantine-color-default-border)";

const num = (s: string | undefined): number => (s === undefined || s.trim() === "" ? NaN : Number(s.replace(",", ".")));

// ---- one small plot ------------------------------------------------------------

export interface Series {
  key: string; label: string; color: string; pts: { x: number; y: number }[];
  line?: boolean; dash?: boolean; marker?: "circle" | "square" | "triangle" | "diamond"; open?: boolean;
  /** drawn but not named in the legend: another entry speaks for it */
  quiet?: boolean;
}
export interface VLine { x: number; label: string; color: string; dash?: boolean }

function ticks(lo: number, hi: number): number[] {
  const raw = (hi - lo) / 5, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Number(v.toPrecision(10)));
  return out;
}

/** The mark of a series beside its name in the legend, as it is drawn in the figure. */
const swatch = (s: Series): string =>
  s.marker === "square" ? (s.open ? "□" : "■") : s.marker === "triangle" ? (s.open ? "△" : "▲")
    : s.marker === "diamond" ? (s.open ? "◇" : "◆") : s.marker === "circle" ? (s.open ? "○" : "●") : s.dash ? "- -" : "—";

export function Plot({ id, xlabel, ylabel, xr, yr, series, vlines = [], xtickFmt }: {
  id: string; xlabel: string; ylabel: string; xr: [number, number]; yr: [number, number];
  series: Series[]; vlines?: VLine[]; xtickFmt?: (v: number) => string;
}): JSX.Element {
  // on a phone the figure keeps its letters: a narrower drawing, not a smaller one
  const narrow = useNarrowViewport();
  const W = narrow ? 370 : 520, H = narrow ? 290 : 320, L = narrow ? 50 : 58, R = 14, T = 14, B = 46;
  const X = (x: number) => L + ((x - xr[0]) / (xr[1] - xr[0])) * (W - L - R);
  const Y = (y: number) => H - B - ((y - yr[0]) / (yr[1] - yr[0])) * (H - T - B);
  const mk = (s: Series, x: number, y: number, i: number): JSX.Element => {
    const fill = s.open ? "none" : s.color, common = { stroke: s.color, strokeWidth: 1.6, fill };
    if (s.marker === "square") return <rect key={i} x={x - 4} y={y - 4} width={8} height={8} {...common} />;
    if (s.marker === "triangle") return <polygon key={i} points={`${x},${y - 5} ${x - 5},${y + 4} ${x + 5},${y + 4}`} {...common} />;
    if (s.marker === "diamond") return <polygon key={i} points={`${x},${y - 6} ${x + 6},${y} ${x},${y + 6} ${x - 6},${y}`} {...common} />;
    return <circle key={i} cx={x} cy={y} r={4} {...common} />;
  };
  return (
    <Box style={SCROLL} data-uf-plot={id}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: W }} role="img" aria-label={`${ylabel} against ${xlabel}`}>
        {ticks(xr[0], xr[1]).map((t) => (
          <g key={`x${t}`}>
            <line x1={X(t)} x2={X(t)} y1={T} y2={H - B} stroke={GRID} strokeWidth={0.6} />
            <text x={X(t)} y={H - B + 14} fontSize={11} textAnchor="middle" fill={INK}>{xtickFmt ? xtickFmt(t) : t}</text>
          </g>
        ))}
        {ticks(yr[0], yr[1]).map((t) => (
          <g key={`y${t}`}>
            <line x1={L} x2={W - R} y1={Y(t)} y2={Y(t)} stroke={GRID} strokeWidth={0.6} />
            <text x={L - 6} y={Y(t) + 4} fontSize={11} textAnchor="end" fill={INK}>{t}</text>
          </g>
        ))}
        <rect x={L} y={T} width={W - L - R} height={H - T - B} fill="none" stroke={INK} strokeWidth={0.8} />
        {vlines.map((v, i) => (
          <line key={`v${i}`} x1={X(v.x)} x2={X(v.x)} y1={T} y2={H - B} stroke={v.color} strokeWidth={1.4} strokeDasharray={v.dash ? "5 3" : undefined} />
        ))}
        {series.map((s) => (
          <g key={s.key}>
            {s.line && s.pts.length > 1 && (
              <polyline fill="none" stroke={s.color} strokeWidth={1.8} strokeDasharray={s.dash ? "6 3" : undefined}
                points={s.pts.map((p) => `${X(p.x)},${Y(p.y)}`).join(" ")} />
            )}
            {s.marker && s.pts.map((p, i) => mk(s, X(p.x), Y(p.y), i))}
          </g>
        ))}
        {vlines.map((v, i) => {
          // the label stands on the side of its line where neither the frame nor another line cuts it
          const wide = 3 + 5.4 * v.label.length, x = X(v.x);
          const cut = x + wide > W - R || vlines.some((u) => X(u.x) > x && X(u.x) < x + wide);
          const left = cut && x - wide > L;
          return (
            <text key={`l${i}`} x={left ? x - 3 : x + 3} y={T + 12 + 13 * i} fontSize={10.5} fill={v.color} textAnchor={left ? "end" : "start"}
              stroke="var(--mantine-color-body)" strokeWidth={3} style={{ paintOrder: "stroke" }}>{v.label}</text>
          );
        })}
        <text x={(L + W - R) / 2} y={H - 6} fontSize={12} textAnchor="middle" fill={INK}>{xlabel}</text>
        <text transform={`translate(14 ${(T + H - B) / 2}) rotate(-90)`} fontSize={12} textAnchor="middle" fill={INK}>{ylabel}</text>
      </svg>
      <Stack gap={0} mt={2}>
        {[...series.filter((s) => !s.quiet), ...vlines.map((v): Series => ({ key: v.label, label: v.label, color: v.color, line: true, dash: v.dash, pts: [] }))].map((s) => (
          <Text key={s.key} size="xs"><Text span fw={700} style={{ color: s.color }}>{swatch(s)}</Text> {s.label}</Text>
        ))}
      </Stack>
    </Box>
  );
}

// ---- the page's data ---------------------------------------------------------------

/** Every concentration of the chapter, run or measured; a concentration keeps one color in all the figures. */
const concentrationsOf = (run: UfRun): number[] =>
  [...new Set([...run.solutions.map((s) => s.c_PEG_gL), ...[...run.groups.A.rows, ...run.groups.B.rows].map((r) => r[0] as number)])].sort((a, b) => a - b);
export const concentrationColour = (c: number, run: UfRun = RUN): string => PALETTE[Math.max(concentrationsOf(run).indexOf(c), 0) % PALETTE.length]!;

function useBenchData(run: UfRun) {
  return useMemo(() => {
    const concs = concentrationsOf(run), colourOf = (c: number): string => concentrationColour(c, run);
    const top = Math.max(...run.tmp_bar);
    const plateau = plateauPoints(run);
    const measured = measuredPoints(run);
    // each group's plateau: the highest printed pressure of each of its PEG concentrations
    const groupPlateau = (g: "A" | "B") => {
      const rows = measured.filter((m) => m.group === g && m.C > 0);
      return [...new Set(rows.map((r) => r.C))].map((C) => {
        const rs = rows.filter((r) => r.C === C);
        const m = rs.reduce((a, b) => (b.TMP > a.TMP ? b : a));
        return { C, J: m.J, TMP: m.TMP };
      });
    };
    return { concs, colourOf, top, plateau, measured, plateauA: groupPlateau("A"), plateauB: groupPlateau("B"),
      Lp: permeanceThroughOrigin(run).Lp, k: declaredK(run), cg: declaredCg(run) };
  }, [run]);
}

const nameOf = (id: string, c: number): string => (id === "water" ? "distilled water" : `PEG ${c} g/L + NaCl`);

// ---- 1. the bench ------------------------------------------------------------------

function BenchSchematic({ id, tmp, run, gel }: { id: string; tmp: number; run: UfRun; gel: boolean }): JSX.Element {
  const r = readings(id, tmp, run), sol = run.solutions.find((s) => s.id === id)!;
  const R = rejectionNaClPct(id, tmp, run);
  const salted = R !== null, cPerm = run.c_NaCl_gL * (1 - (R ?? 0) / 100);
  const stroke = INK, w = 1.6;
  const gauge = (x: number, y: number, label: string, val: number): JSX.Element => (
    <g>
      <circle cx={x} cy={y} r={20} fill="none" stroke={stroke} strokeWidth={w} />
      <line x1={x} y1={y} x2={x + 13 * Math.cos(Math.PI * (0.85 + 1.3 * (val / 8)))} y2={y + 13 * Math.sin(Math.PI * (0.85 + 1.3 * (val / 8)))} stroke={stroke} strokeWidth={w} />
      <text x={x} y={y - 26} fontSize={11} textAnchor="middle" fill={INK}>{label}</text>
      <text x={x} y={y + 36} fontSize={12} textAnchor="middle" fill={INK} fontWeight={700}>{g3(val)} bar</text>
    </g>
  );
  return (
    <Box style={SCROLL} data-uf-schematic="">
      <svg viewBox="0 0 760 330" width="100%" style={{ maxWidth: 1000, minWidth: 620 }} role="img" aria-label="Flow sheet of the ultrafiltration bench with the engine's numbers">
        {/* tank */}
        <rect x={10} y={150} width={112} height={110} fill="none" stroke={stroke} strokeWidth={w} />
        <rect x={10} y={185} width={112} height={75} fill={PALETTE[0]} opacity={0.18} />
        <text x={66} y={142} fontSize={12} textAnchor="middle" fill={INK}>tank</text>
        <text x={58} y={205} fontSize={10.5} textAnchor="middle" fill={INK}>{salted ? `PEG ${sol.c_PEG_gL} g/L` : nameOf(id, sol.c_PEG_gL)}</text>
        <text x={58} y={222} fontSize={10.5} textAnchor="middle" fill={INK}>{salted ? `NaCl ${run.c_NaCl_gL} g/L` : "no salt"}</text>
        <text x={58} y={239} fontSize={10.5} textAnchor="middle" fill={INK}>{g3(r.T_C)} °C</text>
        <line x1={110} y1={165} x2={110} y2={225} stroke={stroke} strokeWidth={w} />
        <text x={4} y={276} fontSize={10.5} fill={INK}>probe of the salt meter</text>
        {/* pump */}
        <line x1={122} y1={250} x2={175} y2={250} stroke={stroke} strokeWidth={w} />
        <circle cx={195} cy={250} r={20} fill="none" stroke={stroke} strokeWidth={w} />
        <text x={195} y={254} fontSize={11} textAnchor="middle" fill={INK}>P</text>
        <text x={195} y={288} fontSize={11} textAnchor="middle" fill={INK}>pump</text>
        <line x1={215} y1={250} x2={260} y2={250} stroke={stroke} strokeWidth={w} />
        <line x1={260} y1={250} x2={260} y2={130} stroke={stroke} strokeWidth={w} />
        {/* module */}
        <line x1={260} y1={130} x2={310} y2={130} stroke={stroke} strokeWidth={w} />
        <rect x={310} y={92} width={170} height={78} fill="none" stroke={stroke} strokeWidth={w} />
        <line x1={310} y1={131} x2={480} y2={131} stroke={stroke} strokeWidth={1} strokeDasharray="5 3" />
        <text x={395} y={86} fontSize={12} textAnchor="middle" fill={INK}>plate-and-frame module, {g3(run.area_m2)} m²</text>
        <text x={395} y={116} fontSize={11} textAnchor="middle" fill={INK}>retentate side</text>
        <text x={395} y={149} fontSize={10} textAnchor="middle" fill={gel ? PALETTE[4] : INK}>{gel ? "gel at the wall: no flux gain" : "membrane limits the flux"}</text>
        <text x={395} y={163} fontSize={9.5} textAnchor="middle" fill={INK}>membrane (10 kDa)</text>
        {/* gauges */}
        {gauge(285, 34, "P_f", r.Pf_bar)}
        {gauge(505, 34, "P_r", r.Pr_bar)}
        {/* retentate return, back-pressure valve */}
        <line x1={480} y1={130} x2={560} y2={130} stroke={stroke} strokeWidth={w} />
        <polygon points="560,118 560,142 590,130" fill="none" stroke={stroke} strokeWidth={w} />
        <polygon points="620,118 620,142 590,130" fill="none" stroke={stroke} strokeWidth={w} />
        <text x={590} y={110} fontSize={11} textAnchor="middle" fill={INK}>back-pressure valve</text>
        <line x1={620} y1={130} x2={660} y2={130} stroke={stroke} strokeWidth={w} />
        <line x1={660} y1={130} x2={660} y2={190} stroke={stroke} strokeWidth={w} strokeDasharray="4 3" />
        <line x1={660} y1={190} x2={66} y2={190} stroke={stroke} strokeWidth={w} strokeDasharray="4 3" />
        <line x1={66} y1={190} x2={66} y2={185} stroke={stroke} strokeWidth={w} strokeDasharray="4 3" />
        <text x={560} y={208} fontSize={10.5} textAnchor="middle" fill={INK}>retentate to the tank (total recycle)</text>
        {/* permeate to the cylinder on the balance */}
        <line x1={395} y1={170} x2={395} y2={235} stroke={stroke} strokeWidth={w} />
        <rect x={370} y={235} width={50} height={64} fill="none" stroke={stroke} strokeWidth={w} />
        <rect x={371} y={299 - 64 * 0.4} width={48} height={64 * 0.4} fill={PALETTE[1]} opacity={0.3} />
        <rect x={355} y={299} width={80} height={8} fill="none" stroke={stroke} strokeWidth={w} />
        <text x={445} y={264} fontSize={11} fill={INK}>cylinder {r.dV_mL} mL</text>
        <text x={445} y={279} fontSize={11} fill={INK}>stopwatch {g4(r.dt_s)} s</text>
        <text x={445} y={294} fontSize={10.5} fill={INK}>{salted ? `permeate NaCl ${cPerm.toFixed(4)} g/L` : "permeate: water"}</text>
        <text x={395} y={322} fontSize={10.5} textAnchor="middle" fill={INK}>permeate cylinder on the balance (switched off)</text>
        <text x={640} y={250} fontSize={11} fill={INK}>recirculation 5 L/min</text>
        <text x={640} y={264} fontSize={10} fill={INK}>(set by the protocol)</text>
      </svg>
    </Box>
  );
}

function BenchSection({ run }: { run: ReturnType<typeof useUfBenchRun> }): JSX.Element {
  const d = useBenchData(run.run);
  const [id, setId] = useState("PEG20");
  const [tmp, setTmp] = useState(String(run.run.tmp_bar[1]));
  const T = Number(tmp), sol = run.run.solutions.find((s) => s.id === id)!;
  const J = fluxLMH(id, T, run.run), gel = isOnPlateau(id, T, run.run);
  const sheet = <BenchSchematic id={id} tmp={T} run={run.run} gel={gel} />;
  const Rs = rejectionNaClPct(id, T, run.run);
  const knee = sol.c_PEG_gL > 0 ? (d.k * Math.log(d.cg / sol.c_PEG_gL)) / d.Lp : NaN;
  const sorted = [...run.run.tmp_bar].sort((a, b) => a - b);
  return (
    <Stack gap="sm" data-uf-bench="">
      <Group gap="md" align="flex-end" wrap="wrap">
        <Box>
          <Text size="xs" fw={700}>Solution in the tank</Text>
          <SegmentedControl size="xs" value={id} onChange={setId} data-uf-solution=""
            data={run.run.solutions.map((s) => ({ value: s.id, label: s.id === "water" ? "water" : `${s.c_PEG_gL} g/L` }))} />
        </Box>
        <Box>
          <Text size="xs" fw={700}>Transmembrane pressure, bar</Text>
          <SegmentedControl size="xs" value={tmp} onChange={setTmp} data-uf-tmp=""
            data={sorted.map((t) => ({ value: String(t), label: String(t) }))} />
        </Box>
        <OriginMark of={["engine", "page"]} run={run.origin}
          arithmetic="the cylinder time is the cylinder volume over the engine's permeate flow; the knee is k ln(c_g/C)/L_p"
          note="a recorded sweep of the case, not run in this browser" />
      </Group>
      <Text size="sm">
        The orange wheel is the back-pressure valve and the orange handle under the tank changes the solution; both do the same as the
        two controls above and step through the states of the run.
      </Text>
      <Suspense fallback={sheet}>
        <UfBench3D id={id} tmp={T} run={run.run} onSolution={setId} onPressure={(v) => setTmp(String(v))} drawing={sheet} />
      </Suspense>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="sm" data-uf-readout="">
          <Table.Tbody>
            <Table.Tr><Table.Th>Flux J_v</Table.Th><Table.Td data-uf-flux="">{g4(J)} L/(m² h)</Table.Td>
              <Table.Td>{gel ? "gel plateau: the flux no longer depends on the pressure" : "pressure-controlled: the clean-membrane line"}</Table.Td></Table.Tr>
            <Table.Tr><Table.Th>Permeate flow</Table.Th><Table.Td>{g3(permeateMLs(id, T, run.run))} mL/s</Table.Td>
              <Table.Td>area {g3(run.run.area_m2)} m²</Table.Td></Table.Tr>
            <Table.Tr><Table.Th>Rejection of NaCl</Table.Th><Table.Td data-uf-rs="">{Rs === null ? "—" : `${g3(Rs)} %`}</Table.Td>
              <Table.Td>{Rs === null ? "no salt in the tank" : "observed: one minus the permeate concentration over that of the tank, with the sieving that the case declares"}</Table.Td></Table.Tr>
            <Table.Tr><Table.Th>Rejection of PEG</Table.Th>
              <Table.Td>{sol.c_PEG_gL > 0 ? `${g3((1 - run.run.sieving.PEG20000) * 100)} %` : "—"}</Table.Td>
              <Table.Td>{sol.c_PEG_gL > 0 ? "declared (the protocol assumes it); the engine does not compute it" : "no PEG in the tank"}</Table.Td></Table.Tr>
            <Table.Tr><Table.Th>Knee pressure</Table.Th><Table.Td>{Number.isFinite(knee) ? `${g3(knee)} bar` : "—"}</Table.Td>
              <Table.Td>{Number.isFinite(knee) ? "above it the flux is on the plateau" : "no plateau for pure water"}</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed">
        The feed pressure of the case is fixed and the sweep moves the permeate side, which gives the same transmembrane pressure;
        the channel pressure drop lies outside the model, so both gauges read it.  Nothing here is a measurement.
      </Text>
    </Stack>
  );
}

// ---- 2. the two record tables --------------------------------------------------------

type Fields = Record<string, string>;
const T3F = ["Pf", "Pr", "dV", "dt", "J"] as const;
const T5F = ["Pf", "Pr", "rate", "cT", "cP", "Rs"] as const;

function VerdictLine({ v }: { v: RowVerdict | null }): JSX.Element | null {
  if (!v) return null;
  if (v.blanks > 0) return <Text size="xs" c="dimmed" data-uf-verdict="incomplete">{`not complete: ${v.blanks} ${v.blanks === 1 ? "number" : "numbers"} to type`}</Text>;
  return v.ok
    ? <Text size="xs" c="teal" data-uf-verdict="ok">consistent with the bench</Text>
    : <Stack gap={0} data-uf-verdict="wrong">{v.messages.map((m) => <Text key={m} size="xs" c="red">{m}</Text>)}</Stack>;
}

function TablesSection({ run }: { run: UfRun }): JSX.Element {
  const [f3, setF3] = useState<Fields>({});
  const [f5, setF5] = useState<Fields>({});
  const [checked, setChecked] = useState(false);
  const tmps = [...run.tmp_bar].sort((a, b) => a - b);
  const peg = run.solutions.filter((s) => s.c_PEG_gL > 0);
  const cell = (store: Fields, set: (f: Fields) => void, key: string): JSX.Element => (
    <input aria-label={key} data-uf-input={key} value={store[key] ?? ""} onChange={(e) => set({ ...store, [key]: e.target.value })}
      style={{ width: 62, font: "inherit", padding: "1px 3px", background: "transparent", color: "inherit",
        border: "1px solid var(--mantine-color-default-border)", borderRadius: 3 }} />
  );
  const row3 = (t: number): Table3Row => ({
    Pf: num(f3[`${t}|Pf`]), Pr: num(f3[`${t}|Pr`]), dV_mL: num(f3[`${t}|dV`]), dt_s: num(f3[`${t}|dt`]), J: num(f3[`${t}|J`]) });
  const v3 = (t: number): RowVerdict | null => !checked ? null : checkTable3Row(t, row3(t), run);
  const row5 = (id: string, t: number): Table5Row => ({
    Pf: num(f5[`${id}|${t}|Pf`]), Pr: num(f5[`${id}|${t}|Pr`]), rate_mLs: num(f5[`${id}|${t}|rate`]),
    cTank: num(f5[`${id}|${t}|cT`]), cPerm: num(f5[`${id}|${t}|cP`]), Rs_pct: num(f5[`${id}|${t}|Rs`]) });
  const v5 = (id: string, t: number): RowVerdict | null => !checked ? null : checkTable5Row(id, t, row5(id, t), run);
  //  The first row of each table is read by hand.  Once it is right the instruments may fill the readings of the
  //  others; the flux and the rejection stay for the student to compute.
  const t0 = tmps[0]!, s0 = peg[0]!, first = checkTable3Row(t0, row3(t0), run).ok && checkTable5Row(s0.id, t0, row5(s0.id, t0), run).ok;
  const record = (): void => {
    const a = { ...f3 }, b = { ...f5 }, put = (o: Fields, key: string, v: string): void => { if ((o[key] ?? "").trim() === "") o[key] = v; };
    for (const t of tmps) {
      const r = readings("water", t, run);
      put(a, `${t}|Pf`, String(r.Pf_bar)); put(a, `${t}|Pr`, String(r.Pr_bar)); put(a, `${t}|dV`, String(r.dV_mL)); put(a, `${t}|dt`, String(r.dt_s));
      for (const s of peg) {
        const k = `${s.id}|${t}`, R = (rejectionNaClPct(s.id, t, run) ?? 0) / 100;
        put(b, `${k}|Pf`, String(t)); put(b, `${k}|Pr`, String(t)); put(b, `${k}|rate`, permeateMLs(s.id, t, run).toPrecision(4));
        put(b, `${k}|cT`, String(run.c_NaCl_gL)); put(b, `${k}|cP`, (run.c_NaCl_gL * (1 - R)).toFixed(4));
      }
    }
    setF3(a); setF5(b);
  };
  const verdicts = [...tmps.map((t) => v3(t)), ...peg.flatMap((s) => tmps.map((t) => v5(s.id, t)))].filter((v): v is RowVerdict => v !== null);
  return (
    <Stack gap="sm" data-uf-tables="">
      <Text size="sm">
        Set the bench to each state of the protocol, read the gauges, the cylinder, the stopwatch and the two salt meters, and type
        what is read into the tables as the protocol prints them.  J_v and R_s are computed by the student: the page checks the numbers against the
        bench within the protocol's 5 % and says where they go wrong.  Read the first row of each table by hand.  Once both are right, the
        button below records the instruments for the other rows, and only J_v and R_s are left to compute.
      </Text>
      <Title order={5}>Table 3: clean membrane, distilled water</Title>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-uf-table="3">
          <Table.Thead><Table.Tr>
            <Table.Th>TMP, bar</Table.Th><Table.Th>P_f, bar</Table.Th><Table.Th>P_r, bar</Table.Th><Table.Th>dV_p, mL</Table.Th>
            <Table.Th>dt, s</Table.Th><Table.Th>J_v, L/(m² h)</Table.Th><Table.Th>check</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {tmps.map((t) => (
              <Table.Tr key={t}>
                <Table.Td>{t}</Table.Td>
                {T3F.map((fl) => <Table.Td key={fl}>{cell(f3, setF3, `${t}|${fl}`)}</Table.Td>)}
                <Table.Td><VerdictLine v={v3(t)} /></Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Title order={5}>Table 5: PEG + NaCl, three concentrations by three pressures</Title>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-uf-table="5">
          <Table.Thead><Table.Tr>
            <Table.Th>PEG, g/L</Table.Th><Table.Th>TMP, bar</Table.Th><Table.Th>P_f, bar</Table.Th><Table.Th>P_r, bar</Table.Th>
            <Table.Th>dV_p/dt, mL/s</Table.Th><Table.Th>NaCl tank, g/L</Table.Th><Table.Th>NaCl permeate, g/L</Table.Th>
            <Table.Th>R_s, %</Table.Th><Table.Th>check</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {peg.flatMap((s) => tmps.map((t) => (
              <Table.Tr key={`${s.id}${t}`}>
                <Table.Td>{s.c_PEG_gL}</Table.Td><Table.Td>{t}</Table.Td>
                {T5F.map((fl) => <Table.Td key={fl}>{cell(f5, setF5, `${s.id}|${t}|${fl}`)}</Table.Td>)}
                <Table.Td><VerdictLine v={v5(s.id, t)} /></Table.Td>
              </Table.Tr>
            )))}
          </Table.Tbody>
        </Table>
      </Box>
      <Group gap="sm">
        <Button size="xs" onClick={() => setChecked(true)} data-uf-check="">Check my tables</Button>
        <Button size="xs" variant="light" disabled={!first} onClick={record} data-uf-record="">Record the readings of the other rows</Button>
        <Button size="xs" variant="default" onClick={() => { setChecked(false); setF3({}); setF5({}); }}>Clear</Button>
        <OriginMark of="page" arithmetic="the checks compare the typed numbers with the engine's recorded point, within 5 % for fluxes and the gauge division for pressures" />
      </Group>
      {verdicts.length > 0 ? <Text size="sm" data-uf-count="">{`${verdicts.filter((v) => v.ok).length} of ${verdicts.length} rows agree with the bench, ${verdicts.filter((v) => !v.ok && v.blanks === 0).length} need another look, ${verdicts.filter((v) => v.blanks > 0).length} are not complete.`}</Text> : null}
    </Stack>
  );
}

// ---- 3. the three figures ------------------------------------------------------------

function FiguresSection({ run }: { run: ReturnType<typeof useUfBenchRun> }): JSX.Element {
  const d = useBenchData(run.run);
  const [showMeasured, setShowMeasured] = useState(true);
  const tmps = [...run.run.tmp_bar].sort((a, b) => a - b);
  const fit = fitGel(d.plateau);
  const cgE = cgOverE(d.cg);
  const para = parabolaThrough(d.plateau.map((p) => ({ C: p.C, F: p.C * p.J })));
  const CMAX = Math.max(...d.concs);
  const mShape = (g: "A" | "B") => (g === "A" ? "square" : "triangle") as "square" | "triangle";
  const fig1: Series[] = [
    ...run.run.solutions.map((s) => ({
      key: `e${s.id}`, label: `engine, ${nameOf(s.id, s.c_PEG_gL)}`, color: d.colourOf(s.c_PEG_gL), line: true, marker: "circle" as const,
      pts: tmps.map((t) => ({ x: t, y: fluxLMH(s.id, t, run.run) })),
    })),
    ...(showMeasured ? (["A", "B"] as const).flatMap((g) => d.concs.map((c) => ({
      key: `m${g}${c}`, label: `measured, group ${g}, ${c === 0 ? "water" : `${c} g/L`}`, color: d.colourOf(c), marker: mShape(g), open: true,
      pts: d.measured.filter((m) => m.group === g && m.C === c).map((m) => ({ x: m.TMP, y: m.J })),
    })).filter((s) => s.pts.length > 0)) : []),
  ];
  const lnx = (c: number) => Math.log(c);
  const fig2: Series[] = [
    { key: "e", label: "engine plateau fluxes (highest pressure)", color: PALETTE[0]!, marker: "circle", pts: d.plateau.map((p) => ({ x: lnx(p.C), y: p.J })) },
    { key: "fit", label: `line through the engine points: J = ${g3(fit.k)} ln(${g3(fit.cg)}/C)`, color: PALETTE[0]!, line: true, dash: true,
      pts: [lnx(Math.min(...d.plateau.map((p) => p.C)) * 0.8), lnx(CMAX * 1.05)].map((x) => ({ x, y: fit.k * (Math.log(fit.cg) - x) })) },
    ...(showMeasured ? [
      { key: "mA", label: "measured, group A (highest pressure)", color: PALETTE[2]!, marker: "square" as const, open: true, pts: d.plateauA.map((p) => ({ x: lnx(p.C), y: p.J })) },
      { key: "mB", label: "measured, group B (highest pressure)", color: PALETTE[3]!, marker: "triangle" as const, open: true, pts: d.plateauB.map((p) => ({ x: lnx(p.C), y: p.J })) },
    ] : []),
  ];
  const cs = Array.from({ length: 61 }, (_, i) => (i / 60) * CMAX * 1.75);
  const fig3: Series[] = [
    { key: "e", label: "engine, F = C J at the plateau", color: PALETTE[0]!, marker: "circle", pts: d.plateau.map((p) => ({ x: p.C, y: p.C * p.J })) },
    { key: "par", label: "exact parabola through the three engine points", color: PALETTE[0]!, line: true, dash: true,
      pts: cs.map((c) => ({ x: c, y: para.a * c * c + para.b * c + para.c })) },
    { key: "gel", label: "gel law F = C k ln(c_g/C), declared k and c_g of the case", color: PALETTE[1]!, line: true,
      pts: cs.slice(1).filter((c) => c < d.cg).map((c) => ({ x: c, y: c * gelFlux(c, d.k, d.cg) })) },
    ...(showMeasured ? [
      { key: "mA", label: "measured, group A", color: PALETTE[2]!, marker: "square" as const, open: true, pts: d.plateauA.map((p) => ({ x: p.C, y: p.C * p.J })) },
      { key: "mB", label: "measured, group B", color: PALETTE[3]!, marker: "triangle" as const, open: true, pts: d.plateauB.map((p) => ({ x: p.C, y: p.C * p.J })) },
    ] : []),
  ];
  const fmax = Math.max(...fig3.flatMap((s) => s.pts.map((p) => p.y)));
  return (
    <Stack gap="md" data-uf-figures="">
      <Group gap="md">
        <Switch size="xs" checked={showMeasured} onChange={(e) => setShowMeasured(e.currentTarget.checked)}
          label="Overlay the two student groups' measured points (open markers)" data-uf-overlay="" />
        <OriginMark of={["engine", "page", "reference"]} run={run.origin}
          arithmetic="lines and fits drawn by the page through the engine's points"
          note="the open markers are student data transcribed as printed, not engine results" />
      </Group>
      <Title order={5}>Figure 1: flux against transmembrane pressure</Title>
      <Plot id="flux-pressure" xlabel="transmembrane pressure, bar" ylabel="J_v, L/(m² h)" xr={[0, Math.max(...tmps, 6) + 0.5]}
        yr={[0, Math.ceil(Math.max(...fig1.flatMap((s) => s.pts.map((p) => p.y))) / 20) * 20]} series={fig1} />
      <Text size="xs" c="dimmed">
        The groups did not use the protocol's pressures or concentrations; their points are drawn where they put them.  Group A's report prints
        two pressure columns without saying which is the pressure: the first is drawn.
      </Text>
      <Title order={5}>Figure 2: plateau flux against ln C</Title>
      <Plot id="plateau-lnC" xlabel="ln C  (C in g/L)" ylabel="J_v plateau, L/(m² h)"
        xr={[Math.floor(lnx(Math.min(...d.plateau.map((p) => p.C))) - 0.5), Math.ceil(lnx(CMAX) + 0.5)]}
        yr={[0, Math.ceil(Math.max(...fig2.flatMap((s) => s.pts.map((p) => p.y))) / 10) * 10]} series={fig2} xtickFmt={(v) => String(v)} />
      <Text size="xs" c="dimmed">
        The slope of the line is minus k and its zero is at ln c_g.  The engine's own three points give k = {g4(fit.k)} L/(m² h) and
        c_g = {g4(fit.cg)} g/L; the case declares {g4(d.k)} and {g4(d.cg)}.
      </Text>
      <Title order={5}>Figure 3: F = C J against C, and the optimum</Title>
      <Plot id="F-C" xlabel="C, g/L" ylabel="F = C J_v, g/(m² h)" xr={[0, CMAX * 1.75]} yr={[0, Math.ceil(fmax / 200) * 200]} series={fig3}
        vlines={[
          { x: para.Cstar, label: `parabola of the protocol ${g3(para.Cstar)} g/L`, color: PALETTE[4]!, dash: true },
          { x: cgE, label: `c_g/e ${g3(cgE)} g/L`, color: PALETTE[5]! },
        ]} />
      <Text size="xs" c="dimmed">
        Both lines mark the concentration at which F is largest, which is the concentration that minimizes the washing alone.  The one that
        minimizes the whole process depends on how much washing is needed: see the section The concentration that minimizes the total time.
      </Text>
    </Stack>
  );
}

// ---- 4. the optimum concentration -------------------------------------------------------

function OptimumSection({ run }: { run: UfRun }): JSX.Element {
  const d = useBenchData(run);
  const sols = run.solutions.filter((s) => s.c_PEG_gL > 0);
  const meanRs = sols.reduce((s, x) => s + (x.R_NaCl ? x.R_NaCl.reduce((a, b) => a + b, 0) / x.R_NaCl.length : 0), 0) / sols.length;
  const [C0, setC0] = useState<number | string>(d.plateau[0]!.C);
  const [cs0, setCs0] = useState<number | string>(run.c_NaCl_gL);
  const [csf, setCsf] = useState<number | string>(0.02);
  const [Rs, setRs] = useState<number | string>(Number(meanRs.toPrecision(3)));
  const c0 = Number(C0), a = Number(cs0), b = Number(csf), r = Number(Rs);
  const N = diavolumes(a, b, r);
  const cgE = cgOverE(d.cg);
  const cTot = optimumTotalTime(d.cg, N, c0);
  const tested = d.plateau.map((p) => p.C);
  const parab = parabolaOptimum(d.plateau);
  const triples: [number, number, number][] = [[5, 20, 80], [5, 40, 80], [5, 20, 40]]
    .map((t) => t.map((c) => c) as [number, number, number]);
  const lo = Math.min(...tested), hi = Math.max(...tested);
  const inRange = (c: number): string => (c < lo || c > hi ? ` (outside ${lo}-${hi} g/L, the concentrations tested: extrapolated)` : "");
  const valid = Number.isFinite(N) && N > 1 && c0 > 0 && c0 < d.cg;
  const curve = valid ? Array.from({ length: 80 }, (_, i) => {
    const x = Math.max(c0, 1) + (i / 79) * (d.cg * 0.92 - Math.max(c0, 1));
    return { x, y: totalTimeFactor(d.cg, N, c0, x) };
  }) : [];
  const ymax = curve.length ? Math.min(Math.max(...curve.map((p) => p.y)), 4 * Math.min(...curve.map((p) => p.y))) : 1;
  const numIn = (label: string, v: number | string, set: (x: number | string) => void, step: number, min: number, max?: number, unit?: string) => (
    <NumberInput label={label} value={v} onChange={set} step={step} min={min} max={max} size="xs" w={150} rightSection={unit ? <Text size="xs">{unit}</Text> : undefined}
      rightSectionWidth={unit ? 42 : undefined} decimalScale={4} />
  );
  return (
    <Stack gap="sm" data-uf-optimum="">
      <Group gap="md" align="flex-end" wrap="wrap">
        {numIn("Initial PEG, C_0", C0, setC0, 1, 0.1, d.cg * 0.95, "g/L")}
        {numIn("Initial salt, c_s,0", cs0, setCs0, 0.1, 0.0001, undefined, "g/L")}
        {numIn("Final salt, c_s,f", csf, setCsf, 0.005, 0.0001, undefined, "g/L")}
        {numIn("Salt rejection, R_s", Rs, setRs, 0.05, -0.9, 0.99)}
      </Group>
      <Text size="sm" data-uf-n="">
        Diavolumes N = ln(c_s,0/c_s,f)/(1 - R_s) = <b>{valid || Number.isFinite(N) ? g3(N) : "—"}</b>.  The default rejection is the engine's mean at the
        three PEG solutions; a real membrane rejects the salt differently.
      </Text>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="sm" data-uf-readings="">
          <Table.Thead><Table.Tr><Table.Th>Reading</Table.Th><Table.Th>C*, g/L</Table.Th><Table.Th>What it minimizes</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr><Table.Td>Exact parabola through F = C J at {tested.join(", ")} g/L (the protocol)</Table.Td>
              <Table.Td data-uf-cstar="parabola">{g3(parab)}{inRange(parab)}</Table.Td>
              <Table.Td>the washing time alone, as the vertex of an interpolation of the three points tested</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>c_g/e under the gel law</Table.Td>
              <Table.Td data-uf-cstar="cge">{g3(cgE)}{inRange(cgE)}</Table.Td>
              <Table.Td>the washing time alone, as the exact maximum of F; N does not enter</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>c_g exp(-N/(N-1)), the minimum of the total time</Table.Td>
              <Table.Td data-uf-cstar="total">{valid ? `${g3(cTot)}${cTot === c0 ? " (C_0 is already above it: do not concentrate)" : inRange(cTot)}` : "needs N above 1"}</Table.Td>
              <Table.Td>concentration plus washing, for the N set above</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed">
        The three readings answer different questions; the table says which.  The total-time optimum is a
        function of the inputs above, not a fixed number.
      </Text>
      {valid && (
        <Plot id="total-time" xlabel="C_D, concentration at which the washing begins, g/L"
          ylabel="total time as t A k/m, L/g" xr={[0, Math.ceil(d.cg)]} yr={[0, Number(ymax.toPrecision(2))]}
          series={[{ key: "T", label: `total time T(C_D) for N = ${g3(N)}`, color: PALETTE[0]!, line: true, pts: curve.filter((p) => p.y <= ymax) }]}
          vlines={[{ x: cTot, label: `minimum of the total time ${g3(cTot)} g/L`, color: PALETTE[4]!, dash: true },
            { x: cgE, label: `c_g/e ${g3(cgE)} g/L`, color: PALETTE[5]! }]} />
      )}
      <Title order={5}>C* as N grows (gel law, declared c_g)</Title>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="sm" data-uf-cstar-n="">
          <Table.Thead><Table.Tr><Table.Th>N</Table.Th>
            {[2, 3, 3.9, 6, 10, 30].map((n) => <Table.Th key={n}>{n}</Table.Th>)}<Table.Th>very large</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody><Table.Tr><Table.Td>C*, g/L</Table.Td>
            {[2, 3, 3.9, 6, 10, 30].map((n) => <Table.Td key={n}>{g3(optimumTotalTime(d.cg, n, 0))}</Table.Td>)}
            <Table.Td>{g3(cgE)} = c_g/e</Table.Td></Table.Tr></Table.Tbody>
        </Table>
      </Box>
      <Title order={5}>The parabola depends on the points tested</Title>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="sm" data-uf-triples="">
          <Table.Thead><Table.Tr><Table.Th>Concentrations tested, g/L</Table.Th><Table.Th>C* of the parabola, g/L</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {triples.map((t) => (
              <Table.Tr key={t.join()}><Table.Td>{t.join(", ")}</Table.Td>
                <Table.Td>{g3(parabolaOptimum(t.map((C) => ({ C, J: gelFlux(C, d.k, d.cg) }))))}</Table.Td></Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed">
        The rows use the gel law with the case's declared k and c_g at each set of concentrations, to show how the vertex moves with the points chosen;
        the three-point parabola of the engine's own fluxes is the first reading above.  The total time of this page is the sum of the two stages
        at the gel flux with total retention of the PEG; the washing time alone is N/(C_D ln(c_g/C_D)) = {g3(diafiltrationTimeFactor(d.cg, 3.9, cgE))} at c_g/e for N = 3.9
        L/g, to be multiplied by m/(A k) for hours.
      </Text>
      <OriginMark of={["page", "assumption"]} run={undefined}
        assumed="total retention of the PEG, constant salt rejection, the gel law at every concentration, k and c_g of the case"
        arithmetic="the formulas of the section above; the concentration stage is integrated numerically" />
    </Stack>
  );
}

// ---- 5. the measured data --------------------------------------------------------------

function MeasuredSection({ run }: { run: UfRun }): JSX.Element {
  const d = useBenchData(run);
  const fa = fitGel(d.plateauA), fb = fitGel(d.plateauB), fe = fitGel(d.plateau);
  const row = (name: string, f: { k: number; cg: number }, pts: { C: number }[], note: string) => (
    <Table.Tr key={name}><Table.Td>{name}</Table.Td><Table.Td>{pts.map((p) => p.C).join(", ")}</Table.Td>
      <Table.Td>{g3(f.k)}</Table.Td><Table.Td>{g3(f.cg)}</Table.Td><Table.Td>{note}</Table.Td></Table.Tr>
  );
  return (
    <Stack gap="sm" data-uf-measured="">
      <Text size="sm">
        Two student groups ran the protocol on this rig; their tables are in the case, transcribed as printed, with no names and no corrections.
        They are measurements with their own scatter, not the engine's results, and they are not used to tune the engine.
      </Text>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="sm" data-uf-fits="">
          <Table.Thead><Table.Tr><Table.Th>Source</Table.Th><Table.Th>PEG used, g/L</Table.Th><Table.Th>k, L/(m² h)</Table.Th>
            <Table.Th>c_g, g/L</Table.Th><Table.Th>Note</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {row("group A (measured)", fa, d.plateauA, "each fit reproduces its own three points")}
            {row("group B (measured)", fb, d.plateauB, "B's solutions are not on a plateau at its highest pressure")}
            {row("engine, three plateau fluxes", fe, d.plateau, "the case declares the course's solution report values")}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">Incoherences written in the headers of the two files, recorded and not repaired:</Text>
      <Box component="ul" fz="sm" style={{ margin: 0, paddingLeft: 20 }}>
        <li>Group A prints a volume of 0.03 L but a flux computed from 0.01 L; a third of the printed volume.</li>
        <li>Group A's rejection implies a tank salt of 1000 ppm, the nominal value, not a measured one.</li>
        <li>Both groups print negative salt rejections at the higher PEG concentrations: the permeate looks more concentrated than the tank.  Their calibration was made in water without PEG, which changes the conductivity.</li>
        <li>Neither group used the protocol's concentrations or pressures, and group A used 40 g/L where the protocol asks 80 g/L.</li>
        <li>Group B's pure-water line has a positive intercept; a membrane at rest has none.  Group B's 5 g/L solution is still rising from 3 to 5 bar, so 5 bar is not its plateau.</li>
        <li>The two groups' calibrations of the conductivity meter differ.</li>
      </Box>
    </Stack>
  );
}

// ---- 6. the problems ----------------------------------------------------------------------

export interface Problem { n: number; title: string; statement: string; lines: string[]; error: string; }

export function ufProblems(run: UfRun = RUN): Problem[] {
  const d = { k: declaredK(run), cg: declaredCg(run) };
  const { Lp, residuals } = permeanceThroughOrigin(run);
  const tmps = [...run.tmp_bar].sort((a, b) => a - b);
  const pegs = run.solutions.filter((s) => s.c_PEG_gL > 0);
  const rsAll = pegs.flatMap((s) => tmps.map((t) => rejectionNaClPct(s.id, t, run) ?? 0));
  const meanRs = rsAll.reduce((a, b) => a + b, 0) / rsAll.length;
  const plateau = plateauPoints(run);
  const para = parabolaOptimum(plateau);
  const N = diavolumes(run.c_NaCl_gL, 0.02, meanRs / 100);
  const kneeLine = (s: { id: string; c_PEG_gL: number }): string =>
    `${s.c_PEG_gL} g/L: k ln(c_g/C)/L_p = ${g3((d.k * Math.log(d.cg / s.c_PEG_gL)) / Lp)} bar`;
  return [
    { n: 1, title: "Permeance of the clean membrane and its linearity",
      statement: `Table 3 gives the flux of distilled water at TMP = ${tmps.join(", ")} bar.  Fit a line through the origin, state L_p, and say whether the three points are linear.`,
      lines: [
        `Through the origin, L_p = sum(P J)/sum(P²) = ${g4(Lp)} L/(m² h bar), from the fluxes ${tmps.map((t) => g4(fluxLMH("water", t, run))).join(", ")} L/(m² h).`,
        `The residuals are ${residuals.map((x) => g3(x)).join(", ")} L/(m² h): the engine's membrane is exactly linear.`,
        "A real membrane compacts and fouls, and a free-intercept line through real points usually has a positive intercept (group B's has).  A line with an intercept is not a permeance.",
      ],
      error: "Fitting a line with a free intercept and quoting its slope; or dividing the flux by the pressure drop along the channel instead of the transmembrane pressure." },
    { n: 2, title: "Salt rejection at nine points: is it constant?",
      statement: "Compute R_s = 1 - c_p/c_t at the nine points of Table 5, its mean, and say why it is or is not constant.",
      lines: [
        `The engine's nine values lie between ${g3(Math.min(...rsAll))} % and ${g3(Math.max(...rsAll))} %, mean ${g3(meanRs)} %.`,
        "They are almost equal because the sieving coefficient of the salt is declared in the case; the small differences come from the bulk concentration at the wall.",
        "On the rig R_s can move with concentration, with binding of the salt to the polymer and with the Donnan effect at low ionic strength; both student groups printed negative values at the higher PEG concentrations, a sign of the calibration and not of the membrane.",
      ],
      error: "Calling a negative rejection real, when the permeate cannot be more concentrated than the tank by a sieving mechanism: look at the calibration first." },
    { n: 3, title: "The plateau and the operating pressure",
      statement: "For each PEG solution find the pressure above which the flux no longer depends on it, and choose one TMP for the three.",
      lines: [
        ...pegs.map(kneeLine),
        `The operating pressure must lie above the largest of them; the protocol's ${tmps.join(", ")} bar all do except that the lowest sits at the knee of the most dilute solution.`,
        `Above the knee the flux is ${plateau.map((p) => `${g4(p.J)} (${p.C} g/L)`).join(", ")} L/(m² h) whatever the pressure.`,
      ],
      error: "Choosing the highest pressure available: it buys no flux on the plateau, only a thicker gel and more pump energy." },
    { n: 4, title: "Which concentration to stop at",
      statement: "From the three plateau fluxes find C* by the exact parabola through F = C J, then by the gel law c_g/e, then for the whole process with the salt washed from "
        + `${run.c_NaCl_gL} g/L to 0.02 g/L at the mean rejection of Problem 2.`,
      lines: [
        `Parabola through the engine's F = ${plateau.map((p) => g4(p.C * p.J)).join(", ")} g/(m² h): C* = ${g3(para)} g/L.`,
        `Gel law: dF/dC = k[ln(c_g/C) - 1] = 0 at C* = c_g/e = ${g3(cgOverE(d.cg))} g/L, outside the tested ${Math.min(...plateau.map((p) => p.C))}-${Math.max(...plateau.map((p) => p.C))} g/L.`,
        `Both minimize the washing alone.  For the whole process N = ln(${run.c_NaCl_gL}/0.02)/(1 - ${g3(meanRs / 100)}) = ${g3(N)} and C* = c_g exp(-N/(N-1)) = ${g3(optimumTotalTime(d.cg, N, 0))} g/L.`,
        "The parabola depends on the concentrations tested, the total-time optimum on the amount of washing: a single number is not the answer.",
      ],
      error: "Taking c_g/e as the optimum of the whole process: it is the limit for a very large N.  Or extrapolating the parabola beyond the three points." },
  ];
}

function Problems({ run }: { run: UfRun }): JSX.Element {
  const ps = ufProblems(run);
  return (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["engine", "page"]} run={useUfBenchRun().origin}
        arithmetic="the solutions use the recorded run and the formulas of the sections above" />
      {ps.map((p) => (
        <Box key={p.n} p="xs" style={CARD} data-problem={p.n}>
          <Title order={5}>Problem {p.n}. {p.title}</Title>
          <Text size="sm" mt={4} data-problem-statement="">{p.statement}</Text>
          <details data-problem-solution="" style={{ marginTop: 6 }}>
            <summary style={{ cursor: "pointer", fontSize: "var(--mantine-font-size-sm)" }}>Worked solution</summary>
            <Stack gap={2} mt={4}>
              {p.lines.map((l) => <Text key={l} size="sm">{l}</Text>)}
              <Text size="sm" c="dimmed">Where it goes wrong. {p.error}</Text>
            </Stack>
          </details>
        </Box>
      ))}
    </Stack>
  );
}

// ---- the chapter --------------------------------------------------------------------------

export function ufBlocks(parts: { bench: React.ReactNode; tables: React.ReactNode; figures: React.ReactNode;
  optimum: React.ReactNode; measured: React.ReactNode; problems: React.ReactNode;
  explore?: React.ReactNode; walls?: React.ReactNode; plant?: React.ReactNode; decision?: React.ReactNode; cost?: React.ReactNode; plantProblems?: React.ReactNode }): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const step = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: UF_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    ...(parts.explore ? [{ id: "explore", title: "Flux against pressure, one point at a time", pieces: [bench(parts.explore)] }] : []),
    step("bench", 1, ...(parts.walls ? [bench(parts.walls)] : []), bench(parts.bench)),
    { id: "tables", title: "The record tables of the protocol", pieces: [bench(parts.tables)] },
    step("rejection", 2),
    { id: "figures", title: "The three figures of the report", pieces: [bench(parts.figures)] },
    step("throughput", 3),
    step("total-time", 4, bench(parts.optimum)),
    { id: "measured", title: "Two student groups' measured data", pieces: [bench(parts.measured)] },
    { id: "problems", title: "Problems", pieces: [bench(parts.problems)] },
    ...(parts.plant ? [step("plant", 5, bench(parts.plant))] : []),
    ...(parts.decision ? [{ id: "plant-decision", title: "The decision: less area or less water", pieces: [bench(parts.decision)] }] : []),
    ...(parts.cost ? [{ id: "plant-cost", title: "The cost sheet", pieces: [bench(parts.cost)] }] : []),
    ...(parts.plantProblems ? [{ id: "plant-problems", title: "Problems 5 to 12: the plant room", pieces: [bench(parts.plantProblems)] }] : []),
  ];
}

/** The opening number of the chapter: the declared membrane of the case, from the recorded run. */

/** The six interactive parts of the chapter, ready to hand to ufBlocks. */
export function UfParts(): { bench: JSX.Element; tables: JSX.Element; figures: JSX.Element; optimum: JSX.Element; measured: JSX.Element; problems: JSX.Element } {
  const run = useUfBenchRun();
  return {
    bench: <BenchSection run={run} />, tables: <TablesSection run={run.run} />, figures: <FiguresSection run={run} />,
    optimum: <OptimumSection run={run.run} />, measured: <MeasuredSection run={run.run} />, problems: <Problems run={run.run} />,
  };
}
