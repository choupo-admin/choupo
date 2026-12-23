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
  TransferUnitTool -- the EduTool `transfer-unit`, the chapter "Height of a
  packed column: transfer units" (DEV.md 4c C222; handbook form, C535,
  docs/design/c535-handbook-chapter.md).

  The reader's task, in one sentence: "I need the height of a packed column,
  or one of the quantities it is built from (N_OG, H_OG, the film heights,
  the HETP), with its relation, its validity and the engine's value."

  WHAT IS DRAWN.  The opening paragraph; then, at once, the figure N_OG
  against the absorption factor with its three controls (recovery, absorption
  factor, H_OG); then one section per quantity, each with its worked example.
  Examples 1, 3, 4 and 5 are the page's arithmetic (transferUnitMath.ts) on
  the values of the controls: a dilute absorber with straight lines.
  Examples 2, 6 and 7 read a LIVE engine run, started when the page opens:
  the rate-based packed bed `ratebased01_schulz_0p10bar`, its per-segment
  H_G, H_L, H_OG, m, V, L and its KPIs.  What the page computes on those
  published numbers (lambda = m V/L, H_G + lambda H_L, sum dz/H_OG, the
  Fenske count) is marked as the page's.  No number is typed from a book or
  from a golden.

  THE PLOTS ARE INLINE SVG (the Bode precedent): plotly cannot load under the
  node test environment, and transferUnitMath must stay importable by it.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Group, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import { KnobSlider, type PanelKnob } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark, type EngineRun } from "./origin.js";
import {
  TRANSFER_UNIT_LIMITS, TRANSFER_UNIT_OPENING, TRANSFER_UNIT_QUIZ, TRANSFER_UNIT_STEPS,
} from "./transferUnitLesson.js";
import {
  colburnNOG, fenskeStages, hetpFromHog, impliedLambda, kremserStages, logMeanNOG,
  nogByQuadrature, nogCurve, summariseBed,
} from "./transferUnitMath.js";
import { niceTicks } from "./axisTicks.js";

export const TRANSFER_UNIT_WITNESS = "ratebased01_schulz_0p10bar";

const R_KNOB: PanelKnob = {
  id: "R", label: "Recovery \\(R\\)", min: 0.5, max: 0.999, step: 0.001,
  why: "Fraction of the entering solute absorbed.  \\(N_{OG}\\) depends on it "
    + "and on \\(A\\) only.",
};
const A_KNOB: PanelKnob = {
  id: "A", label: "Absorption factor \\(A = L/(mG)\\)", min: 0.3, max: 3, step: 0.01,
  why: "Slope of the operating line over slope of the equilibrium line.  "
    + "Below \\(R\\) the recovery is unattainable.",
};
const H_KNOB: PanelKnob = {
  id: "H", label: "Height of a transfer unit \\(H_{OG}\\)", min: 0.1, max: 1.5, step: 0.01, unit: "m",
  why: "Set by the packing, the flows and the physical properties.",
};

const CONTROLS = ["the controls of the figure"] as const;
const INK = "var(--mantine-color-dimmed)";
const GRID = "var(--mantine-color-default-border)";
const CURVE = "#26c6da";
const MARK = "#ffb74d";
const THIRD = "var(--mantine-color-grape-6)";
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;
const MONO = { size: "xs", ff: "monospace" } as const;

function fmt(x: number | null | undefined, d = 3): string {
  return x === null || x === undefined || !Number.isFinite(x) ? "—" : x.toFixed(d);
}

/** N_OG against A at the chosen recovery (Colburn's equation); the line
 *  A = R, where it diverges, and the line A = 1 are drawn, and the point of
 *  the controls is marked. */
export function NogPlot({ R, A }: { R: number; A: number }): JSX.Element {
  const W = 560, Hh = 260, L = 46, B = 34, T = 12, Rm = 14;
  const aMin = 0.3, aMax = 3;
  const pts = nogCurve(R, aMin, aMax, 600);
  const nMax = 60;
  const x = (a: number) => L + (a - aMin) / (aMax - aMin) * (W - L - Rm);
  const y = (n: number) => Hh - B - Math.min(n, nMax) / nMax * (Hh - B - T);
  const path = pts.map((p, i) => `${i ? "L" : "M"}${x(p.A).toFixed(1)},${y(p.N).toFixed(1)}`).join(" ");
  const here = colburnNOG(R, A);
  return (
    <svg viewBox={`0 0 ${W} ${Hh}`} width="100%" role="img" data-plot="nog-vs-A"
      aria-label="Number of transfer units N_OG against the absorption factor A at the set recovery">
      <rect x={L} y={T} width={W - L - Rm} height={Hh - B - T} fill="none" stroke={GRID} />
      {[0, 20, 40, 60].map((n) => (
        <g key={n}>
          <line x1={L} x2={W - Rm} y1={y(n)} y2={y(n)} stroke={GRID} strokeDasharray="2 4" />
          <text x={L - 6} y={y(n) + 4} fontSize="10" textAnchor="end" fill={INK}>{n}</text>
        </g>
      ))}
      {[0.5, 1, 1.5, 2, 2.5, 3].map((a) => (
        <text key={a} x={x(a)} y={Hh - B + 14} fontSize="10" textAnchor="middle" fill={INK}>{a}</text>
      ))}
      <text x={(L + W - Rm) / 2} y={Hh - 4} fontSize="11" textAnchor="middle" fill={INK}>
        absorption factor A = L/(mG), dimensionless
      </text>
      <text x={12} y={(T + Hh - B) / 2} fontSize="11" textAnchor="middle" fill={INK}
        transform={`rotate(-90 12 ${(T + Hh - B) / 2})`}>N_OG, dimensionless (axis ends at 60)</text>
      <line x1={x(R)} x2={x(R)} y1={T} y2={Hh - B} stroke={MARK} strokeDasharray="5 3" />
      <text x={x(1) + 60} y={T + 14} fontSize="10" fill={MARK}>dashed: A = R, minimum liquid rate</text>
      <line x1={x(1)} x2={x(1)} y1={T} y2={Hh - B} stroke={GRID} />
      <text x={x(1) + 60} y={T + 28} fontSize="10" fill={INK}>solid: A = 1</text>
      <path d={path} fill="none" stroke={CURVE} strokeWidth={2} />
      {here !== null && (
        <circle cx={x(A)} cy={y(here)} r={5} fill={MARK} stroke="#000" strokeWidth={0.5} />
      )}
    </svg>
  );
}

/** Z = H_OG N_OG at the controls, in one line. */
function ProductBar({ N, H }: { N: number | null; H: number }): JSX.Element {
  const Z = N === null ? null : N * H;
  return (
    <Group gap="lg" align="baseline" data-product="">
      <Text size="sm">N<sub>OG</sub> = <b>{N === null ? "infinite" : fmt(N, 2)}</b></Text>
      <Text size="sm">× H<sub>OG</sub> = <b>{fmt(H, 2)} m</b></Text>
      <Text size="sm">= Z = <b>{Z === null ? "unattainable (A ≤ R)" : `${fmt(Z, 2)} m`}</b></Text>
    </Group>
  );
}

/** What the engine published for the bed. */
export interface PublishedBed {
  unit: string;
  z: number[]; HOG: number[]; m: number[]; V: number[]; L: number[];
  /** The film heights, where the run publishes them. */
  HG?: number[]; HL?: number[];
  HETP: number | null; Nt: number | null;
  /** The end compositions and the mean relative volatility of the Fenske count. */
  xT?: number | null; xB?: number | null; alpha?: number | null;
}

/** Pick the bed out of a run: the profile that carries an `HOG` column, and
 *  the KPIs of the unit of the same name. */
export function publishedBed(
  profiles: readonly { unit: string; columns: { [k: string]: number[] } }[] | undefined,
  kpis: { [unit: string]: { [key: string]: number } } | undefined,
): PublishedBed | null {
  const p = profiles?.find((q) => q.columns["HOG"] && q.columns["z"] && q.columns["m"]
    && q.columns["V"] && q.columns["L"]);
  if (!p) return null;
  const k = kpis?.[p.unit];
  return {
    unit: p.unit, z: p.columns["z"] ?? [], HOG: p.columns["HOG"] ?? [], m: p.columns["m"] ?? [],
    V: p.columns["V"] ?? [], L: p.columns["L"] ?? [],
    ...(p.columns["HG"] ? { HG: p.columns["HG"] } : {}),
    ...(p.columns["HL"] ? { HL: p.columns["HL"] } : {}),
    HETP: k?.["HETP"] ?? null, Nt: k?.["theoreticalStages_bed"] ?? null,
    xT: k?.["x_reflux_LK"] ?? null, xB: k?.["x_belowBed_LK"] ?? null, alpha: k?.["alpha_mean"] ?? null,
  };
}

/** The film heights of one segment, and what the page computes from them. */
export interface SegmentFilms {
  k: number; z: number; HG: number; HL: number; m: number; lambda: number;
  lambdaHL: number; sum: number; HOG: number; share: number;
}

/** Segment `k` of a published bed: lambda = m V/L, lambda H_L, H_G + lambda H_L
 *  beside the published H_OG, and the liquid film's share lambda H_L/H_OG.
 *  `null` when the run published no film heights. */
export function segmentFilms(bed: PublishedBed, k: number): SegmentFilms | null {
  const HG = bed.HG?.[k], HL = bed.HL?.[k], m = bed.m[k], V = bed.V[k], L = bed.L[k];
  const HOG = bed.HOG[k], z = bed.z[k];
  if (HG === undefined || HL === undefined || m === undefined || V === undefined
    || L === undefined || HOG === undefined || z === undefined || !(L > 0)) return null;
  const lambda = m * V / L;
  return { k, z, HG, HL, m, lambda, lambdaHL: lambda * HL, sum: HG + lambda * HL, HOG,
    share: lambda * HL / HOG };
}

/** H_OG, H_G and lambda H_L along the published bed. */
export function BedProfilePlot({ bed }: { bed: PublishedBed }): JSX.Element | null {
  const n = bed.z.length;
  const rows = Array.from({ length: n }, (_, k) => segmentFilms(bed, k)).filter((r): r is SegmentFilms => r !== null);
  if (rows.length < 2) return null;
  const W = 560, Hh = 230, L = 50, B = 34, T = 12, Rm = 14;
  const zMax = Math.max(...rows.map((r) => r.z)) * 1.02;
  const hMax = Math.max(...rows.map((r) => r.HOG)) * 1.15;
  const x = (z: number) => L + z / zMax * (W - L - Rm);
  const y = (h: number) => Hh - B - h / hMax * (Hh - B - T);
  const line = (f: (r: SegmentFilms) => number) =>
    rows.map((r, i) => `${i ? "L" : "M"}${x(r.z).toFixed(1)},${y(f(r)).toFixed(1)}`).join(" ");
  const last = rows[rows.length - 1]!;
  const ticks = niceTicks(0, hMax);
  return (
    <svg viewBox={`0 0 ${W} ${Hh}`} width="100%" role="img" data-plot="hog-along-bed"
      aria-label="H_OG, H_G and lambda H_L against the distance below the top of the bed">
      <rect x={L} y={T} width={W - L - Rm} height={Hh - B - T} fill="none" stroke={GRID} />
      {ticks.map((h) => (
        <g key={h}>
          <line x1={L} x2={W - Rm} y1={y(h)} y2={y(h)} stroke={GRID} strokeDasharray="2 4" />
          <text x={L - 6} y={y(h) + 4} fontSize="10" textAnchor="end" fill={INK}>{h.toFixed(3)}</text>
        </g>
      ))}
      {[0, 0.25, 0.5, 0.75, 1].map((f) => (
        <text key={f} x={x(f * zMax)} y={Hh - B + 14} fontSize="10" textAnchor="middle" fill={INK}>
          {(f * zMax).toFixed(2)}
        </text>
      ))}
      <text x={(L + W - Rm) / 2} y={Hh - 4} fontSize="11" textAnchor="middle" fill={INK}>
        distance below the top of the bed, m
      </text>
      <text x={12} y={(T + Hh - B) / 2} fontSize="11" textAnchor="middle" fill={INK}
        transform={`rotate(-90 12 ${(T + Hh - B) / 2})`}>height, m</text>
      <path d={line((r) => r.HOG)} fill="none" stroke={CURVE} strokeWidth={2} />
      <path d={line((r) => r.HG)} fill="none" stroke={MARK} strokeWidth={1.5} />
      <path d={line((r) => r.lambdaHL)} fill="none" stroke={THIRD} strokeWidth={1.5} />
      <text x={x(last.z) - 4} y={y(last.HOG) - 5} fontSize="10" textAnchor="end" fill={CURVE}>H_OG</text>
      <text x={x(last.z) - 4} y={y(last.HG) - 5} fontSize="10" textAnchor="end" fill={MARK}>H_G</text>
      <text x={x(last.z) - 4} y={y(last.lambdaHL) - 5} fontSize="10" textAnchor="end" fill={THIRD}>λ H_L</text>
    </svg>
  );
}

/** The bed's transfer units and HETP: the engine's published numbers and the
 *  page's sums on them, each row with its origin. */
export function BedPanel({ bed, run }: { bed: PublishedBed; run?: EngineRun }): JSX.Element {
  const s = summariseBed(bed.z, bed.HOG, bed.m, bed.V, bed.L);
  if (!s) return <Text size="sm" c="red">The published profile is not a bed of uniform segments.</Text>;
  const ratio = bed.HETP !== null ? bed.HETP / s.HOGmean : null;
  const lam = ratio !== null ? impliedLambda(ratio) : null;
  const eng = (note: string) => <OriginMark of="engine" note={note} {...(run ? { run } : {})} />;
  return (
    <Box data-bed-panel="">
      <Table withTableBorder withColumnBorders fz="sm" maw={620}>
        <Table.Tbody>
          <Table.Tr><Table.Td>packed height Z (segments × Δz)</Table.Td>
            <Table.Td>{fmt(s.height, 3)} m</Table.Td><Table.Td><OriginMark of="page" /></Table.Td></Table.Tr>
          <Table.Tr><Table.Td>mean H<sub>OG</sub> over {s.segments} segments</Table.Td>
            <Table.Td>{fmt(s.HOGmean, 4)} m</Table.Td><Table.Td>{eng("the HOG column")}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>N<sub>OG</sub> = Σ Δz / H<sub>OG</sub></Table.Td>
            <Table.Td>{fmt(s.NOG, 3)}</Table.Td><Table.Td><OriginMark of="page" note="a sum over published H_OG" /></Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Z / N<sub>OG</sub> (harmonic-mean H<sub>OG</sub>)</Table.Td>
            <Table.Td>{fmt(s.height / s.NOG, 4)} m</Table.Td><Table.Td><OriginMark of="page" /></Table.Td></Table.Tr>
          <Table.Tr><Table.Td>mean λ = m V / L</Table.Td>
            <Table.Td>{fmt(s.lambdaMean, 3)}</Table.Td><Table.Td>{eng("m, V, L columns")}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>H<sub>OG</sub> ln λ/(λ − 1), segment by segment (mean)</Table.Td>
            <Table.Td>{fmt(s.hetpFromSegments, 4)} m</Table.Td><Table.Td><OriginMark of="page" /></Table.Td></Table.Tr>
          <Table.Tr><Table.Td>HETP (KPI): Z over the Fenske stages</Table.Td>
            <Table.Td>{fmt(bed.HETP, 4)} m</Table.Td><Table.Td>{eng("KPI HETP")}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>theoretical stages in the bed (KPI)</Table.Td>
            <Table.Td>{fmt(bed.Nt, 3)}</Table.Td><Table.Td>{eng("KPI theoreticalStages_bed")}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>N<sub>OG</sub> / N<sub>t</sub></Table.Td>
            <Table.Td>{bed.Nt ? fmt(s.NOG / bed.Nt, 3) : "—"}</Table.Td><Table.Td><OriginMark of="page" /></Table.Td></Table.Tr>
          <Table.Tr><Table.Td>λ implied by HETP / mean H<sub>OG</sub></Table.Td>
            <Table.Td>{fmt(lam, 3)}</Table.Td><Table.Td><OriginMark of="page" note="inverts HETP = H_OG ln λ/(λ-1)" /></Table.Td></Table.Tr>
        </Table.Tbody>
      </Table>
      <Text size="xs" c="dimmed" mt={4}>
        Z / N<sub>OG</sub> is the harmonic-mean H<sub>OG</sub> and Z / N<sub>t</sub> is the HETP of a
        test report. The point relation H<sub>OG</sub> ln λ/(λ − 1) and the KPI differ on this bed
        because the equilibrium line of a distillation is curved and λ changes along it.
      </Text>
    </Box>
  );
}

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

export function TransferUnitTool(): JSX.Element {
  const [R, setR] = useState(0.95);
  const [A, setA] = useState(1.4);
  const [H, setH] = useState(0.6);
  //  The engine runs when the page opens: nothing waits for a button.
  const live = useMethodRun(TRANSFER_UNIT_WITNESS, [], "", "choupoSolve");
  const run: EngineRun = { mode: "live", case: TRANSFER_UNIT_WITNESS, busy: live.busy };
  const N = colburnNOG(R, A);
  const Nlm = logMeanNOG(R, A);
  const Nt = kremserStages(R, A);
  const hetp = hetpFromHog(H, 1 / A);
  const bed = live.result ? publishedBed(live.result.profiles, live.result.kpis) : null;
  const pageMark = (arithmetic: string) => (
    <OriginMark of={["page", "reference"]} note="Colburn's equation, Treybal Eq. 8.50; the values of the controls"
      arithmetic={arithmetic} set={CONTROLS} />
  );
  const engineMarks = (arithmetic: string) => (
    <>
      <OriginMark of="engine" note={`${TRANSFER_UNIT_WITNESS}: the published profile and KPIs`} run={run} />
      <OriginMark of="page" note={arithmetic} arithmetic={arithmetic} />
    </>
  );
  const pending = (
    <Text size="sm" c={live.err ? "red" : "dimmed"} data-example-pending="">
      {live.err ? live.err
        : !live.busy && live.result && !bed ? "The run published no H_OG profile."
        : "The numbers of this example are read from the engine's run and appear when it has finished."}
    </Text>
  );

  // ---- The figure and its controls, on the first screen ------------------------
  const benchCard = (
    <Box data-demo="difficulty-times-quality" p="xs" style={CARD}>
      <OriginMark of={["page", "reference"]} note="Colburn's equation, Treybal Eq. 8.50"
        arithmetic="N_OG = ln[(1 − 1/A)/(1 − R) + 1/A]/(1 − 1/A);  Z = H_OG N_OG" set={CONTROLS} />
      <Group align="flex-start" gap="md" wrap="wrap" mt={6}>
        <Stack gap="xs" style={{ flex: "1 1 220px", minWidth: 200, maxWidth: 300 }}>
          <KnobSlider knob={R_KNOB} value={R} onChange={setR} showWhy />
          <KnobSlider knob={A_KNOB} value={A} onChange={setA} showWhy />
          <KnobSlider knob={H_KNOB} value={H} onChange={setH} showWhy />
        </Stack>
        <Box style={{ flex: "3 1 320px", minWidth: 0 }}>
          <NogPlot R={R} A={A} />
          <ProductBar N={N} H={H} />
        </Box>
      </Group>
      <Text size="xs" c="dimmed" mt={4}>
        Dilute absorber, straight equilibrium and operating lines, solute-free liquid entering.
        Curve: Colburn&apos;s N<sub>OG</sub> against A at R = {fmt(R, 3)}; dashed line: A = R, where it
        diverges; at A = 1, N<sub>OG</sub> = R/(1 − R) = {fmt(R / (1 - R), 1)}. H<sub>OG</sub> enters
        the height only.
      </Text>
    </Box>
  );

  // ---- Example 1: the packed height ---------------------------------------------
  const exampleHeight = (
    <Example n={1} title="Packed height of a dilute absorber">
      {pageMark("Z = H_OG × N_OG")}
      <Text size="sm">
        A dilute absorber recovers R = {fmt(R, 3)} of the solute at an absorption factor
        A = {fmt(A, 2)}, on a packing with H<sub>OG</sub> = {fmt(H, 2)} m.
      </Text>
      <Text {...MONO} data-example-arithmetic="">
        N_OG = {N === null ? "infinite (A ≤ R)" : fmt(N, 3)};  Z = {fmt(H, 2)} m × {fmt(N, 3)} ={" "}
        {N === null ? "unattainable" : `${fmt(N * H, 2)} m`}.
      </Text>
      <Text size="sm">
        Halving H<sub>OG</sub> halves the height at the same N<sub>OG</sub>; N<sub>OG</sub> changes
        with R and A only.
      </Text>
    </Example>
  );

  // ---- Example 2: the films of the engine's bed, at mid-height --------------------
  const mid = bed ? segmentFilms(bed, Math.floor(bed.z.length / 2)) : null;
  const exampleFilms = (
    <Example n={2} title="Film heights of the engine's bed at mid-height">
      {engineMarks("λ = m V/L;  λ H_L;  H_G + λ H_L;  share = λ H_L/H_OG")}
      {!mid ? pending : (
        <>
          <Text size="sm">
            Segment {mid.k + 1} of {bed!.z.length}, {fmt(mid.z, 3)} m below the top of the bed. The
            engine publishes H<sub>G</sub> = {fmt(mid.HG, 4)} m, H<sub>L</sub> = {fmt(mid.HL, 4)} m,
            the slope m = {fmt(mid.m, 4)} and H<sub>OG</sub> = {fmt(mid.HOG, 4)} m.
          </Text>
          <Text {...MONO} data-example-arithmetic="">
            λ = m V/L = {fmt(mid.lambda, 4)};  λ H_L = {fmt(mid.lambdaHL, 4)} m;  H_G + λ H_L ={" "}
            {fmt(mid.sum, 4)} m;  engine H_OG = {fmt(mid.HOG, 4)} m;  liquid film&apos;s share ={" "}
            {fmt(100 * mid.share, 1)} %.
          </Text>
          <Text size="sm">
            The {mid.share < 0.5 ? "gas" : "liquid"} film holds the larger part of the resistance at
            this height; the liquid term is the film height H<sub>L</sub> multiplied by λ.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 3: three evaluations of N_OG -----------------------------------
  const d1 = 1 - R / A, d2 = 1 - R;
  const exampleNog = (
    <Example n={3} title="Number of transfer units by three evaluations">
      {pageMark("Δy_1/y_in = 1 − R/A;  Δy_2/y_in = 1 − R;  N_OG = R/Δy_lm;  the integral by the midpoint rule, 20 000 intervals")}
      <Text size="sm">
        R = {fmt(R, 3)}, A = {fmt(A, 2)}. In units of y<sub>in</sub> the driving force is{" "}
        {fmt(d1, 4)} at the gas inlet and {fmt(d2, 4)} at the gas outlet.
      </Text>
      <Text {...MONO} data-example-arithmetic="">
        Colburn: N_OG = {N === null ? "infinite" : fmt(N, 4)};  log-mean: R/Δy_lm ={" "}
        {Nlm === null ? "no positive driving force at the gas inlet" : fmt(Nlm, 4)};  numerical integral
        of dy/(y − y*): {N === null ? "divergent" : fmt(nogByQuadrature(R, A), 4)}.
      </Text>
    </Example>
  );

  // ---- Example 4: the minimum liquid rate -----------------------------------------
  const exampleMinimum = (
    <Example n={4} title="Minimum absorption factor at the set recovery">
      {pageMark("A_min = R;  L/L_min = A/R;  N_OG at A = 1 is R/(1 − R)")}
      <Text {...MONO} data-example-arithmetic="">
        A_min = R = {fmt(R, 3)};  L/L_min = A/A_min = {fmt(A / R, 3)};  N_OG at the set A ={" "}
        {N === null ? "infinite" : fmt(N, 2)};  N_OG at A = 1: {fmt(R / (1 - R), 2)};  N_OG at
        A = 1.05 A_min: {fmt(colburnNOG(R, 1.05 * R), 2)}.
      </Text>
      <Text size="sm">
        {A > R
          ? <>The set liquid rate is {fmt(A / R, 2)} times the minimum.</>
          : <>The set liquid rate is below the minimum: the recovery is unattainable at any height.</>}
      </Text>
    </Example>
  );

  // ---- Example 5: HETP from H_OG -----------------------------------------------
  const exampleHetp = (
    <Example n={5} title="HETP from the height of a transfer unit">
      <OriginMark of="page" note="derived from Eq. 8.50 and the Kremser count; the values of the controls"
        arithmetic="λ = 1/A;  HETP = H_OG ln λ/(λ − 1);  Z/N_t with N_t by Kremser" set={CONTROLS} />
      <Box data-demo="hetp">
        <Text {...MONO} data-example-arithmetic="">
          λ = 1/A = {fmt(1 / A, 3)};  N_t (Kremser) = {fmt(Nt, 2)};  N_OG = {fmt(N, 2)};
          {" "}HETP = H_OG ln λ/(λ − 1) = {fmt(hetp, 3)} m;  Z/N_t ={" "}
          {N === null || Nt === null ? "—" : `${fmt(N * H / Nt, 3)} m`}.
        </Text>
      </Box>
      <Text size="sm">
        The two heights are the same number: for straight lines the relation is exact.
      </Text>
    </Example>
  );

  // ---- Example 6: the Fenske count of the engine's bed ----------------------------
  const sBed = bed ? summariseBed(bed.z, bed.HOG, bed.m, bed.V, bed.L) : null;
  const fenske = bed && bed.xT != null && bed.xB != null && bed.alpha != null
    ? fenskeStages(bed.xT, bed.xB, bed.alpha) : null;
  const exampleFenske = (
    <Example n={6} title="Fenske stages and HETP of the engine's bed">
      {engineMarks("N_t = ln[(x_T/(1 − x_T))/(x_B/(1 − x_B))]/ln α;  HETP = Z/N_t")}
      {!bed || !sBed || fenske === null ? pending : (
        <>
          <Text size="sm">
            The engine reports the light-key mole fraction x<sub>T</sub> = {fmt(bed.xT, 4)} in the
            reflux and x<sub>B</sub> = {fmt(bed.xB, 4)} in the liquid leaving the bed, and a mean
            relative volatility α = {fmt(bed.alpha, 4)}. The bed is {fmt(sBed.height, 3)} m.
          </Text>
          <Text {...MONO} data-example-arithmetic="">
            N_t = {fmt(fenske, 3)};  Z/N_t = {fmt(sBed.height / fenske, 4)} m;  engine
            theoreticalStages_bed = {fmt(bed.Nt, 3)};  engine HETP = {fmt(bed.HETP, 4)} m.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 7: the transfer units of the engine's bed --------------------------
  const exampleBed = (
    <Example n={7} title="Transfer units of the rate-based bed">
      <Box data-engine-half={TRANSFER_UNIT_WITNESS}>
        {engineMarks("N_OG = Σ Δz/H_OG;  λ = m V/L;  H_OG ln λ/(λ − 1) per segment, averaged")}
        {!bed ? pending : (
          <Stack gap={6} mt={6}>
            <BedProfilePlot bed={bed} />
            <BedPanel bed={bed} run={run} />
          </Stack>
        )}
      </Box>
    </Example>
  );

  // ---- the chapter: one section per quantity or method, titled by it ------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: TRANSFER_UNIT_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "balance", title: TRANSFER_UNIT_STEPS[0]!.title,
      pieces: [bench(benchCard), { kind: "step", n: 1 }, bench(exampleHeight)] },
    section("films", 2, bench(exampleFilms)),
    section("straight-lines", 3, bench(exampleNog)),
    section("minimum-liquid", 4, bench(exampleMinimum)),
    section("flows", 5),
    section("hetp", 6, bench(exampleHetp), bench(exampleFenske)),
    section("engine", 7, bench(exampleBed)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Height of a packed column: transfer units",
    question: TRANSFER_UNIT_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          At R = {fmt(R, 2)}, A = {fmt(A, 2)} and H<sub>OG</sub> = {fmt(H, 2)} m: N<sub>OG</sub> ={" "}
          {N === null ? "infinite" : fmt(N, 2)}, Z = {N === null ? "unattainable" : `${fmt(N * H, 2)} m`}.
        </Text>
        <OriginMark of="page" arithmetic="Colburn's equation at the values of the controls;  Z = H_OG N_OG"
          set={CONTROLS} />
      </Group>
    ),
    steps: TRANSFER_UNIT_STEPS, quiz: TRANSFER_UNIT_QUIZ, limits: TRANSFER_UNIT_LIMITS,
    blocks,
  };
  return <LessonDocument tool="transfer-unit" doc={doc} />;
}
