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
  HowManyPhasesCertificateFigures -- the section "One feed judged three ways"
  of the chapter how-many-phases (C550 S4): a field searched from a few gates
  against a field covered by squares, the arithmetic of one box by hand, the
  engine's three judgements of one feed, and the devices the methods use
  beyond their textbook (the part "The tricks nobody mentions").

  WHAT COMES FROM WHERE.
    * Every number of the engine's run (verdicts, box counts, the exhibited
      composition, the second-order line, the marginal liquid) is READ from
      the log of the engine's own run of the shipped case, by the parsers
      below; none is typed.
    * The worked example by hand and the boxes of the figure are the page's own
      arithmetic on a TOY model of the same shape as the engine's (a
      regular-solution binary, one parameter), written out in this file; the
      box count of the toy is the toy's, not the engine's.
    * The three schematics are drawn from SVG primitives; they carry no data.
  The source lines the tricks table cites were read in the engine's files
  (StabilityTest.cpp, StabilityTest.H, StabilityCertificate.cpp and .H,
  StabilityCertificateOp.cpp, IsothermalFlash.cpp, core/Interval.H).
\*---------------------------------------------------------------------------*/

import type { ReactNode } from "react";
import { Box, Paper, Table, Text, Title } from "@mantine/core";

import { OriginMark } from "./origin.js";
import type { Piece } from "./lessonDocument.js";
import { Tex } from "./lessonStep.js";

// ---------------------------------------------------------------------------
// The toy: a regular-solution binary, the arithmetic of one box by hand
// ---------------------------------------------------------------------------

/** The one parameter of the toy: g^E/RT = chi y (1 - y). */
export const TOY_CHI = 1;
/** The feed of the toy, mole fraction of the first component. */
export const TOY_Z = 0.5;
/** The declared tolerance of the toy, the engine's default. */
export const TOY_EPS = 1.0e-4;
/** The threshold -ln(1 + eps) a bound must reach. */
export const toyThreshold = (eps: number = TOY_EPS): number => -Math.log1p(eps);

/** h = ln z + chi (1 - z)^2: the log-activity of either component at the feed (z = 1/2). */
export const TOY_H = Math.log(TOY_Z) + TOY_CHI * (1 - TOY_Z) ** 2;

/** The tangent-plane distance of the toy at the trial composition y. */
export function toyTm(y: number): number {
  const xl = (v: number): number => (v > 0 ? v * Math.log(v) : 0);
  return xl(y) + xl(1 - y) + TOY_CHI * y * (1 - y) - TOY_H;
}

type Range = readonly [number, number];

/** The range of x ln x over [lo, hi]: convex, least value -1/e at x = 1/e. */
export function xlnxRange(lo: number, hi: number): Range {
  const f = (v: number): number => (v > 0 ? v * Math.log(v) : 0);
  let mn = Math.min(f(lo), f(hi));
  const mx = Math.max(f(lo), f(hi));
  if (lo < 1 / Math.E && 1 / Math.E < hi) mn = -1 / Math.E;
  return [mn, mx];
}

/** The product of two intervals. */
export function mulRange(a: Range, b: Range): Range {
  const p = [a[0] * b[0], a[0] * b[1], a[1] * b[0], a[1] * b[1]];
  return [Math.min(...p), Math.max(...p)];
}

export interface ToyBoxBound {
  lo: number; hi: number;
  /** range of y ln y */ a: Range;
  /** range of (1 - y) ln(1 - y) */ b: Range;
  /** range of y (1 - y), each factor as an independent interval */ p: Range;
  /** the lower bound of tm on the box */ bound: number;
}

/** The natural interval extension of the toy's tm over the box [lo, hi]. */
export function toyBoxBound(lo: number, hi: number): ToyBoxBound {
  const a = xlnxRange(lo, hi);
  const b = xlnxRange(1 - hi, 1 - lo);
  const p = mulRange([lo, hi], [1 - hi, 1 - lo]);
  return { lo, hi, a, b, p, bound: a[0] + b[0] + TOY_CHI * p[0] - TOY_H };
}

/** The least value of the toy's tm on [lo, hi], read on a fine grid (a check on the bound). */
export function toyTrueMin(lo: number, hi: number, n = 2000): number {
  let m = Infinity;
  for (let i = 0; i <= n; i++) m = Math.min(m, toyTm(lo + ((hi - lo) * i) / n));
  return m;
}

export interface ToyBox { lo: number; hi: number; depth: number; cleared: boolean }

/** Bisection of the toy on [0, 1] with the natural extension alone: boxes in processing order. */
export function toyBisect(eps: number = TOY_EPS): { boxes: ToyBox[]; cleared: number; cut: number } {
  const thr = toyThreshold(eps);
  const stack: { lo: number; hi: number; depth: number }[] = [{ lo: 0, hi: 1, depth: 0 }];
  const boxes: ToyBox[] = [];
  while (stack.length > 0) {
    const b = stack.pop()!;
    const cleared = toyBoxBound(b.lo, b.hi).bound >= thr;
    boxes.push({ ...b, cleared });
    if (!cleared) {
      const c = 0.5 * (b.lo + b.hi);
      stack.push({ lo: b.lo, hi: c, depth: b.depth + 1 }, { lo: c, hi: b.hi, depth: b.depth + 1 });
    }
  }
  const cleared = boxes.filter((b) => b.cleared).length;
  return { boxes, cleared, cut: boxes.length - cleared };
}

// ---------------------------------------------------------------------------
// Reading the engine's logs
// ---------------------------------------------------------------------------

export interface CertificateRead {
  /** the feed as the log prints it, "water 0.3  ethanol 0.6  benzene 0.1" */
  feed: string;
  verdict: "PROVEN STABLE" | "UNSTABLE" | "UNDECIDED";
  boxes: number;
  /** the budget, printed with a proven verdict and with an undecided one */
  budget: number | null;
  /** the tolerance as the log prints it ("1e-04") */
  eps: string | null;
  /** the exhibited composition as the log prints it ("0.906250, 0.062500, 0.031250"), unstable only */
  point: string | null;
  /** the upper end of the enclosure of tm at that point as printed, unstable only */
  tmUpper: string | null;
  /** the verdict sentence, whole */
  sentence: string;
}

/** The certificates a props run printed, in order. */
export function parseCertificates(log: string | null | undefined): CertificateRead[] {
  if (!log) return [];
  const out: CertificateRead[] = [];
  for (const chunk of log.split("stabilityCertificate (C550 S2b2)").slice(1)) {
    const feed = /feed \(mole fractions, normalised\):\s*(.+)/.exec(chunk)?.[1]?.trim();
    const v = /^\s*(PROVEN STABLE|UNSTABLE|UNDECIDED):\s*(.+)$/m.exec(chunk);
    if (!feed || !v) continue;
    const boxes = /\((\d+) boxes/.exec(v[2]!)?.[1];
    if (boxes === undefined) continue;
    const budget = /boxes of (\d+)\)/.exec(v[2]!)?.[1];
    out.push({
      feed, verdict: v[1] as CertificateRead["verdict"], boxes: Number(boxes),
      budget: budget === undefined ? null : Number(budget),
      eps: /(?:below|>=) -([0-9.e+-]+)/.exec(v[2]!)?.[1] ?? null,
      point: /at y = \(([^)]*)\)/.exec(v[2]!)?.[1] ?? null,
      tmUpper: /tm <= ([-0-9.e+]+)/.exec(v[2]!)?.[1] ?? null,
      sentence: `${v[1]}: ${v[2]}`.trim(),
    });
  }
  return out;
}

export interface SecondOrderRead {
  probes: number; substitutionSteps: number; newtonIterations: number;
  /** the minima as printed: tm, composition, the gradient left */
  minima: { tm: string; y: string; gradient: string }[];
  trivial: number; saddles: number; notConverged: number;
  tmBySubstitution: string; tmAfterFinish: string;
  line: string;
}

/** The first "[stability] second-order tm" line of a steady run. */
export function parseSecondOrder(log: string | null | undefined): SecondOrderRead | null {
  if (!log) return null;
  const line = log.split(/\r?\n/).map((l) => l.trim()).find((l) => l.startsWith("[stability] second-order tm:"));
  if (!line) return null;
  const m = /(\d+) probes, (\d+) substitution steps, (\d+) Newton iterations/.exec(line);
  const tail = /as y = z: (\d+); saddles: (\d+); not converged: (\d+); tm_min ([-0-9.e+]+) by substitution, ([-0-9.e+]+) after the finish/.exec(line);
  if (!m || !tail) return null;
  const minima = [...line.matchAll(/\[tm ([-0-9.e+]+) at y = ([0-9. ]+), \|g\| ([0-9.e+-]+),/g)]
    .map((x) => ({ tm: x[1]!, y: x[2]!.trim().split(/\s+/).join(", "), gradient: x[3]! }));
  return {
    probes: Number(m[1]), substitutionSteps: Number(m[2]), newtonIterations: Number(m[3]), minima,
    trivial: Number(tail[1]), saddles: Number(tail[2]), notConverged: Number(tail[3]),
    tmBySubstitution: tail[4]!, tmAfterFinish: tail[5]!, line,
  };
}

export interface MarginalRead { point: string; tm: string; sentence: string }

/** The marginal liquid the flash announced: the composition of the further liquid and its tm. */
/** The flash's own proof of its published liquids (C655: on by default for LL and VLLE, on the flash's refusal threshold). */
export function parseFlashProof(log: string | null | undefined): { verdict: string; eps: string; boxes: string } | null {
  if (!log) return null;
  const m = /\[flash\] liquids (PROVEN STABLE|UNSTABLE|UNDECIDED|NOT CERTIFIABLE): tm [>=<]+ ?(-?[0-9.e+-]+)[^\n]*?\((\d+) boxes/.exec(log);
  return m ? { verdict: m[1]!, eps: m[2]!, boxes: m[3]! } : null;
}

export function parseMarginal(log: string | null | undefined): MarginalRead | null {
  if (!log) return null;
  const m = /a published liquid is marginal: in liquid alpha a further liquid at \(([^)]*)\) has tm = ([-0-9.e+]+)/.exec(log);
  if (!m) return null;
  const sentence = log.split(/\r?\n/).map((l) => l.trim())
    .find((l) => l.startsWith("NOTE: LL flash: restart accepted a split") && l.includes(m[0]!));
  return { point: m[1]!, tm: m[2]!, sentence: sentence ?? m[0]! };
}

/** The first "tm_min ... unstable" pair of the Michelsen test header of a steady run. */
export function parseTmMin(log: string | null | undefined): { tm: string; verdict: string } | null {
  if (!log) return null;
  const m = /tm_min\s*=\s*([-0-9.e+]+)\s+unstable = ([^\n]+)/.exec(log);
  return m ? { tm: m[1]!, verdict: m[2]!.trim() } : null;
}

// ---------------------------------------------------------------------------
// The schematics
// ---------------------------------------------------------------------------

const INK = "var(--mantine-color-text)";
const DIM = "var(--mantine-color-dimmed)";
const BLUE = "var(--mantine-color-blue-6)";
const RED = "var(--mantine-color-red-7)";
const GREEN = "var(--mantine-color-green-7)";
const ORANGE = "var(--mantine-color-orange-7)";
const BORDER = "var(--mantine-color-default-border)";

function Fig({ id, caption, w, h, children }: {
  id: string; caption: string; w: number; h: number; children: ReactNode;
}): JSX.Element {
  return (
    <Box data-diagram={id} style={{ maxWidth: 600 }}>
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" role="img" aria-label={caption}
        style={{ display: "block", background: "var(--mantine-color-body)" }}
        fontFamily="sans-serif" fontSize={13} fill={INK}>
        {children}
      </svg>
      <Text size="xs" c="dimmed">{caption}</Text>
    </Box>
  );
}

const Label = ({ x, y, t, c = INK, anchor = "middle", size = 13, weight }: {
  x: number; y: number; t: string; c?: string; anchor?: "start" | "middle" | "end"; size?: number; weight?: number;
}): JSX.Element => (
  <text x={x} y={y} textAnchor={anchor} fill={c} fontSize={size} fontWeight={weight}>{t}</text>
);

const path = (p: readonly (readonly [number, number])[]): string =>
  p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");

/** A field searched from three gates beside the same field covered by squares. */
export function FieldAndGates(): JSX.Element {
  const hole: [number, number] = [200, 105];
  const cols = 6, rows = 4, cw = 40, ch = 40, gx = 300, gy = 40;
  const holeCol = Math.floor((hole[0] + 280 - gx) / cw), holeRow = Math.floor((hole[1] - gy) / ch);
  const paths: [number, number][][] = [
    [[20, 62], [80, 58], [150, 66], [240, 60]],
    [[20, 150], [90, 160], [160, 150], [240, 156]],
    [[20, 195], [100, 188], [180, 196], [240, 190]],
  ];
  return (
    <Fig id="field-and-gates" w={580} h={260}
      caption="The same field and the same hole. Left: three walks from three gates; the hole lies between two paths and is not met. Right: the field covered by squares, each cleared by a floor under the ground, one square not cleared."
    >
      <rect x={20} y={40} width={240} height={160} fill="none" stroke={DIM} strokeWidth={1.5} />
      <circle cx={hole[0]} cy={hole[1]} r={13} fill={RED} fillOpacity={0.45} stroke={RED} strokeWidth={1.5} />
      {paths.map((p, i) => (
        <g key={i}>
          <path d={path(p)} fill="none" stroke={BLUE} strokeWidth={2.4} strokeLinecap="round" strokeDasharray="1 0" />
          <rect x={14} y={p[0]![1] - 5} width={10} height={10} fill={BLUE} />
        </g>))}
      <Label x={140} y={26} t="Found by starts" weight={700} />
      <Label x={140} y={222} t="three walks: the hole between them is not seen" c={DIM} size={12} />
      <Label x={140} y={240} t="a hole met on a path would be found" c={DIM} size={12} />
      <rect x={gx} y={gy} width={cols * cw} height={rows * ch} fill="none" stroke={DIM} strokeWidth={1.5} />
      {Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => {
        const bad = r === holeRow && c === holeCol;
        return <rect key={`${r}-${c}`} x={gx + c * cw} y={gy + r * ch} width={cw} height={ch}
          fill={bad ? RED : GREEN} fillOpacity={bad ? 0.25 : 0.18} stroke={bad ? RED : DIM} strokeWidth={bad ? 2 : 1} />;
      }))}
      <circle cx={hole[0] + 280} cy={hole[1]} r={13} fill={RED} fillOpacity={0.45} stroke={RED} strokeWidth={1.5} />
      <Label x={420} y={26} t="Proven by boxes" weight={700} />
      <Label x={420} y={222} t="every square cleared: no hole in the field" c={DIM} size={12} />
      <Label x={420} y={240} t="a square not cleared is cut, or shows the hole" c={DIM} size={12} />
    </Fig>
  );
}

/** The boxes of the toy binary, by depth of bisection, beneath the curve of its tm. */
export function BoxesOfABinary(): JSX.Element {
  const { boxes } = toyBisect();
  const x0 = 40, W = 520, rowH = 13, rows = 11, top = 150;
  const X = (y: number): number => x0 + y * W;
  const curveTop = 20, curveH = 100;
  const tmMax = toyTm(0.001);
  const Y = (v: number): number => curveTop + curveH - (v / tmMax) * curveH;
  const curve: [number, number][] = Array.from({ length: 101 }, (_, i) => {
    const y = 0.002 + (0.996 * i) / 100;
    return [X(y), Y(Math.max(0, toyTm(y)))] as [number, number];
  });
  return (
    <Fig id="boxes-of-a-binary" w={600} h={top + rows * rowH + 34}
      caption="The toy binary: the curve of tm over the composition y (above) and its boxes (below), one row per depth of bisection. Green: cleared. Outline: cut again. The boxes crowd round the feed, where tm is zero."
    >
      <path d={path(curve)} fill="none" stroke={BLUE} strokeWidth={2.6} />
      <line x1={x0} y1={Y(0)} x2={x0 + W} y2={Y(0)} stroke={DIM} strokeDasharray="4 4" />
      <line x1={X(TOY_Z)} y1={curveTop} x2={X(TOY_Z)} y2={top + rows * rowH} stroke={ORANGE} strokeDasharray="3 4" />
      <Label x={X(TOY_Z)} y={curveTop - 6} t="the feed" c={ORANGE} size={12} />
      <Label x={x0 + 4} y={curveTop + 4} t="tm" anchor="start" c={BLUE} size={12} />
      <Label x={x0 + W - 4} y={Y(0) - 5} t="threshold" anchor="end" c={DIM} size={12} />
      {boxes.map((b, i) => {
        const r = Math.min(b.depth, rows - 1);
        return <rect key={i} x={X(b.lo)} y={top + r * rowH} width={Math.max(0.6, (b.hi - b.lo) * W)} height={rowH - 1}
          fill={b.cleared ? GREEN : "none"} fillOpacity={b.cleared ? 0.45 : 0}
          stroke={b.cleared ? GREEN : DIM} strokeWidth={0.6} />;
      })}
      <Label x={x0} y={top + rows * rowH + 16} t="y = 0" anchor="start" c={DIM} size={12} />
      <Label x={x0 + W} y={top + rows * rowH + 16} t="y = 1" anchor="end" c={DIM} size={12} />
      <Label x={x0 + W / 2} y={top + rows * rowH + 30} t="composition y of the first component" c={DIM} size={12} />
    </Fig>
  );
}

/** Three judgements side by side: found by starts, converged at second order, proven by boxes. */
export function ThreeVerdicts(): JSX.Element {
  //  one landscape (larger y is lower ground): a shallow dip at the left, a deep one at the right
  const land = (x: number): number => 40 + 14 * Math.exp(-(((x - 0.28) / 0.1) ** 2)) + 44 * Math.exp(-(((x - 0.74) / 0.07) ** 2));
  const panel = (px: number): [number, number][] =>
    Array.from({ length: 61 }, (_, i) => [px + (i / 60) * 170, 50 + land(i / 60)] as [number, number]);
  const P = (px: number, x: number): number => px + x * 170;
  const LY = (x: number): number => 50 + land(x);
  const LINE = 112;
  return (
    <Fig id="three-verdicts" w={600} h={250}
      caption="The three judgements of one landscape of tm (lower on the page is lower ground). Left: starts, all in the left half, find the shallow dip and never reach the deep one. Middle: second-order steps land on the bottom of the dip they descend and the ground rises round it. Right: boxes cover everything; the floor under each box lies above the water line except where the deep dip crosses it."
    >
      {[15, 215, 415].map((px) => <path key={px} d={path(panel(px))} fill="none" stroke={BLUE} strokeWidth={2.4} />)}
      <Label x={100} y={18} t="Found by starts" weight={700} />
      <Label x={300} y={18} t="Converged at second order" weight={700} />
      <Label x={500} y={18} t="Proven by boxes" weight={700} />
      {[0.08, 0.18, 0.42].map((x, i) => (
        <g key={i}>
          <circle cx={P(15, x)} cy={LY(x)} r={4.5} fill={ORANGE} />
          <line x1={P(15, x)} y1={LY(x)} x2={P(15, 0.28)} y2={LY(0.28)} stroke={ORANGE} strokeDasharray="3 3" />
        </g>))}
      <circle cx={P(15, 0.28)} cy={LY(0.28)} r={5} fill={ORANGE} />
      <Label x={P(15, 0.74)} y={LY(0.74) - 54} t="never reached" c={RED} size={12} />
      <circle cx={P(215, 0.28)} cy={LY(0.28)} r={5.5} fill={ORANGE} />
      <line x1={P(215, 0.28) - 26} y1={LY(0.28)} x2={P(215, 0.28) + 26} y2={LY(0.28)} stroke={ORANGE} strokeWidth={2} />
      {[-1, 1].map((s) => (
        <polyline key={s} points={`${P(215, 0.28) + s * 22},${LY(0.28) - 4} ${P(215, 0.28) + s * 22},${LY(0.28) - 22}`}
          fill="none" stroke={GREEN} strokeWidth={2} />))}
      <Label x={P(215, 0.28)} y={LY(0.28) + 22} t="flat underfoot," c={GREEN} size={12} />
      <Label x={P(215, 0.28)} y={LY(0.28) + 36} t="ground rises round it" c={GREEN} size={12} />
      <Label x={P(215, 0.74)} y={LY(0.74) - 54} t="still unseen" c={RED} size={12} />
      <line x1={415} y1={LINE} x2={585} y2={LINE} stroke={DIM} strokeDasharray="4 4" />
      <Label x={585} y={LINE - 5} t="water line" anchor="end" c={DIM} size={12} />
      {Array.from({ length: 10 }, (_, i) => {
        const a = i / 10, b = (i + 1) / 10;
        const floor = Math.max(...[0, 0.25, 0.5, 0.75, 1].map((u) => LY(a + (b - a) * u))) + 4;
        const bad = floor > LINE;
        return <rect key={i} x={P(415, a) + 1} y={floor} width={15} height={4}
          fill={bad ? RED : GREEN} fillOpacity={0.75} />;
      })}
      <Label x={P(415, 0.74)} y={LY(0.74) + 24} t="not cleared: the dip shows" anchor="end" c={RED} size={12} />
      <Label x={100} y={200} t="a dip found proves instability;" c={DIM} size={12} />
      <Label x={100} y={216} t="none found proves nothing" c={DIM} size={12} />
      <Label x={300} y={200} t="the dip found is a true bottom," c={DIM} size={12} />
      <Label x={300} y={216} t="its depth read exactly" c={DIM} size={12} />
      <Label x={500} y={200} t="all cleared: stable, proven;" c={DIM} size={12} />
      <Label x={500} y={216} t="a dip shown: unstable, proven" c={DIM} size={12} />
    </Fig>
  );
}

// ---------------------------------------------------------------------------
// The plain words, the four sentences, the tricks
// ---------------------------------------------------------------------------

const P = ({ children }: { children: ReactNode }): JSX.Element => <Text size="sm">{children}</Text>;

/** The four sentences of the section, drawn at its head and at its end. */
export const BOX_THREE_WAYS: readonly string[] = [
  "A search that finds no hole has looked only where it walked.",
  "The second-order finish turns each dip found into a true bottom, with its depth read exactly.",
  "The certificate covers every composition with boxes and clears each box with a floor that cannot err on the wrong side, so a stable liquid is proven stable.",
  "A proof holds for the model's surface and the declared tolerance; it exhibits a composition of instability and does not look for the deepest.",
];

function FourSentences({ id, lines }: { id: string; lines: readonly string[] }): JSX.Element {
  return (
    <Paper withBorder p="sm" data-four-sentences={id}>
      <Text size="xs" fw={700} c="dimmed" tt="uppercase">Four sentences</Text>
      <Box component="ul" mt={4} style={{ margin: 0, paddingLeft: 18 }}>
        {lines.map((l) => <li key={l}><Text size="sm">{l}</Text></li>)}
      </Box>
    </Paper>
  );
}

const g4 = (v: number): string => (Math.abs(v) < 1e-12 ? "0" : String(Number(v.toPrecision(4))));
const f3 = (v: number): string => v.toFixed(3);

/** The worked example by hand: the lower bound of tm on boxes of the toy binary. */
export function CertificateByHand(): JSX.Element {
  const thr = toyThreshold();
  const rows = [toyBoxBound(0.4, 0.6), toyBoxBound(0.7, 0.9), toyBoxBound(0.7, 0.8), toyBoxBound(0.8, 0.9)];
  const run = toyBisect();
  const verdict = (b: ToyBoxBound): string =>
    b.bound >= thr ? "cleared" : b.lo < TOY_Z && TOY_Z < b.hi ? "not cleared (holds the feed)" : "not cleared: cut in two";
  const th = { textAlign: "left" as const, padding: "2px 10px 2px 0", borderBottom: `1px solid ${BORDER}` };
  const td = { padding: "4px 10px 4px 0", borderBottom: `1px solid ${BORDER}`, verticalAlign: "top" as const };
  return (
    <Box p="xs" data-example="by-hand" style={{ border: `1px solid ${BORDER}`, borderRadius: 6 }}>
      <Title order={5}>Worked by hand. A floor under tm on one box</Title>
      <Box mt={4} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <P>
          A binary of the same shape as the engine&apos;s, with one parameter so that the arithmetic fits a
          table: the excess Gibbs energy over RT is χ y (1 − y) with χ = {TOY_CHI}, and the feed is z = {TOY_Z}.
          Both log-activities at the feed equal h = ln z + χ (1 − z)² = {g4(TOY_H)}, and the distance is
        </P>
        <Tex mode="display" src={String.raw`\mathrm{tm}(y) = y\ln y + (1-y)\ln(1-y) + \chi\,y(1-y) - h`} />
        <P>
          On a box [a, b] of y the three terms are enclosed one by one. The range of x ln x on an interval is read
          from its curve (least value −1/e at x = 1/e, increasing above it); the product y (1 − y) is the
          product of the two intervals, each taken as if the other did not depend on it. The floor is the sum of
          the three lower ends less h, and the box is cleared when the floor reaches the threshold
          −ln(1 + ε) = {g4(thr)} for ε = {TOY_EPS}.
        </P>
        <Box style={{ overflowX: "auto" }}>
          <table style={{ borderCollapse: "collapse", fontSize: 13, minWidth: 640 }}>
            <thead><tr>{["box [a, b]", "range of y ln y", "range of (1−y) ln(1−y)", "range of y(1−y)", "floor", "true least tm on the box", "decision"].map((h) => (
              <th key={h} style={th}>{h}</th>))}</tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={`${r.lo}-${r.hi}`} data-box={`${r.lo}-${r.hi}`}>
                <td style={td}>[{r.lo}, {r.hi}]</td>
                <td style={td}>[{f3(r.a[0])}, {f3(r.a[1])}]</td>
                <td style={td}>[{f3(r.b[0])}, {f3(r.b[1])}]</td>
                <td style={td}>[{f3(r.p[0])}, {f3(r.p[1])}]</td>
                <td style={td}>{f3(r.bound)}</td>
                <td style={td}>{f3(toyTrueMin(r.lo, r.hi))}</td>
                <td style={td}>{verdict(r)}</td>
              </tr>))}</tbody>
          </table>
        </Box>
        <P>
          The floor lies under the true least value on every row, as a floor must. The box [0.4, 0.6] holds the feed,
          where tm is exactly zero with a zero slope: its floor is {f3(rows[0]!.bound)}, and halving the box
          lowers the error only in proportion to its width, so the boxes round the feed must become as narrow as
          ε before this floor reaches the threshold. The product y (1 − y) shows the loss: each factor is taken
          independently, so the range [{f3(rows[0]!.p[0])}, {f3(rows[0]!.p[1])}] is wider than the true one on the box
          (its largest value is 0.25). The box [0.7, 0.9] has the floor {f3(rows[1]!.bound)} and is cut; of its
          halves [0.7, 0.8] has {f3(rows[2]!.bound)} and is cut again, and [0.8, 0.9] has {f3(rows[3]!.bound)}, above
          the threshold, and is cleared.  Run over the whole of [0, 1] with this floor alone, the toy takes
          {" "}{run.boxes.length} boxes, {run.cleared} cleared and {run.cut} cut, which the figure above draws by depth.
          The engine&apos;s mean-value form removes most of the crowding round the feed; its box counts are in the
          engine&apos;s run below.
        </P>
      </Box>
      <OriginMark of="page" arithmetic="the toy's tm; ranges of x ln x from the position of its minimum; the floor is the sum of the lower ends less h; the least value is read on 2001 equal steps; bisection with the floor alone until every box is cleared"
        note="this chapter's arithmetic on a toy model; outward rounding is omitted here, the engine widens every operation by one unit in the last place" />
    </Box>
  );
}

// ---------------------------------------------------------------------------
// The engine's run: three questions on the decanter feed
// ---------------------------------------------------------------------------

export interface CertificateRuns {
  /** the log of props/thermo/stability01_ethanol_water */
  binary: string | null;
  /** the log of props/thermo/stability02_water_ethanol_benzene */
  ternary: string | null;
  /** the log of steady/flash/vlle08_ll_local_minimum_witness */
  decanter: string | null;
}

const cell = (children: ReactNode, bold = false): JSX.Element =>
  <Table.Td style={{ verticalAlign: "top", fontWeight: bold ? 700 : undefined }}>{children}</Table.Td>;

/** Example 7: the verdicts of the certificate, and one feed judged three ways. */
export function CertificateEngineExample({ runs }: { runs: CertificateRuns }): JSX.Element {
  const bin = parseCertificates(runs.binary);
  const ter = parseCertificates(runs.ternary);
  const certs = [...bin.map((c) => ({ c, label: "binary", case: "stability01_ethanol_water" })),
    ...ter.map((c) => ({ c, label: "ternary", case: "stability02_water_ethanol_benzene" }))];
  const unstable = ter.find((c) => c.verdict === "UNSTABLE") ?? null;
  const so = parseSecondOrder(runs.decanter);
  const tmMin = parseTmMin(runs.decanter);
  const marg = parseMarginal(runs.decanter);
  const proof = parseFlashProof(runs.decanter);
  const have = certs.length > 0;
  const quoted = [
    ...certs.map((x) => x.c.sentence),
    ...(so ? [so.line] : []),
    ...(marg ? [marg.sentence] : []),
  ];
  return (
    <Box px="sm" py={8} data-example={7} style={{ border: `1px solid ${BORDER}`, borderRadius: 4 }}>
      <Title order={5}>Example 7. One feed judged three ways</Title>
      <Box mt={4} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <OriginMark of="engine" run={{ mode: "live", case: "props/thermo/stability02_water_ethanol_benzene", busy: false }}
          note="the logs of the engine's runs of stability01_ethanol_water, stability02_water_ethanol_benzene and vlle08_ll_local_minimum_witness, read line by line; no number on this card is typed" />
        {have ? (
          <>
            <P>
              The certificate, as the props operation stabilityCertificate prints it, on three feeds at 298.15 K and
              1 bar with the catalogue&apos;s NRTL pairs:
            </P>
            <Box style={{ overflowX: "auto" }}>
              <Table withTableBorder withColumnBorders fz="xs" data-cert-table="">
                <Table.Thead><Table.Tr>
                  <Table.Th>feed (mole fractions)</Table.Th><Table.Th>verdict</Table.Th>
                  <Table.Th>boxes</Table.Th><Table.Th>composition exhibited, tm at most</Table.Th>
                </Table.Tr></Table.Thead>
                <Table.Tbody>{certs.map(({ c, label }) => (
                  <Table.Tr key={`${label}-${c.feed}`} data-cert-row={c.verdict}>
                    {cell(<>{c.feed}</>)}{cell(c.verdict, true)}
                    {cell(<>{c.boxes}{c.budget !== null && <> of {c.budget}</>}</>)}
                    {cell(c.point ? <>({c.point}), {c.tmUpper}</> : "none: every box cleared")}
                  </Table.Tr>))}</Table.Tbody>
              </Table>
            </Box>
          </>
        ) : <Text size="sm" c="dimmed">The example is evaluated when the engine&apos;s runs are in hand.</Text>}
        {unstable && (
          <>
            <P>
              The third feed, water 0.55, ethanol 0.05, benzene 0.4, is the feed of the decanter case
              vlle08_ll_local_minimum_witness. Its flash runs the engine&apos;s test with the second-order finish,
              and the same feed is judged below the three ways. The case&apos;s three NRTL pairs carry the same
              numbers as the catalogue&apos;s.
            </P>
            <Box style={{ overflowX: "auto" }}>
              <Table withTableBorder withColumnBorders fz="xs" data-three-ways="">
                <Table.Thead><Table.Tr>
                  <Table.Th>judgement</Table.Th><Table.Th>what it did</Table.Th><Table.Th>what it returned</Table.Th>
                </Table.Tr></Table.Thead>
                <Table.Tbody>
                  <Table.Tr data-way="starts">
                    {cell("found by starts", true)}
                    {cell(so ? <>{so.probes} probes, {so.substitutionSteps} substitution steps in all</> : "the run's log is not in hand")}
                    {cell(so && tmMin ? <>lowest tm {so.tmBySubstitution}; the flash reports unstable = {tmMin.verdict}</> : "—")}
                  </Table.Tr>
                  <Table.Tr data-way="second-order">
                    {cell("converged at second order", true)}
                    {cell(so ? <>{so.newtonIterations} Newton iterations on the minima the starts reached; {so.trivial} finishes ending at y = z and discarded, {so.saddles} saddles, {so.notConverged} not converged</> : "—")}
                    {cell(so ? <>{so.minima.length} minima: {so.minima.map((m) => `tm ${m.tm} at (${m.y}), gradient ${m.gradient}`).join("; ")}; the lowest {so.tmAfterFinish}
                      {so.tmAfterFinish === so.tmBySubstitution
                        ? ", equal to the printed digits to the value of the substitution"
                        : `, deepened from ${so.tmBySubstitution}`}</> : "—")}
                  </Table.Tr>
                  <Table.Tr data-way="certificate">
                    {cell("proven by boxes", true)}
                    {cell(<>{unstable.boxes} boxes bounded; the first box whose centre lies below the threshold ends the search</>)}
                    {cell(<>{unstable.verdict}: tm at most {unstable.tmUpper} at ({unstable.point})</>)}
                  </Table.Tr>
                </Table.Tbody>
              </Table>
            </Box>
            <P>
              All three agree that the feed is unstable, and they return different compositions: the certificate
              stops at the centre of the first box that proves it, and the lowest tm of the converged search is a
              deeper point of the same surface. What differs is what each returned can be used for: the search names the
              phase that forms, the certificate gives a proof that holds at every composition for the model as stored.
            </P>
          </>
        )}
        {marg && (
          <Box data-marginal=""><P>
            The two liquids the flash then published are marginal: a further liquid at ({marg.point}) has
            tm = {marg.tm}, above the threshold of the engine's test, so the answer stands and is announced.
            {proof
              ? <> The flash then proves those two liquids by itself, as every liquid-liquid flash does by default: {proof.verdict} at
                  tm &ge; {proof.eps} in {proof.boxes} boxes. The proof uses the flash&apos;s own decision threshold: every
                  composition of the simplex lies above it. The marginal band between that threshold and the floor, where the
                  further liquid lies, stays the search&apos;s announcement.</>
              : <> This log carries the search&apos;s verdict alone.</>}
          </P></Box>
        )}
        {quoted.length > 0 && (
          <Box component="pre" p="xs" style={{ border: `1px solid ${BORDER}`, borderRadius: 4, overflowX: "auto", fontSize: 12, margin: 0, whiteSpace: "pre-wrap" }}
            data-engine-log="certificate">{quoted.join("\n")}</Box>
        )}
      </Box>
    </Box>
  );
}


// ---------------------------------------------------------------------------
// Why the flash takes the stability-driven route (a part of the flash section)
// ---------------------------------------------------------------------------

/** The two routes of the liquid-liquid flash, MEASURED on one shipped case with the same binary:
 *  `choupoSolve` on tutorials/steady/flash/vlle01_waterButanol (water and n-butanol, 320 K, 1.013 bar,
 *  `phaseSet LL`), as shipped (the stability-driven route) and with `model gibbsMinimisation;` added to
 *  the unit.  The props case of the page's figures cannot carry the word (the word is read from a flash
 *  unit's dictionary), so this case stands in; the third row of the table is the whole process, ten
 *  runs each.  The default route's row is held to a live read of the same case by the page's test. */
export const FLASH_ROUTES = {
  case: "steady/flash/vlle01_waterButanol",
  commit: "ccef3be790",
  stability: {
    probes: 3, substitutionSteps: 63, testNewton: 3, splitNewton: 2, gEvaluations: 0,
    residualAtVerification: "2.370e-15", gSplit: "-1.253730e-01", wallSeconds: "0.123",
  },
  minimisation: {
    starts: 6, gEvaluations: 303, residualAtSimplexStop: "4.593e-04", newton: 3,
    residualAfterNewton: "1.665e-15", gSplit: "-1.253730e-01", wallSeconds: "0.126",
  },
} as const;

/** The reading of the default route's lines in a steady run's log (verbosity 3). */
export function parseStabilityRoute(log: string | null | undefined): {
  probes: number; substitutionSteps: number; testNewton: number; splitNewton: number;
  residualAtVerification: string; gSplit: string;
} | null {
  if (!log) return null;
  const w = /\[stability\] second-order tm: (\d+) probes, (\d+) substitution steps, (\d+) Newton iterations/.exec(log);
  const sp = /2 incipient phase -> .*?: (\d+) Newton iterations/.exec(log);
  const ver = /3 verification: equal-activity residual ([0-9.e+-]+)/.exec(log);
  const g = /G\(LL split\)\s*:\s*([-+0-9.e]+)/.exec(log);
  if (!w || !sp || !ver || !g) return null;
  return {
    probes: Number(w[1]), substitutionSteps: Number(w[2]), testNewton: Number(w[3]), splitNewton: Number(sp[1]),
    residualAtVerification: ver[1]!, gSplit: g[1]!,
  };
}

/** Two routes to the same split: reuse the direction the test found, or search again. */
export function TwoRoutes(): JSX.Element {
  const Step = ({ x, y, w, t, c }: { x: number; y: number; w: number; t: string; c: string }): JSX.Element => (
    <g>
      <rect x={x} y={y} width={w} height={34} rx={4} fill="none" stroke={c} strokeWidth={2} />
      <text x={x + w / 2} y={y + 21} textAnchor="middle" fill={INK} fontSize={12}>{t}</text>
    </g>);
  const Arr = ({ x1, x2, y }: { x1: number; x2: number; y: number }): JSX.Element => (
    <g stroke={DIM} strokeWidth={2} fill="none"><line x1={x1} y1={y} x2={x2} y2={y} /><polyline points={`${x2 - 7},${y - 5} ${x2},${y} ${x2 - 7},${y + 5}`} /></g>);
  return (
    <Fig id="two-routes" w={600} h={170}
      caption="Two routes to the same two liquids. Above: the test has already found where a second liquid starts, and the flash goes from there to the answer. Below: the same answer sought again from several starts by comparing values of G."
    >
      <Label x={10} y={20} t="Stability-driven route (the default)" anchor="start" weight={700} size={13} />
      <Step x={6} y={30} w={178} t="test finds the incipient liquid" c={BLUE} />
      <Arr x1={186} x2={208} y={47} />
      <Step x={210} y={30} w={178} t="split from that liquid" c={GREEN} />
      <Arr x1={390} x2={412} y={47} />
      <Step x={414} y={30} w={180} t="Newton on equal activities" c={ORANGE} />
      <Label x={10} y={102} t="Minimisation first (model gibbsMinimisation)" anchor="start" weight={700} size={13} />
      <Step x={6} y={112} w={178} t="start again, from six places" c={BLUE} />
      <Arr x1={186} x2={208} y={129} />
      <Step x={210} y={112} w={178} t="compare G, hundreds of times" c={RED} />
      <Arr x1={390} x2={412} y={129} />
      <Step x={414} y={112} w={180} t="Newton on equal activities" c={ORANGE} />
    </Fig>
  );
}

/** The measured table of the two routes. */
export function FlashRoutesTable({ live }: { live: ReturnType<typeof parseStabilityRoute> }): JSX.Element {
  const a = FLASH_ROUTES.stability, b = FLASH_ROUTES.minimisation;
  const th = { textAlign: "left" as const, padding: "2px 10px 2px 0", borderBottom: `1px solid ${BORDER}`, verticalAlign: "top" as const };
  const td = { padding: "4px 10px 4px 0", borderBottom: `1px solid ${BORDER}`, verticalAlign: "top" as const };
  const rows: [string, ReactNode, ReactNode][] = [
    ["evaluations of G", `${a.gEvaluations}`, `${b.gEvaluations} (${b.starts} starts)`],
    ["Newton iterations", `${a.testNewton} in the test, ${a.splitNewton} in the split`, `${b.newton}, after the simplex`],
    ["largest difference of ln a between the two liquids at the end", a.residualAtVerification + " (after 2 Newton iterations)", `${b.residualAfterNewton} (after ${b.newton} Newton iterations; ${b.residualAtSimplexStop} where the simplex stopped)`],
    ["G of the split over RT", a.gSplit, b.gSplit],
    ["whole run, mean of ten (s)", a.wallSeconds, b.wallSeconds],
  ];
  return (
    <Box data-flash-routes="" style={{ overflowX: "auto" }}>
      <OriginMark of="engine" run={{ mode: "recorded", case: FLASH_ROUTES.case, commit: FLASH_ROUTES.commit }}
        note="the logs of choupoSolve on vlle01_waterButanol as shipped and with the line model gibbsMinimisation; added to the unit (stored; the props case of the figures above cannot carry the word); the run time is the whole process, mostly the reading of the catalogue" />
      <table style={{ borderCollapse: "collapse", fontSize: 13, minWidth: 560 }}>
        <thead><tr>{["", "stability-driven (default)", "minimisation first"].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead>
        <tbody>{rows.map(([k, x, y]) => (
          <tr key={k}><td style={{ ...td, fontWeight: 700 }}>{k}</td><td style={td}>{x}</td><td style={td}>{y}</td></tr>))}</tbody>
      </table>
      {live && (
        <Text size="xs" c="dimmed" mt={4} data-flash-live="">
          Read now from the engine&apos;s run of the default route on this case: {live.probes} probes,
          {" "}{live.substitutionSteps} substitution steps, {live.testNewton} Newton iterations in the test,
          {" "}{live.splitNewton} in the split, residual {live.residualAtVerification}, G/RT = {live.gSplit}.
        </Text>
      )}
    </Box>
  );
}

/** The part "Why this route and not the minimisation", for the end of the flash section. */
export function flashWhyPieces(live: ReturnType<typeof parseStabilityRoute>): Piece[] {
  return [
    { kind: "heading", title: "Why this route and not the minimisation" },
    bench(<P>
      The test of the feed has already done the hard part: it has found a composition below the tangent plane, the
      direction in which a second liquid starts. The minimisation throws that away and searches again, from six places,
      by comparing values of the Gibbs energy. The default route keeps it: from that composition the phase fraction,
      the two compositions and the equal-activity equations follow in a few steps.
    </P>),
    bench(<TwoRoutes />),
    bench(<P>
      Two further reasons are numbers, measured on one case with both routes. Newton&apos;s method on the
      equal-activity equations reaches round-off in two iterations from a good start, since the error is roughly
      squared at each one. A simplex follows no such order: it stops when its values of G agree to a tolerance, after
      hundreds of evaluations, and the activities of the two liquids still differ by a few parts in ten thousand,
      which the Newton then removes. Both routes end at the same split. The start far from the feed keeps either
      out of the trivial pair, where the two liquids are the feed; that reason is shared, not a difference.
    </P>),
    bench(<FlashRoutesTable live={live} />),
    bench(<P>
      What the route can hide: where it finds no pair below the feed&apos;s Gibbs energy, the flash falls back to the
      minimisation and prints a NOTE line, &quot;the route from the incipient phase gave no split (...); falling back
      to the Gibbs minimisation (Nelder-Mead)&quot; (IsothermalFlash.cpp:1146-1149), so the cheaper route never
      replaces the other silently. The line model gibbsMinimisation; selects the minimisation first, for teaching
      and for a comparison like the one above.
    </P>),
  ];
}

// ---------------------------------------------------------------------------
// The tricks nobody mentions
// ---------------------------------------------------------------------------

export interface Trick { name: string; what: string; why: string; hides: string; log: string }

export const TRICKS_THREE_WAYS: readonly Trick[] = [
  { name: "Four starts and no others",
    what: "The substitution starts from each component nearly pure (mole fraction 0.99) and from the feed shifted by 0.05 in mole fraction; a caller may add starts.",
    why: "A search needs places to start from: the pure starts reach the phase rich in each component, the shifted feed a weak instability close to the feed.",
    hides: "A dip whose basin holds none of the starts is not seen, and nothing in the result says that none was looked for there.",
    log: "The probes are counted in the work line \"[stability] second-order tm: N probes, ...\" (text StabilityTest.cpp:809-811, printed at verbosity 3, IsothermalFlash.cpp:1137); the places of the starts are announced in no log line (StabilityTest.cpp:531-549)." },
  { name: "The lowest value over every iterate",
    what: "The test keeps the lowest tm met at any step of any start, not the value where the iteration ends.",
    why: "On a symmetric liquid model the iteration passes near the dip and then drifts to the trivial point y = z, where tm is zero (StabilityTest.cpp:156-161).",
    hides: "The composition returned is where tm was lowest on the way, which need not be a stationary point of tm.",
    log: "\"tm_min = ...  unstable = YES\" in the header of the test (IsothermalFlash.cpp:826-833); whether the point is stationary is announced only by the second-order finish below." },
  { name: "A threshold, not zero",
    what: "The feed is called unstable when the lowest tm is below -1e-3; between -1e-3 and -1e-8, at a composition more than 1e-3 away from the feed, the result is marginal.",
    why: "Near a critical solution point tm is as small as the roundoff of the arithmetic, and a split below that scale is no split the solver can resolve.",
    hides: "A feed with tm between -1e-3 and 0 is called one liquid unless the marginal band catches it.",
    log: "\"unstable = MARGINAL (a split is attempted; it decides)\" (IsothermalFlash.cpp:831-832) and \"a published liquid is marginal: ...\" (IsothermalFlash.cpp:518-525); constants StabilityTest.H:264-275 and the rule StabilityTest.cpp:585-590." },
  { name: "What a substitution counts as converged",
    what: "A start stops after 100 passes or when the sum of the changes of the mole numbers falls below 1e-6 and no stationarity residual |ln Y_i + ln gamma_i - h_i| is above 1e-4.",
    why: "A small step alone is not a flat ground, so the slope at the composition returned is tested as well.",
    hides: "Close to a critical solution point the step and the slope are both small while the minimum is still some way off; the second-order finish closes that distance.",
    log: "The passes appear as \"substitution steps\" in the work line (StabilityTest.cpp:809-811); the call passes 100 and 1e-6 (IsothermalFlash.cpp:820-821; StabilityTest.cpp:235-243)." },
  { name: "Newton with a shifted Hessian",
    what: "The finish takes Newton steps on tm; when the Hessian is not positive definite, a constant is added to its diagonal (raised tenfold from 1e-3) until the step goes down by a set fraction of the predicted fall (1e-4).",
    why: "A pure Newton step on ground that curves downward in some direction can climb; the shifted table is the pretended bowl of the chapter on definiteness.",
    hides: "The step is not the Newton step, but the test of arrival is made with the true Hessian: a stationary point whose own Hessian is not positive definite is reported as a saddle, not as a minimum.",
    log: "The Newton iterations and \"saddles: N\" in the work line (StabilityTest.cpp:809-827); the shift and the decrease rule StabilityTest.cpp:382-416, the arrival test (gradient below 1e-10, then the true Hessian) StabilityTest.cpp:374 and StabilityTest.cpp:373-379." },
  { name: "Start from the lowest point of the walk",
    what: "Each finish starts from the lowest tm the substitution visited, not from its last iterate.",
    why: "The last iterate of a symmetric model is the trivial point y = z, where the gradient is zero and Newton has nothing to improve (StabilityTest.H:92-96).",
    hides: "The finish deepens or adds a minimum near the walk's best point; a dip the walk did not approach stays unseen.",
    log: "\"tm_min X by substitution, Y after the finish\" at the end of the work line (StabilityTest.cpp:826-827)." },
  { name: "Setting aside y = z and the saddles",
    what: "A finish that converges to the feed itself is counted and discarded, and so is a stationary point that is not a minimum.",
    why: "At y = z the distance is zero for every feed: it is a stationary point of no information (StabilityTest.H:97-99).",
    hides: "A run whose every finish is set aside returns only what the substitution found.",
    log: "\"... as y = z: N; saddles: N; not converged: N\" (the count of finishes that ended at y = z) (StabilityTest.cpp:826-827; counted at StabilityTest.cpp:493-494)." },
  { name: "The declared tolerance, and a floor at the feed",
    what: "The certificate proves tm >= -ε, not tm >= 0, with ε declared (1e-4 by default); the threshold on the simplex is -ln(1 + ε), rounded up for a clearing and down for an instability.",
    why: "At the feed tm is exactly zero, so a floor under tm can never be above zero in a box that holds it.",
    hides: "A further liquid with a distance between -ε and 0 is certified stable.",
    log: "\"declared: eps = 0.0001, box budget = 200000\" (StabilityCertificateOp.cpp:97-98) and \"tm >= -1e-04 for every trial composition\" in the verdict (StabilityCertificate.cpp:326-357); the threshold StabilityCertificate.cpp:393-397, the default StabilityCertificate.H:114." },
  { name: "The best scale",
    what: "The engine's distance on mole numbers is minimised over the scale of the trial phase first, which leaves a function of the composition y only.",
    why: "It reduces the search from n unknowns to the n - 1 of the simplex, and the box covers a compact set (StabilityCertificate.H:42-52).",
    hides: "The tm printed with a verdict is the engine's modified distance at that scale, 1 - exp(-tm(y)), not the plain tm of the sections before.",
    log: "Announced in no log line today: the verdict sentence prints the modified value (StabilityCertificate.cpp:326-357)." },
  { name: "Outward rounding and the library assumption",
    what: "Every + - * / is widened one unit in the last place outward, and exp, log and log1p of the C library are assumed accurate to one unit and widened by two.",
    why: "A proof needs numbers that cannot err toward the answer wanted; round-to-nearest errs by at most half a unit, so the widened interval always contains the true value.",
    hides: "The library's accuracy is an assumption, not a proof; a library worse than one unit would void the word proven.",
    log: "Printed with every verdict: \"assumptions of the proof: ...\" (StabilityCertificate.cpp:360-366, printed at StabilityCertificateOp.cpp:100); the rules core/Interval.H:40-45." },
  { name: "Each occurrence taken on its own",
    what: "In the natural extension each component's term is bounded as if its fraction varied independently of the others', as in the product y (1 - y) of the example by hand.",
    why: "It is the only bound that needs no derivative of the model.",
    hides: "The floor is lower than the truth, so boxes are cut that did not need to be, and a ternary can exhaust the budget.",
    log: "Announced in no log line today (StabilityCertificate.cpp:170-183); its cost shows in the box counts." },
  { name: "Two floors, the larger kept",
    what: "A second floor, the mean-value form about the box centre, is bounded as well and the larger of the two is used; a box whose centre is not inside the simplex keeps the first floor alone, and a box that touches a face takes the form in its other coordinates only.",
    why: "Near the feed the first floor stalls (the example by hand); the Theory Guide table measures 1411 boxes by the first floor alone against 57 by both for ethanol and water at 1e-4, and the ternary of this section undecided at the budget by the first floor alone.",
    hides: "A box touching a face gets the weaker partial form, and a box whose dependent fraction reaches zero keeps the first floor alone, so a feed close to a pure component costs more boxes.",
    log: "Announced in no log line today; only the total of boxes is printed (StabilityCertificate.cpp:111-123, the branch to the face form on line 114)." },
  { name: "The largest component made dependent",
    what: "The simplex is searched in n - 1 fractions and the last is 1 minus their sum; when the model's last component is under half of the feed's largest, the largest is made the last, and the exhibited composition is returned in the model's own order.",
    why: "The dependent fraction carries the sum of every edge's width, so a minor one makes the mean-value form pay for all of them; the source records the radius of its gradient term at 1.1 with butanol at 0.008 last and 0.01 with water at 0.97 last.",
    hides: "The boxes are cut in another order than the model's, so a count differs from one taken before the change; the proof is the same, since the order alters no bound's soundness.",
    log: "Announced in no log line today (StabilityCertificate.cpp:264-273); only the total of boxes is printed." },
  { name: "The centred form on a face",
    what: "A box that touches a face y_i = 0 runs the mean-value form in its other free coordinates, about their centres, with the face coordinates left as intervals.",
    why: "On a face ln y_i is minus infinity, so the full form cannot run there; without this form every box on a face fell to the first floor, and the boxes of a liquid with minor components crowd the faces.",
    hides: "The form needs the dependent fraction above zero over the whole box; where it is not, nothing is added and the first floor stands.",
    log: "Announced in no log line today (StabilityCertificate.cpp:140-168); only the total of boxes is printed." },
  { name: "Each term enclosed whole",
    what: "The term y ln y + a y of the first floor is bounded as one convex function of y, with its minimum at exp(-1 - a_lo), instead of the range of y ln y added to the range of a y.",
    why: "Two ranges charge a box twice for the steep slope of y ln y near zero (1.2e-2 on [0, 2e-3]); one function charges it once.",
    hides: "Nothing is hidden: the result is intersected with the older enclosure, so it is never looser.",
    log: "Announced in no log line today (StabilityCertificate.cpp:185-200); its gain shows in the box counts." },
  { name: "The order of the boxes and the budget",
    what: "The first 20000 boxes are taken breadth first, the rest depth first, up to a budget of 200000 boxes; a box under 1e-12 that is still undecided is left unresolved.",
    why: "Breadth first reaches an instability early; depth first keeps the memory bounded; the budget and the width stop a search that could not end.",
    hides: "A run that ends UNDECIDED proves nothing either way, and the order does not change the count of a proven run.",
    log: "\"UNDECIDED: N boxes used (budget B), P pending, U unresolved\" (StabilityCertificate.cpp:326-357; the order StabilityCertificate.cpp:407-408, the width rule StabilityCertificate.cpp:433; options StabilityCertificate.H:114-124)." },
  { name: "UNSTABLE is decided at a centre",
    what: "The verdict is UNSTABLE as soon as the enclosure of tm at the centre of some box lies entirely below the threshold; the centre is returned.",
    why: "One composition below the tangent plane proves that the feed splits.",
    hides: "The composition returned is the first one found and not the deepest; the converged search of the engine finds the lower value.",
    log: "\"exhibited composition: ...\" and \"tm <= ...\" (StabilityCertificateOp.cpp:103-106; StabilityCertificate.cpp:413-422)." },
  { name: "A stop by name",
    what: "A model without an interval enclosure of ln gamma (every model but plain NRTL and UNIQUAC), a feed with a zero mole fraction or an unnormalised feed ends the operation as an error.",
    why: "A made-up verdict would be worse than none.",
    hides: "Nothing is hidden, but the certificate covers two activity models only.",
    log: "\"stabilityCertificate: NOT CERTIFIABLE: <reason>\" with a non-zero exit (StabilityCertificateOp.cpp:88-90; reasons StabilityCertificate.cpp:282-300 and NRTL.cpp:650-655)." },
  { name: "Proven for the model as stored",
    what: "The parameters, the temperature and the feed are taken as the doubles the run holds; the pressure is carried and unused, since an activity model does not depend on it.",
    why: "A proof needs a fixed object to prove about.",
    hides: "The pair parameters carry their own uncertainty, and the surface of the real mixture can differ from the model's.",
    log: "Every verdict ends \"proven for the model and parameters as stored, at (T = ..., P = ...)\" (StabilityCertificate.cpp:326-357)." },
];

/** "The tricks nobody mentions": one row per device. */
export function TricksTable({ rows, id }: { rows: readonly Trick[]; id: string }): JSX.Element {
  const th = { textAlign: "left" as const, padding: "2px 10px 2px 0", borderBottom: `1px solid ${BORDER}`, verticalAlign: "top" as const };
  const td = { padding: "6px 10px 6px 0", verticalAlign: "top" as const, borderBottom: `1px solid ${BORDER}` };
  return (
    <Box style={{ overflowX: "auto" }} data-tricks={id}>
      <table style={{ borderCollapse: "collapse", fontSize: 13, minWidth: 720 }}>
        <thead><tr>{["Device", "In one sentence", "Why it is needed", "What it can hide", "The log line that announces it"].map((h) => (
          <th key={h} style={th}>{h}</th>))}</tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.name}>
            <td style={{ ...td, fontWeight: 700 }}>{r.name}</td><td style={td}>{r.what}</td>
            <td style={td}>{r.why}</td><td style={td}>{r.hides}</td><td style={td}>{r.log}</td>
          </tr>))}</tbody>
      </table>
    </Box>
  );
}

// ---------------------------------------------------------------------------
// The section's pieces
// ---------------------------------------------------------------------------

const bench = (node: ReactNode): Piece => ({ kind: "bench", node });

/** The cases the section runs, as the page's bundled identifiers. */
export const CERT_BINARY_CASE = "props/thermo/stability01_ethanol_water";
export const CERT_TERNARY_CASE = "props/thermo/stability02_water_ethanol_benzene";
export const CERT_DECANTER_CASE = "steady/flash/vlle08_ll_local_minimum_witness";

/** The pieces of the section, in the reading order: the plain words with their pictures; (the
 *  caller puts the relation, step 7, here); the work by hand; (the questions); the engine's run;
 *  the tricks. */
export function certificatePieces(runs: CertificateRuns): {
  plain: Piece[]; byHand: Piece[]; engine: Piece[]; tricks: Piece[];
} {
  return {
    plain: [
      bench(<FourSentences id="three-ways-top" lines={BOX_THREE_WAYS} />),
      { kind: "heading", title: "In plain words: a field with a hole" },
      bench(<P>
        A field is to be searched for a hole. One way is to walk it from a few gates, one path from each, the eyes
        on the ground. A hole on a path is found. If none is found, only the strips that were walked are known to be
        free of holes, and a hole between two paths remains possible. That is the stability test of the engine: it
        walks from a few starting compositions and reports the lowest ground it met. Finding a hole proves that the
        field has one. Finding none proves nothing about the rest.
      </P>),
      bench(<FieldAndGates />),
      bench(<P>
        A second way covers the whole field with squares. For each square a calculation gives a floor: a level
        that the ground inside the square cannot go below, however deep a hole might be. If the floor is above the
        water line, the square is cleared, and no hole can be inside it. If the floor is below the line, the square
        cannot be cleared yet, and it is cut into smaller squares, whose floors lie closer to the true ground. When
        every square is cleared, the field holds no hole, and that is a proof, not a search. If the centre of some
        square is itself below the line, that spot is a hole, and it is shown. The squares are the boxes of the
        composition simplex, the ground is the tangent-plane distance tm, and the water line is −ln(1 + ε).
      </P>),
      bench(<BoxesOfABinary />),
      bench(<P>
        Between the two sits a refinement of the walk. The walker&apos;s steps shorten as the ground flattens, and a
        walk that stops when the steps are short may stop on a slope and not at the bottom of the dip. The
        second-order finish goes on with the curvature of the ground until it is flat underfoot, and then looks
        round: a bottom has ground rising in every direction, a mountain pass has not. A dip found this way is a true
        bottom, and its depth is read exactly. It is still a walk, and the dips that no walk reaches stay unseen.
      </P>),
      bench(<ThreeVerdicts />),
    ],
    byHand: [bench(<CertificateByHand />)],
    engine: [
      { kind: "heading", title: "The engine's run" },
      bench(<CertificateEngineExample runs={runs} />),
    ],
    tricks: [
      bench(<FourSentences id="three-ways-end" lines={BOX_THREE_WAYS} />),
      { kind: "heading", title: "The tricks nobody mentions: the search, the finish and the proof" },
      bench(<P>
        The three judgements are not the textbook formulas alone. The table names each device the methods add, with its
        reason, what it can hide and the log line that announces it, or the statement that none does.
      </P>),
      bench(<TricksTable id="three-ways" rows={TRICKS_THREE_WAYS} />),
    ],
  };
}
