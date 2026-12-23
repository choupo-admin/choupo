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
  LimitingReactantTool -- the limiting reactant and the feed ratio in a
  recycle loop, as a handbook chapter (registry id `limiting-reactant`;
  C535, docs/design/c535-handbook-chapter.md; DEV.md 4c, C30).

  THE CHAPTER'S ONE PIECE OF ARITHMETIC is the closed form of step 3, in
  `purgeLoop` below: a reactor converting X of A, a perfect product
  separation, and a purge taking a fraction p of the unreacted gas in the
  loop's own proportion.  It runs no engine.  The engine's version of the
  loop, with a SELECTIVE loss, is the green ammonia case of step 4; its
  numbers are a RECORDED run (the case's committed golden and the exact-3
  run of 2026-11-23), never recomputed here.  Every example says which of
  its numbers are the engine's and which are this chapter's arithmetic.
\*---------------------------------------------------------------------------*/

import React, { useState } from "react";

import { Alert, Badge, Box, Group, Stack, Text, Title } from "@mantine/core";

import { KnobSlider, PanelNote } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  LIMITING_LIMITS, LIMITING_OPENING, LIMITING_QUIZ, LIMITING_STEPS,
} from "./limitingReactantLesson.js";
import { OriginMark, type EngineRun } from "./origin.js";

/** The purge loop of step 3, per unit fresh feed of A.  Returns null when no
 *  steady state exists at this conversion (the fresh feed is so short of B
 *  that the reactor would need more B than reaches it). */
export interface PurgeLoopResult {
  /** D = X + p (1 - X): the fraction of the A entering that leaves per pass. */
  D: number;
  /** Reactor-inlet ratio B/A. */
  rIn: number;
  /** A entering the reactor per unit fresh A (= 1/D). */
  aInPerFresh: number;
  /** B recirculated per B consumed (step 6's rho_B). */
  rhoB: number;
  /** Fraction of the fresh B lost in the purge. */
  bLostFraction: number;
  /** Extent of reaction per unit fresh A (step 2's xi). */
  xi: number;
  /** A purged per unit fresh A (step 2's L_A). */
  lossA: number;
  /** B purged per unit fresh A (step 2's L_B). */
  lossB: number;
}

export function purgeLoop(nu: number, eps: number, X: number, p: number):
  PurgeLoopResult | null {
  if (!(nu > 0) || !(X > 0) || X > 1 || !(p > 0) || p > 1) return null;
  const D = X + p * (1 - X);
  //  Step 3's bound: the B left after the reactor cannot be negative.
  if (eps < -(p * (1 - X)) / D - 1e-15) return null;
  const rIn = nu * (1 + (eps * D) / p);
  const aIn = 1 / D;
  const bIn = rIn * aIn;                 // per unit fresh A
  const bConsumed = nu * X * aIn;
  const bLeft = bIn - bConsumed;
  const rhoB = bLeft / bConsumed;
  const bFresh = nu * (1 + eps);
  const bLostFraction = (p * bLeft) / bFresh;
  return { D, rIn, aInPerFresh: aIn, rhoB, bLostFraction,
    xi: X * aIn, lossA: p * (1 - X) * aIn, lossB: p * bLeft };
}

/** The bound of step 3: the smallest eps that admits a steady state. */
export function epsilonBound(X: number, p: number): number {
  return -(p * (1 - X)) / (X + p * (1 - X));
}

/** The purge slider is logarithmic: a purge is kept SMALL, and the effect the
 *  chapter is about lives between 0.1 % and a few per cent. */
export function purgeFromSlider(s: number): number {
  return Math.pow(10, s);
}

/** The ammonia point of step 4 (tutorials/plant/ammoniaPEQ_baseCase): the
 *  recorded run.  `rInCase` and `X` are the committed golden's (the test
 *  reads them from `expected`); `rInExact3` is the exact 3 : 1 run of
 *  2026-11-23.  `p` and `eps` are the step's own inputs to the closed form. */
export const AMMONIA = {
  case: "plant/ammoniaPEQ_baseCase", commit: "dbca7cc1e7",
  nu: 3, X: 0.336, p: 0.002, eps: 1e-4, rInCase: 3.579, rInExact3: 3.522,
} as const;

const RECORDED: EngineRun = { mode: "recorded", case: AMMONIA.case, commit: AMMONIA.commit };

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

function fmt(v: number, d: number): string {
  return Number.isFinite(v) ? v.toFixed(d) : "—";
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

/** r_in against eps (ppm) for three purge fractions, the one set and a third
 *  and three times it; the marker is the point set.  Curves start at their
 *  own bound of step 3 and are clipped at twice the stoichiometric ratio. */
function RatioFigure({ nu, X, p, epsPpm }: { nu: number; X: number; p: number; epsPpm: number }): JSX.Element {
  const W = 520, H = 250, L = 46, R = 12, T = 12, B = 34;
  const xmin = -2000, xmax = 2000, ymin = 0, ymax = 2 * nu;
  const sx = (e: number) => L + ((e - xmin) / (xmax - xmin)) * (W - L - R);
  const sy = (r: number) => T + (1 - (r - ymin) / (ymax - ymin)) * (H - T - B);
  const purges = [p / 3, p, Math.min(3 * p, 0.9)];
  const dash = ["4 3", "", "1 3"];
  const paths = purges.map((pp) => {
    const segs: string[] = [];
    let pen = false;
    for (let e = xmin; e <= xmax; e += 20) {
      const r = purgeLoop(nu, e * 1e-6, X, pp);
      if (r === null || r.rIn > ymax || r.rIn < ymin) { pen = false; continue; }
      segs.push(`${pen ? "L" : "M"}${sx(e).toFixed(1)},${sy(r.rIn).toFixed(1)}`);
      pen = true;
    }
    return segs.join(" ");
  });
  const here = purgeLoop(nu, epsPpm * 1e-6, X, p);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" data-ratio-figure=""
      aria-label="Reactor-inlet ratio against the relative excess of B in the fresh feed, for three purge fractions"
      style={{ maxWidth: W, display: "block" }}>
      <line x1={L} y1={sy(nu)} x2={W - R} y2={sy(nu)} stroke="var(--mantine-color-dimmed)" strokeWidth={0.6} strokeDasharray="2 3" />
      <line x1={sx(0)} y1={T} x2={sx(0)} y2={H - B} stroke="var(--mantine-color-dimmed)" strokeWidth={0.6} strokeDasharray="2 3" />
      <rect x={L} y={T} width={W - L - R} height={H - T - B} fill="none" stroke="var(--mantine-color-default-border)" />
      {paths.map((d, i) => (
        <path key={i} d={d} fill="none" stroke="var(--mantine-color-blue-6)" strokeWidth={i === 1 ? 2 : 1.3}
          strokeDasharray={dash[i]} />
      ))}
      {here !== null && (
        <circle cx={sx(epsPpm)} cy={sy(here.rIn)} r={4.5} fill="var(--mantine-color-orange-6)" data-ratio-marker="" />
      )}
      {[-2000, -1000, 0, 1000, 2000].map((e) => (
        <text key={e} x={sx(e)} y={H - B + 14} fontSize={10} textAnchor="middle" fill="var(--mantine-color-dimmed)">{e}</text>
      ))}
      {[0, nu, 2 * nu].map((r) => (
        <text key={r} x={L - 6} y={sy(r) + 3} fontSize={10} textAnchor="end" fill="var(--mantine-color-dimmed)">{r}</text>
      ))}
      <text x={(L + W - R) / 2} y={H - 6} fontSize={11} textAnchor="middle" fill="var(--mantine-color-dimmed)">
        relative excess of B in the fresh feed, ε [ppm]
      </text>
      <text x={12} y={(T + H - B) / 2} fontSize={11} textAnchor="middle" fill="var(--mantine-color-dimmed)"
        transform={`rotate(-90 12 ${(T + H - B) / 2})`}>r_in</text>
      <text x={L + 6} y={T + 12} fontSize={10} textAnchor="start" fill="var(--mantine-color-dimmed)">
        dotted: p × 3, solid: p, dashed: p ÷ 3
      </text>
    </svg>
  );
}

export function LimitingReactantTool(): JSX.Element {
  const nu = 3;                            // N2 + 3 H2 -> 2 NH3, A = N2
  const [X, setX] = useState<number>(AMMONIA.X);
  const [logP, setLogP] = useState(-2.699);   // p = 0.2 % (all the nitrogen the loop loses)
  const [epsPpm, setEpsPpm] = useState(100);   // parts per million
  const p = purgeFromSlider(logP);
  const eps = epsPpm * 1e-6;
  const r = purgeLoop(nu, eps, X, p);
  const bound = epsilonBound(X, p);

  // ---- the figure and its controls: drawn at once ------------------------------
  const figureBench = (
    <Box p="xs" style={CARD} data-figure="">
      <Box style={{ display: "grid", gap: 14, gridTemplateColumns: "minmax(200px, 260px) 1fr" }}>
        <Stack gap={8}>
          <OriginMark of="assumption" set={["per-pass conversion, purge fraction and fresh-feed excess"]} />
          <KnobSlider
            knob={{ id: "X", label: "per-pass conversion of A, \\(X\\)",
              min: 0.05, max: 0.95, step: 0.005, unit: "",
              why: "Fraction of the A entering the reactor that reacts on one pass." }}
            value={X} onChange={setX} showWhy />
          <KnobSlider
            knob={{ id: "logp", label: "purge fraction, \\(\\log_{10} p\\)",
              min: -4, max: -0.7, step: 0.05, unit: "",
              why: "Fraction of the unreacted gas discarded before the rest is recycled; "
                + "logarithmic, because a purge is kept small." }}
            value={logP} onChange={setLogP} showWhy />
          <KnobSlider
            knob={{ id: "eps", label: "fresh-feed excess of B, \\(\\varepsilon\\) [ppm]",
              min: -2000, max: 2000, step: 10, unit: "",
              why: "Departure of the fresh feed from the stoichiometric ratio, in parts per million; "
                + "the argon of the ammonia case's nitrogen puts it near +100." }}
            value={epsPpm} onChange={setEpsPpm} showWhy />
          <PanelNote>
            Evaluated in this browser from the closed form of step 3, with the ammonia stoichiometry
            (A = N₂, B = H₂, ν = 3).  The selective loss of step 4 is outside it.
          </PanelNote>
        </Stack>
        <Box style={{ minWidth: 0 }}>
          <OriginMark of="page" note="the closed form of step 3 evaluated in this browser; no engine run" />
          <Group gap="xs" wrap="wrap" mb={8}>
            <Badge variant="light" color="gray" tt="none">p = {fmt(p * 100, 3)} %</Badge>
            <Badge variant="light" color="gray" tt="none">r_f = {fmt(nu * (1 + eps), 5)}</Badge>
          </Group>
          <RatioFigure nu={nu} X={X} p={p} epsPpm={epsPpm} />
          {r === null ? (
            <Alert color="red" variant="light" mt={8} title="Steady state excluded at this conversion">
              With this purge the reactor would consume more B than reaches it, and A accumulates pass after pass.
              A steady state requires ε ≥ {fmt(bound * 1e6, 0)} ppm (step 3); the controls set {epsPpm} ppm.
            </Alert>
          ) : (
            <Stack gap={4} mt={8}>
              <Text size="sm">
                Reactor-inlet ratio r<sub>in</sub> = <b>{fmt(r.rIn, 4)}</b> against a stoichiometric {nu}; A reaches
                the reactor at <b>{fmt(r.aInPerFresh, 2)}</b> times the fresh feed of A (D = {fmt(r.D, 4)}).
              </Text>
              <Text size="sm">
                Recirculation ratio of B, ρ<sub>B</sub> = <b>{fmt(r.rhoB, 2)}</b>; fresh B discarded in the
                purge: <b>{fmt(r.bLostFraction * 100, 3)} %</b>.
              </Text>
            </Stack>
          )}
        </Box>
      </Box>
    </Box>
  );

  // ---- Example 1: the plant balance at the ammonia point (page arithmetic) ----
  const a = purgeLoop(AMMONIA.nu, AMMONIA.eps, AMMONIA.X, AMMONIA.p)!;
  const rf = AMMONIA.nu * (1 + AMMONIA.eps);
  const exampleBalance = (
    <Example n={1} title="Plant balance of the loop at the ammonia point">
      <OriginMark of={["page", "assumption"]}
        arithmetic="per unit fresh A: A entering the reactor = 1/D; ξ = X/D; L_A = p(1 − X)/D; L_B = p × (B entering − ν X/D); r_f = ν(1 + ε)"
        assumed="X = 0.336, p = 0.2 %, ε = 100 ppm, ν = 3 (the inputs of step 4's closed form)" />
      <Text size="sm" data-example-balance="">
        With X = {AMMONIA.X}, p = {AMMONIA.p * 100} % and ε = {AMMONIA.eps * 1e6} ppm, the fresh ratio is
        r<sub>f</sub> = 3 × (1 + {AMMONIA.eps}) = {fmt(rf, 4)}.  Per unit of fresh A, D = {fmt(a.D, 5)}, so
        {" "}{fmt(a.aInPerFresh, 3)} units of A enter the reactor, of which {fmt(a.xi, 5)} react (ξ) and
        {" "}{fmt(a.lossA, 5)} are purged (L<sub>A</sub>); ξ + L<sub>A</sub> = {fmt(a.xi + a.lossA, 5)}, the fresh feed
        of A.  The purge takes L<sub>B</sub> = {fmt(a.lossB, 5)} of B, and ν ξ + L<sub>B</sub> = {fmt(AMMONIA.nu * a.xi + a.lossB, 5)}{" "}
        = {fmt(AMMONIA.nu * (1 + AMMONIA.eps), 5)} = ν (1 + ε): the balance of step 2 closes.
      </Text>
    </Example>
  );

  // ---- Example 2: the loop's inlet ratio and the amplification (page arithmetic)
  const dClosed = a.rIn - AMMONIA.nu;
  const exampleLoop = (
    <Example n={2} title="Inlet ratio of the loop at the ammonia point">
      <OriginMark of={["page", "assumption"]}
        arithmetic="r_in = ν (1 + ε D / p); the shift is r_in − ν; the amplification is the shift divided by the shift ν ε of the fresh ratio"
        assumed="X = 0.336, p = 0.2 %, ε = 100 ppm, ν = 3" />
      <Text size="sm" data-example-loop="">
        D = {fmt(a.D, 5)}, so ε D / p = {fmt(AMMONIA.eps * a.D / AMMONIA.p, 5)} and r<sub>in</sub> = 3 × (1 +
        {" "}{fmt(AMMONIA.eps * a.D / AMMONIA.p, 5)}) = {fmt(a.rIn, 4)}: a shift of {fmt(dClosed, 4)} above 3.
        The fresh ratio moved by ν ε = {fmt(AMMONIA.nu * AMMONIA.eps, 4)}, so the loop multiplies the error by
        {" "}{fmt(dClosed / (AMMONIA.nu * AMMONIA.eps), 0)}, which is D / p.  The steady-state bound is
        ε ≥ {fmt(epsilonBound(AMMONIA.X, AMMONIA.p) * 1e6, 0)} ppm.
      </Text>
    </Example>
  );

  // ---- Example 3: the measured loop (RECORDED), against the closed form --------
  const shiftCase = AMMONIA.rInCase - AMMONIA.rInExact3;
  const exampleMeasured = (
    <Example n={3} title="Inlet ratio of the ammonia converter: the engine against the closed form">
      <OriginMark of="engine" run={RECORDED}
        note="the inlet ratios 3.522 (fresh feed exactly 3 : 1) and 3.579 (the case as shipped), the per-pass conversion 0.336" />
      <OriginMark of="page" arithmetic="shift = r_in(case) − r_in(exact 3 : 1); selective part = r_in(exact 3 : 1) − 3; the closed form's shift is Example 2's"
        note="the differences are this chapter's arithmetic on the recorded values" />
      <Text size="sm" data-example-measured="">
        With a fresh feed of exactly 3 : 1 the converter inlet is {AMMONIA.rInExact3}: the selective loss alone raises
        it by {fmt(AMMONIA.rInExact3 - AMMONIA.nu, 3)}.  The case as shipped, with ε = {AMMONIA.eps * 1e6} ppm of
        its nitrogen replaced by argon, reaches {AMMONIA.rInCase}, a further shift of {fmt(shiftCase, 3)}.  The closed form of
        Example 2 gives {fmt(dClosed, 3)} for that shift; the engine's value is {fmt(shiftCase / dClosed, 2)} times
        larger; the closed form carries the losses as the single fraction p and the
        three beds as the single conversion X.
      </Text>
    </Example>
  );

  // ---- Example 4: the recirculation ratio at the measured point ----------------
  const rho = AMMONIA.rInCase / (AMMONIA.nu * AMMONIA.X) - 1;
  const rho3 = AMMONIA.nu / (AMMONIA.nu * AMMONIA.X) - 1;
  const exampleRho = (
    <Example n={4} title="Recirculation ratio of hydrogen in the ammonia loop">
      <OriginMark of="engine" run={RECORDED} note="the inlet ratio 3.579 and the per-pass conversion 0.336" />
      <OriginMark of="page" arithmetic="ρ_B = r_in / (ν X) − 1"
        note="evaluated on this chapter's page from the recorded values" />
      <Text size="sm" data-example-rho="">
        ρ<sub>B</sub> = {AMMONIA.rInCase} / (3 × {AMMONIA.X}) − 1 = {fmt(rho, 2)}: for every mole of hydrogen that
        becomes ammonia, {fmt(rho, 1)} more go round the loop and through the recycle compressor.  At an inlet
        ratio of exactly 3 the same conversion gives ρ<sub>B</sub> = {fmt(rho3, 2)}.
      </Text>
    </Example>
  );

  // ---- the sources of step 5 (REFERENCE) ---------------------------------------
  const sources = (
    <Box p="xs" style={CARD} data-sources="">
      <OriginMark of="reference"
        note="US 2,734,906 (Allied Chemical & Dye, 1956) and EP 0 873 291 B1 (2002), read on 2026-10-02; Douglas (1988) named as the framework and not read back" />
      <Text size="sm" mt={4}>
        The two quotations of this step are the patents' own words; the order of the four reasons is the chapter's.
      </Text>
    </Box>
  );

  // ---- the chapter: one section per quantity, titled by it ---------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: LIMITING_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "ratios", title: LIMITING_STEPS[0]!.title, pieces: [bench(figureBench), { kind: "step", n: 1 }] },
    section("plant-balance", 2, bench(exampleBalance)),
    section("loop-with-purge", 3, bench(exampleLoop)),
    section("selective-loss", 4, bench(exampleMeasured)),
    section("limiting-reactant", 5, bench(sources)),
    section("recirculation", 6, bench(exampleRho)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Limiting reactant and feed ratio in a recycle loop",
    question: LIMITING_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          At X = {fmt(X, 3)}, p = {fmt(p * 100, 3)} % and ε = {epsPpm} ppm the closed form gives{" "}
          {r === null ? "no steady state" : <>r<sub>in</sub> = {fmt(r.rIn, 4)}</>}.
        </Text>
        <OriginMark of={["page", "assumption"]} set={["per-pass conversion, purge fraction and fresh-feed excess"]} />
      </Group>
    ),
    steps: LIMITING_STEPS, quiz: LIMITING_QUIZ, limits: LIMITING_LIMITS,
    blocks,
  };
  return <LessonDocument tool="limiting-reactant" doc={doc} />;
}

export default LimitingReactantTool;
