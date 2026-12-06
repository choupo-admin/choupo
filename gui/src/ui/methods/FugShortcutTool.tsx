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
  FugShortcutTool (EduTools): the chapter "Shortcut design of a distillation
  column" (C535, docs/design/c535-handbook-chapter.md), a handbook chapter
  with a live engine.

  THE FIGURE, on the first screen: N against R for the chapter case.
    * Fenske's N_min, the horizontal asymptote (total reflux);
    * Underwood's R_min, the vertical asymptote (minimum reflux);
    * the Gilliland curve between them, one engine run per point;
    * the stage-by-stage column's answer to the same specification.

  THE FIGURE CARRIES NO PHYSICS OF THIS FILE.  Every point on both curves is a
  separate in-browser engine run: the Gilliland curve is `choupoSolve` on
  `shortcut01_benzene_toluene` with `refluxFactor` written into its dict, and
  the stage-by-stage ladder is `choupoSolve` on `column02_simultaneous` with
  `nStages` written into its dict.  Fenske, Underwood's theta, the Molokanov
  form of Gilliland and Kirkbride are evaluated in
  `src/unitOperations/distillation/ShortcutColumn.cpp`.  The comparability
  protocol (what is tied so that the two columns answer one question) is
  written out in `case/fugShortcut.ts`.

  THE WORKED EXAMPLES repeat one relation each on the engine's published
  numbers (the functions under "The page's arithmetic") and print the
  substitution beside the engine's own result; each carries the origin marks
  of both.  Nothing they compute reaches the figure or another run.

  THE ENGINE'S RECORD OF THE APPROXIMATION is drawn as published: every
  shortcut run emits a `declaredApproximation` divergence (ShortcutColumn.cpp,
  contract in docs/design/problem-divergence-contract.md), and the section on
  the relative volatility renders that record.

  THE CHAPTER IS DATA in `fugLesson.ts` (FUG_OPENING, FUG_STEPS, FUG_LIMITS,
  FUG_QUIZ), drawn by lessonDocument.tsx in its handbook form: the opening
  paragraph, the figure and its controls, one section per quantity or method
  with its worked examples, the problems, the limits and sources.  The text is
  on screen whether or not the engine has answered.

  Theory: \label{ch:fug} in docs/theoryGuide.tex.
\*---------------------------------------------------------------------------*/

import { Suspense, lazy, useMemo, useState, type ComponentProps, type ReactNode } from "react";
import {
  Alert, Badge, Box, Group, Loader, LoadingOverlay, Stack,
  Switch, Table, Text, Title, Tooltip,
} from "@mantine/core";

import {
  KnobField, KnobNumber, KnobSlider, PanelNote,
  type PanelKnob,
} from "./knobPanel.js";
import { FUG_LIMITS, FUG_OPENING, FUG_QUIZ, FUG_STEPS } from "./fugLesson.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { useEngineSeries } from "../../case/engineSeries.js";
import {
  FUG_KNOB_DEFAULTS, FUG_RIGOROUS_WITNESS, FUG_SHORTCUT_WITNESS,
  kirkbrideFraction, ladderCrossing, ladderRungs, readShortcutAnswer, readShortcutExtras,
  rigorousSeries, shortcutDivergences, shortcutSeries, stageWindow,
  type Crossing, type FugKnobValues, type LadderRung, type ShortcutAnswer, type ShortcutExtras,
} from "../../case/fugShortcut.js";
import { OriginMark, type EngineRun } from "./origin.js";

// ---- Knob descriptors -------------------------------------------------------

const RECOVERY_KNOB: PanelKnob = {
  id: "recoveryLK",
  label: "Light-key recovery to the distillate",
  min: 0.9, max: 0.999, step: 0.005,
  why: "The separation specified for both columns. The heavy-key recovery is "
    + "tied to it (r_HK = 1 - r_LK): on the equimolar feed the distillate is "
    + "then half the feed, the flow the stage-by-stage column declares, and "
    + "the light-key mole fraction of the distillate equals the recovery.",
};

const REFLUX_KNOB: PanelKnob = {
  id: "refluxFactor",
  label: "Operating reflux, R / R_min",
  min: 1.02, max: 8, step: 0.02,
  why: "The operating reflux ratio as a multiple of the Underwood minimum. "
    + "Towards 1 the stage count grows without bound; at large values it "
    + "tends to the Fenske minimum.",
};

// ---- Lazy plot panes --------------------------------------------------------
// plotly.js touches `self` at module load and dies under node, so both panes
// are deferred: the module top level stays importable by the test runner.

interface FugCurvePoint { R: number; N: number; }

const StagesVsRefluxPlot = lazy(async () => {
  const { Plot, PLOT_CONFIG, PLOT_COLORS, darkLayout } =
    await import("../plotting/plotly.js");
  type PlotData = ComponentProps<typeof Plot>["data"];

  /*  `basis` carries the two ASYMPTOTES, and it is deliberately a different
      prop from `operating`.  N_min, R_min, theta and alpha do not depend on
      the reflux -- every point of the series publishes the same four -- so the
      asymptotes can be drawn from the first answered point.  The operating
      STAR cannot: it is one specific reflux, and while the series is still
      running the nearest answered point is not it.  A star drawn on a
      provisional point is a wrong number under a right caption, so it is
      simply absent until its own run lands.  */
  function CurvePlot({ curve, basis, operating, rigorousN }: {
    curve: FugCurvePoint[];
    basis: ShortcutAnswer;
    operating: ShortcutAnswer | null;
    rigorousN: number | null;
  }) {
    const xs = curve.map((p) => p.R);
    const ys = curve.map((p) => p.N);
    const xMax = Math.max(basis.Rmin, ...(xs.length ? xs : [basis.Rmin])) * 1.05;
    const yMax = Math.max(basis.Nmin, ...(ys.length ? ys : [basis.Nmin]),
      rigorousN ?? 0) * 1.15;

    const traces: object[] = [
      // GILLILAND: one engine run per point.
      {
        type: "scatter" as const, mode: "lines+markers" as const,
        name: "Gilliland  N(R)  — one engine run per point",
        x: xs, y: ys,
        line: { color: PLOT_COLORS.accent, width: 2.5 },
        marker: { color: PLOT_COLORS.accent, size: 6 },
        hovertemplate: "R = %{x:.3f}<br>N = %{y:.2f}<extra>Gilliland</extra>",
      },
      // FENSKE: the horizontal asymptote (total reflux).
      {
        type: "scatter" as const, mode: "lines" as const,
        name: `Fenske  N_min = ${basis.Nmin.toFixed(2)}  (total reflux)`,
        x: [0, xMax], y: [basis.Nmin, basis.Nmin],
        line: { color: PLOT_COLORS.warm, width: 1.5, dash: "dash" as const },
        hovertemplate: "N_min = %{y:.3f}<extra>Fenske</extra>",
      },
      // UNDERWOOD: the vertical asymptote (minimum reflux).
      {
        type: "scatter" as const, mode: "lines" as const,
        name: `Underwood  R_min = ${basis.Rmin.toFixed(3)}  (infinite stages)`,
        x: [basis.Rmin, basis.Rmin], y: [0, yMax],
        line: { color: PLOT_COLORS.warm2, width: 1.5, dash: "dash" as const },
        hovertemplate: "R_min = %{x:.4f}<extra>Underwood</extra>",
      },
    ];

    // The operating point, only once its own run has landed.
    if (operating) {
      traces.push({
        type: "scatter" as const, mode: "markers" as const,
        name: `shortcut column · N = ${operating.N.toFixed(2)} at R = ${operating.R.toFixed(3)}`,
        x: [operating.R], y: [operating.N],
        marker: { color: PLOT_COLORS.accent, size: 15, symbol: "star" as const },
        hovertemplate: "R = %{x:.4f}<br>N = %{y:.3f}<extra>FUG at the operating reflux</extra>",
      });
    }

    if (rigorousN != null && operating) {
      // The rigorous answer to the SAME question, at the SAME reflux.
      traces.push({
        type: "scatter" as const, mode: "lines" as const,
        x: [operating.R, operating.R], y: [operating.N, rigorousN],
        line: { color: PLOT_COLORS.series[4], width: 2, dash: "dot" as const },
        showlegend: false, hoverinfo: "skip" as const,
      });
      traces.push({
        type: "scatter" as const, mode: "markers" as const,
        name: `stage-by-stage column · ${rigorousN} stages for the same products`,
        x: [operating.R], y: [rigorousN],
        marker: {
          color: PLOT_COLORS.series[4], size: 15,
          symbol: "diamond" as const,
        },
        hovertemplate: "R = %{x:.4f}<br>stages = %{y}"
          + "<extra>simultaneous MESH column</extra>",
      });
    }

    return (
      <Plot
        data={traces as PlotData}
        layout={{
          ...darkLayout,
          title: {
            text: "Equilibrium stages against reflux ratio",
            font: { ...darkLayout.font, size: 14 },
          },
          xaxis: {
            ...darkLayout.xaxis,
            title: { text: "R  (operating reflux ratio, L/D)" },
            range: [0, xMax],
          },
          yaxis: {
            ...darkLayout.yaxis,
            title: { text: "N  (equilibrium stages)" },
            range: [0, yMax],
          },
          legend: {
            ...darkLayout.legend, x: 0.98, y: 0.98, xanchor: "right" as const,
          },
        }}
        config={PLOT_CONFIG}
        style={{ width: "100%", height: "100%" }}
        useResizeHandler
      />
    );
  }
  return { default: CurvePlot };
});

const RigorousLadderPlot = lazy(async () => {
  const { Plot, PLOT_CONFIG, PLOT_COLORS, darkLayout } =
    await import("../plotting/plotly.js");
  type PlotData = ComponentProps<typeof Plot>["data"];

  function LadderPlot({ rungs, target, shortcutStages, crossing }: {
    rungs: LadderRung[];
    target: number;
    shortcutStages: number;
    crossing: Crossing;
  }) {
    const xs = rungs.map((r) => r.nStages);
    const xLo = Math.min(shortcutStages, ...(xs.length ? xs : [shortcutStages]));
    const xHi = Math.max(shortcutStages, ...(xs.length ? xs : [shortcutStages]));

    const traces: object[] = [
      {
        type: "scatter" as const, mode: "lines+markers" as const,
        name: "stage-by-stage column · x_D (benzene), one engine run per stage count",
        x: xs, y: rungs.map((r) => r.xD_LK),
        line: { color: PLOT_COLORS.series[4], width: 2.5 },
        marker: { color: PLOT_COLORS.series[4], size: 7 },
        hovertemplate: "N = %{x}<br>x_D = %{y:.5f}<extra>distillate</extra>",
      },
      {
        type: "scatter" as const, mode: "lines+markers" as const,
        name: "stage-by-stage column · x_B (toluene)",
        x: xs, y: rungs.map((r) => r.xB_HK),
        line: { color: PLOT_COLORS.accent2, width: 1.5, dash: "dot" as const },
        marker: { color: PLOT_COLORS.accent2, size: 5 },
        hovertemplate: "N = %{x}<br>x_B = %{y:.5f}<extra>bottoms</extra>",
      },
      {
        type: "scatter" as const, mode: "lines" as const,
        name: `specified x_D (benzene) · ${target.toFixed(4)}`,
        x: [xLo - 1, xHi + 1], y: [target, target],
        line: { color: PLOT_COLORS.warm, width: 1.5, dash: "dash" as const },
        hovertemplate: "target = %{y:.5f}<extra></extra>",
      },
    ];

    const shapes: object[] = [{
      type: "line" as const, yref: "paper" as const,
      x0: shortcutStages, x1: shortcutStages, y0: 0, y1: 1,
      line: { color: PLOT_COLORS.accent, width: 2, dash: "dash" as const },
    }];
    const annotations: object[] = [{
      x: shortcutStages, yref: "paper" as const, y: 1.02,
      text: `shortcut: ${shortcutStages}`, showarrow: false,
      font: { ...darkLayout.font, color: PLOT_COLORS.accent, size: 11 },
    }];
    if (crossing.nStages != null) {
      shapes.push({
        type: "line" as const, yref: "paper" as const,
        x0: crossing.nStages, x1: crossing.nStages, y0: 0, y1: 1,
        line: { color: PLOT_COLORS.series[4], width: 2 },
      });
      annotations.push({
        x: crossing.nStages, yref: "paper" as const, y: 1.08,
        text: `stage by stage: ${crossing.nStages}`, showarrow: false,
        font: { ...darkLayout.font, color: PLOT_COLORS.series[4], size: 11 },
      });
    }

    return (
      <Plot
        data={traces as PlotData}
        layout={{
          ...darkLayout,
          margin: { ...darkLayout.margin, t: 60 },
          title: {
            text: "Product mole fractions of the stage-by-stage column against its number of stages",
            font: { ...darkLayout.font, size: 14 },
          },
          xaxis: {
            ...darkLayout.xaxis,
            title: { text: "number of equilibrium stages (stage-by-stage column)" }, dtick: 2,
          },
          yaxis: {
            ...darkLayout.yaxis,
            title: { text: "product mole fraction of the key" },
          },
          legend: {
            ...darkLayout.legend, x: 0.98, y: 0.02,
            xanchor: "right" as const, yanchor: "bottom" as const,
          },
          shapes, annotations,
        }}
        config={PLOT_CONFIG}
        style={{ width: "100%", height: "100%" }}
        useResizeHandler
      />
    );
  }
  return { default: LadderPlot };
});

// ---- The page's arithmetic ---------------------------------------------------
//  Each function below repeats ONE relation of ShortcutColumn.cpp on the
//  engine's own published numbers, so that a worked example can set the
//  substitution beside the engine's result.  None of them feeds a plot, a
//  control or another run: the figure and the chips are the engine's alone.

/** The feed of the chapter case, as its `0/feed` declares it: equimolar, and
 *  below its bubble point at the declared temperature (so the engine resolves
 *  a vapour fraction of 0 and takes q = 1). */
const FEED = { F_kmol_h: 100, zLK: 0.5, zHK: 0.5, q: 1 } as const;

/** Separation factor from the two recoveries (both to the distillate). */
const separationFactor = (rLK: number, rHK: number): number =>
  (rLK / (1 - rLK)) * ((1 - rHK) / rHK);
/** Fenske: ln S / ln alpha. */
const fenske = (S: number, alpha: number): number => Math.log(S) / Math.log(alpha);
/** Fenske distribution: d/b of a component of relative volatility alpha. */
const distributionRatio = (rHK: number, alpha: number, Nmin: number): number =>
  (rHK / (1 - rHK)) * Math.pow(alpha, Nmin);
/** First Underwood equation on the binary feed of the chapter case: the sum, to compare with 1 - q. */
const underwoodFeedSum = (alpha: number, theta: number): number =>
  (alpha * FEED.zLK) / (alpha - theta) + FEED.zHK / (1 - theta);
/** Second Underwood equation on a binary distillate: R_min. */
const underwoodRmin = (alpha: number, theta: number, xD: number): number =>
  (alpha * xD) / (alpha - theta) + (1 - xD) / (1 - theta) - 1;
/** Gilliland's reduced reflux variable. */
const gillilandX = (R: number, Rmin: number): number => (R - Rmin) / (R + 1);
/** Molokanov's closed form of the Gilliland correlation. */
const molokanovY = (X: number): number =>
  1 - Math.exp(((1 + 54.4 * X) / (11 + 117.2 * X)) * ((X - 1) / Math.sqrt(X)));
/** N from the definition of Y. */
const stagesFromY = (Y: number, Nmin: number): number => (Nmin + Y) / (1 - Y);
/** Kirkbride: N_R / N_S. */
const kirkbrideRatio = (xB_LK: number, xD_HK: number, BoverD: number): number =>
  Math.pow((FEED.zHK / FEED.zLK) * (xB_LK / xD_HK) * (xB_LK / xD_HK) * BoverD, 0.206);

const fx = (v: number | null | undefined, d: number): string =>
  v == null || !Number.isFinite(v) ? "n/a" : v.toFixed(d);
const fe = (v: number | null | undefined): string =>
  v == null || !Number.isFinite(v) ? "n/a" : v.toExponential(1);

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

const TWO = "light-key recovery and R / R_min";

// ---- The tool ---------------------------------------------------------------

export function FugShortcutTool(): JSX.Element {
  const [knobs, setKnobs] = useState<FugKnobValues>(FUG_KNOB_DEFAULTS);
  const [compare, setCompare] = useState(true);

  // ---- The shortcut series: one FUG solve per reflux factor ----------------
  const shortcutKey = JSON.stringify(
    { r: knobs.recoveryLK, f: knobs.refluxFactor });
  const shortcutPoints = useMemo(() => shortcutSeries(knobs),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shortcutKey]);
  const shortcut = useEngineSeries(
    FUG_SHORTCUT_WITNESS, shortcutPoints, shortcutKey, "choupoSolve");

  // Every answered point, and the one AT the operating reflux (which the
  // series always contains: shortcutSeries inserts it).
  const answers = useMemo(
    () => shortcut.results.map(readShortcutAnswer)
      .filter((a): a is ShortcutAnswer => a != null),
    [shortcut.results]);
  const curve = useMemo<FugCurvePoint[]>(
    () => answers.map((a) => ({ R: a.R, N: a.N })).sort((p, q) => p.R - q.R),
    [answers]);
  // THE BASIS: the four quantities that do NOT depend on the reflux (N_min,
  // R_min, theta and alpha), which every point of the series publishes
  // identically.  They can be shown from the first answer that lands.
  const basis = answers[0] ?? null;

  // THE OPERATING POINT: the one run AT the reader's reflux, and it is either
  // present or it is not.  An earlier version took the nearest answered point
  // while the series was still running, and checkGui's screenshot caught the
  // consequence: a chip reading "Gilliland · N = 26.96 at R = 1.424" under a
  // knob set to 1.30, a real engine number under the wrong caption, which is
  // worse than an empty chip.  The match is exact because shortcutSeries always
  // poses this exact factor; the tolerance is float slack, not a search.
  const operating = useMemo<ShortcutAnswer | null>(() => {
    if (answers.length === 0) return null;
    const wanted = knobs.refluxFactor * answers[0]!.Rmin;
    return answers.find(
      (a) => Math.abs(a.R - wanted) <= 1e-6 * Math.max(1, Math.abs(wanted)))
      ?? null;
  }, [answers, knobs.refluxFactor]);
  // What the same operating run publishes beyond the construction's own eight KPIs.
  const extras = useMemo<ShortcutExtras | null>(() => {
    if (!operating) return null;
    for (const r of shortcut.results) {
      const a = readShortcutAnswer(r);
      if (a && a.R === operating.R) return readShortcutExtras(r);
    }
    return null;
  }, [shortcut.results, operating]);

  const divergences = useMemo(
    () => shortcutDivergences(shortcut.results.find((r) => r != null) ?? null),
    [shortcut.results]);

  // ---- The rigorous ladder: one MESH solve per stage count ------------------
  // NOT named `window`: a local of that name shadows the global one for the
  // whole component, and this file's plot panes are lazy modules that do reach
  // it.  The stage counts are `stageCounts`.
  const stageCounts = useMemo(
    () => (operating
      ? stageWindow(operating.N, knobs.ladderBelow, knobs.ladderAbove)
      : []),
    [operating, knobs.ladderBelow, knobs.ladderAbove]);
  // THE LADDER WAITS FOR THE SHORTCUT TO FINISH, deliberately.  Its whole spec
  // (which stage counts, at which reflux, with the feed where) comes from
  // the operating shortcut answer.  A ladder started while the shortcut series
  // is still running would be aborted and restarted on every incoming point;
  // serialising the two also keeps one engine stream in flight rather than two.
  const ladderReady = compare && operating != null && !shortcut.busy;
  const ladderKey = JSON.stringify({
    on: ladderReady, w: stageCounts,
    f: operating ? kirkbrideFraction(operating) : 0,
    R: operating?.R ?? 0,
  });
  const ladderPoints = useMemo(
    () => (ladderReady && operating
      ? rigorousSeries(stageCounts, kirkbrideFraction(operating), operating.R)
      : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ladderKey]);
  const ladder = useEngineSeries(
    ladderReady ? FUG_RIGOROUS_WITNESS : null,
    ladderPoints, ladderKey, "choupoSolve");

  const rungs = useMemo(() => ladderRungs(ladder.results), [ladder.results]);
  // THE TARGET IS THE ENGINE'S NUMBER, not the knob's.  Under the recovery tie
  // the two are the same to the last digit, and taking the shortcut's own
  // published x_D removes even that arithmetic from the comparison: the ladder
  // is asked to reach the distillate the shortcut says it designed for.
  const target = operating?.xD_LK ?? 0;
  const crossing = useMemo(
    () => ladderCrossing(rungs, target), [rungs, target]);

  const shortcutStages = operating ? Math.ceil(operating.N) : 0;
  const busy = shortcut.busy || ladder.busy;

  const fallback = (
    <Group gap={8} p="md">
      <Loader size="sm" />
      <Text size="sm" c="dimmed">loading the plot…</Text>
    </Group>
  );

  // ---- The origin marks of the two engine series ------------------------------
  const shortcutRun: EngineRun = {
    mode: "live", case: FUG_SHORTCUT_WITNESS, responds: [TWO],
    busy: shortcut.busy, runKey: shortcutKey,
  };
  const ladderRun: EngineRun = {
    mode: "live", case: FUG_RIGOROUS_WITNESS,
    responds: [TWO, "stage counts below and above"],
    busy: ladder.busy, runKey: ladderKey,
  };
  const liveMark = (
    <OriginMark of={["engine", "assumption"]} run={shortcutRun} set={[TWO]}
      note="the engine's shortcut column on the chapter case, solved in this browser at the recovery and reflux set in the controls" />
  );
  const pending = (
    <Text size="sm" c="dimmed">
      The numbers of this example appear when the engine has solved the shortcut
      column at the reflux ratio of the controls.
    </Text>
  );

  // The controls' own values, as the engine was given them.
  const rLK = Number(knobs.recoveryLK.toFixed(6));
  const rHK = Number((1 - knobs.recoveryLK).toFixed(6));

  // ---- The knobs of the figure ------------------------------------------------
  const setup = (
    <>
      <OriginMark of="assumption" note="the separation and the reflux ratio set here" />
      <KnobSlider knob={RECOVERY_KNOB} value={knobs.recoveryLK} showWhy
        onChange={(v) => setKnobs({ ...knobs, recoveryLK: v })} />
      <KnobSlider knob={REFLUX_KNOB} value={knobs.refluxFactor} showWhy
        onChange={(v) => setKnobs({ ...knobs, refluxFactor: v })} />
    </>
  );

  // ---- Where every number of the figure came from ---------------------------
  const provenance = (
    <>
      <PanelNote>
        Source: chapter case. Each point of the curve is <code>choupoSolve</code> on{" "}
        <code>{FUG_SHORTCUT_WITNESS}</code> with <code>recoveryLK</code>,{" "}
        <code>recoveryHK</code> and <code>refluxFactor</code> written into its
        flowsheet dictionary; each point of the stage-by-stage comparison
        is <code>choupoSolve</code> on <code>{FUG_RIGOROUS_WITNESS}</code> with{" "}
        <code>nStages</code>, <code>feedStage</code> and <code>refluxRatio</code>{" "}
        written into its dictionary. Both run in this browser.
      </PanelNote>
      <PanelNote>
        <strong>Conditions.</strong> Feed {FEED.F_kmol_h} kmol/h, equimolar
        benzene and toluene, 101325 Pa, liquid at 365 K (below its bubble point,
        so q = 1); ideal liquid solution and ideal-gas vapour in both cases. The
        heavy-key recovery is tied to the light-key recovery
        (r_HK = 1 − r_LK), which fixes the distillate at half the feed, the
        flow the stage-by-stage column declares. The feed composition is fixed
        because the tie holds for the equimolar feed only.
      </PanelNote>
    </>
  );

  // ---- The live numbers of the figure, as chips ------------------------------
  const chips = (
    <Group gap={8} align="center" wrap="wrap">
      {/* THE TWO LIMITS: reflux-independent, so they are shown from the
          first answered point of the series. */}
      {basis && (
        <>
          <Badge variant="light" color="orange" size="lg"
            styles={{ root: { textTransform: "none" } }}>
            Fenske · N_min = {basis.Nmin.toFixed(2)} at total reflux
          </Badge>
          <Badge variant="light" color="orange" size="lg"
            styles={{ root: { textTransform: "none" } }}>
            Underwood · R_min = {basis.Rmin.toFixed(3)} (θ = {basis.theta.toFixed(4)})
          </Badge>
          <Badge variant="light" color="gray" size="lg"
            styles={{ root: { textTransform: "none" } }}>
            α_LK = {basis.alpha.toFixed(3)} · evaluated at the feed bubble point
          </Badge>
        </>
      )}
      {/* THE INTERPOLATION AT THIS REFLUX: only once its own run has landed. */}
      {operating && (
        <Badge variant="light" color="cyan" size="lg"
          styles={{ root: { textTransform: "none" } }}>
          Gilliland · N = {operating.N.toFixed(2)} at R = {operating.R.toFixed(3)}
        </Badge>
      )}
      {shortcut.busy && (
        <Badge variant="light" color="gray" size="lg"
          styles={{ root: { textTransform: "none" } }}>
          shortcut curve · solving {shortcut.done}/{shortcutPoints.length}
        </Badge>
      )}
    </Group>
  );

  // ---- The engine's error messages, verbatim ---------------------------------
  const failures = shortcut.failures.length > 0 && (
    <Alert color="red" variant="light"
      title="choupoSolve (WASM): shortcut points that ended with an error">
      {shortcut.failures.map((f) => (
        <Text key={f.label} size="xs" ff="monospace"
          style={{ whiteSpace: "pre-wrap" }}>
          {f.label}: {f.message}
        </Text>
      ))}
    </Alert>
  );

  // ---- The engine's own record of the approximation, verbatim ----------------
  const approximation = (
    <>
      {divergences.map((d, i) => (
        <Alert key={i} color="yellow" variant="light"
          title="The engine records this run as a declared approximation">
          <OriginMark of="engine" run={shortcutRun}
            note="the record the shortcut run publishes with its result, quoted as published" />
          <Text size="xs">
            <strong>{d.locus}</strong>: requested: {d.requested}; solved:{" "}
            {d.solved}. Reason: {d.reason}.
          </Text>
          <Text size="xs" mt={4} c="dimmed">
            A declared approximation is the model the case asked for; the engine
            solves it and attaches this record to the result, since a stream
            table alone does not show that the column was a shortcut.
          </Text>
        </Alert>
      ))}
    </>
  );

  // ---- The figure: N against R, the two limits and the controls --------------
  const benchCurve = (
    <Stack gap="sm" data-figure="stages-against-reflux">
      <Text size="sm">
        <strong>Figure.</strong> Number of equilibrium stages N against the
        reflux ratio R = L/D (both dimensionless) at 101325 Pa, for the
        light-key recovery of the controls. Horizontal dashed line: the Fenske
        minimum N_min. Vertical dashed line: the Underwood minimum R_min. Curve:
        the Gilliland correlation, one solution of the engine&apos;s shortcut
        column per point. Star: the reflux ratio of the controls. Diamond: the
        stage-by-stage column for the same products.
      </Text>
      <OriginMark of={["engine", "assumption"]} run={shortcutRun} set={[TWO]}
        note="every chip and every point: the shortcut column solved in this browser (choupoSolve), one run per point" />
      {chips}
      {failures}
      <Box style={{ display: "grid", gap: 14,
        gridTemplateColumns: "minmax(200px, 240px) 1fr" }}>
        <Stack gap={8}>{setup}</Stack>
        <Box pos="relative" style={{ minWidth: 0, height: 400 }}>
          <LoadingOverlay visible={shortcut.busy && !basis} zIndex={5}
            overlayProps={{ blur: 1 }}
            loaderProps={{ children: fallback }} />
          {basis ? (
            <Suspense fallback={fallback}>
              <StagesVsRefluxPlot curve={curve} basis={basis} operating={operating}
                rigorousN={compare ? crossing.nStages : null} />
            </Suspense>
          ) : !busy && shortcut.failures.length === 0 ? (
            <Box p="xl">
              <Text c="dimmed" size="sm" maw={560}>
                No shortcut answer yet. The figure reads a{" "}
                <code>shortcutColumn</code> run and needs{" "}
                <code>N_min</code>, <code>R_min</code>, <code>theta</code>,{" "}
                <code>N_theoretical</code>, <code>R</code>,{" "}
                <code>alpha_LK_HK</code>, <code>x_D_LK</code> and{" "}
                <code>D</code> among one unit&apos;s KPIs.  (<code>feed_stage</code>{" "}
                is optional: the engine withholds it when the Kirkbride
                equation cannot be formed, and the comparison then places the
                feed at mid-column.)
              </Text>
            </Box>
          ) : null}
        </Box>
      </Box>
      {provenance}
    </Stack>
  );

  // ---- Example 1: the products that follow from the two recoveries -----------
  const exampleProducts = (
    <Example n={1} title="Product flows and compositions from the two recoveries">
      {liveMark}
      <OriginMark of="page" arithmetic="kmol/h = 3600 × the engine's kmol/s; D/F = D ÷ the feed flow of the chapter case; heavy-key fraction of a binary product = 1 − light-key fraction" />
      {operating ? (
        <Text size="sm" data-example-products="">
          With r_LK = {fx(rLK, 4)} and r_HK = {fx(rHK, 4)} on the feed
          of {FEED.F_kmol_h} kmol/h, the engine&apos;s shortcut column gives a
          distillate of {fx(3600 * operating.D, 3)} kmol/h
          (D/F = {fx(3600 * operating.D / FEED.F_kmol_h, 4)}) with a light-key mole
          fraction x_D,LK = {fx(operating.xD_LK, 5)}
          {extras?.B != null && extras.xB_HK != null
            ? <>, and bottoms of {fx(3600 * extras.B, 3)} kmol/h with a heavy-key mole
              fraction x_B,HK = {fx(extras.xB_HK, 5)}</>
            : null}.
          Under the tie of the two recoveries on an equimolar binary feed,
          x_D,LK equals r_LK.
        </Text>
      ) : pending}
    </Example>
  );

  // ---- Example 2: the relative volatility the engine evaluated ---------------
  const exampleAlpha = (
    <Example n={2} title="Relative volatility at the feed bubble point">
      {liveMark}
      {basis ? (
        <Text size="sm" data-example-alpha="">
          For the chapter case the engine finds
          {extras?.Talpha != null
            ? <> the feed bubble point at {fx(extras.Talpha, 2)} K and</>
            : null}{" "}
          α_LK = K_benzene/K_toluene = {fx(basis.alpha, 4)} there; α of toluene,
          the heavy key, is 1 by definition. The value depends on the feed
          composition and the pressure only, so the two controls leave it unchanged.
        </Text>
      ) : pending}
    </Example>
  );

  // ---- Example 3: Fenske, by substitution -------------------------------------
  const S = separationFactor(rLK, rHK);
  const exampleFenske = (
    <Example n={3} title="Minimum number of stages by the Fenske equation">
      {liveMark}
      <OriginMark of="page" arithmetic="S = [r_LK/(1 − r_LK)] × [(1 − r_HK)/r_HK] with the recoveries of the controls; N_min = ln S ÷ ln α with the engine's α" />
      {basis ? (
        <Text size="sm" data-example-fenske="">
          S = ({fx(rLK, 4)}/{fx(1 - rLK, 4)}) × ({fx(1 - rHK, 4)}/{fx(rHK, 4)})
          = {fx(S, 1)}. With the engine&apos;s α_LK = {fx(basis.alpha, 4)},
          ln S/ln α_LK = {fx(fenske(S, basis.alpha), 3)} stages; the engine
          publishes N_min = {fx(basis.Nmin, 3)}.
        </Text>
      ) : pending}
    </Example>
  );

  // ---- Example 4: the Fenske distribution, applied to the light key ----------
  const exampleDistribution = (
    <Example n={4} title="The Fenske distribution applied to the light key">
      {liveMark}
      <OriginMark of="page" arithmetic="d/b = [r_HK/(1 − r_HK)] × α^N_min with the engine's α and N_min; fraction to the distillate = (d/b)/(1 + d/b)" />
      {basis ? (() => {
        const ratio = distributionRatio(rHK, basis.alpha, basis.Nmin);
        return (
          <Text size="sm" data-example-distribution="">
            The chapter case is a binary, so its only components are the two
            keys. For the light key, d/b = ({fx(rHK, 4)}/{fx(1 - rHK, 4)})
            × {fx(basis.alpha, 4)}^{fx(basis.Nmin, 3)} = {fx(ratio, 2)}, a fraction
            of {fx(ratio / (1 + ratio), 4)} in the distillate: the recovery
            specified, r_LK = {fx(rLK, 4)}. For the heavy key (α = 1) the same
            relation returns r_HK. A third component of relative volatility
            α_i would be assigned by the same expression with its own α_i.
          </Text>
        );
      })() : pending}
    </Example>
  );

  // ---- Example 5: Underwood, both equations on the binary --------------------
  const exampleUnderwood = (
    <Example n={5} title="The root θ and the minimum reflux ratio">
      {liveMark}
      <OriginMark of="page" arithmetic="first equation: α z_LK/(α − θ) + z_HK/(1 − θ) with z = 0.5, 0.5; second: R_min = α x_D,LK/(α − θ) + (1 − x_D,LK)/(1 − θ) − 1; α, θ and x_D,LK the engine's" />
      {operating ? (
        <Text size="sm" data-example-underwood="">
          The engine publishes θ = {fx(operating.theta, 5)}, between 1
          and α_LK = {fx(operating.alpha, 4)}. Substituted in the first
          equation with the equimolar feed, the sum
          is {fe(underwoodFeedSum(operating.alpha, operating.theta))}, to compare
          with 1 − q = {fx(1 - FEED.q, 0)} for the liquid feed. The second
          equation with the engine&apos;s distillate composition gives
          R_min = {fx(underwoodRmin(operating.alpha, operating.theta, operating.xD_LK), 4)};
          the engine publishes R_min = {fx(operating.Rmin, 4)}.
        </Text>
      ) : pending}
    </Example>
  );

  // ---- Example 6: Gilliland at the reflux ratio of the controls --------------
  const exampleGilliland = (
    <Example n={6} title="Number of stages at the reflux ratio of the controls">
      {liveMark}
      <OriginMark of="page" arithmetic="X = (R − R_min)/(R + 1); Y = 1 − exp{[(1 + 54.4 X)/(11 + 117.2 X)] × (X − 1)/√X}; N = (N_min + Y)/(1 − Y); R, R_min and N_min the engine's" />
      {operating ? (() => {
        const X = gillilandX(operating.R, operating.Rmin);
        const Y = molokanovY(X);
        return (
          <Text size="sm" data-example-gilliland="">
            At R = {fx(knobs.refluxFactor, 2)} × R_min = {fx(operating.R, 4)}:
            X = {fx(X, 4)}, Y = {fx(Y, 4)} and
            N = ({fx(operating.Nmin, 3)} + {fx(Y, 4)})/(1 − {fx(Y, 4)})
            = {fx(stagesFromY(Y, operating.Nmin), 2)} stages; the engine publishes
            N = {fx(operating.N, 2)}, which is {fx(operating.N / operating.Nmin, 2)} times
            N_min.
          </Text>
        );
      })() : pending}
    </Example>
  );

  // ---- Example 7: the stage count along the reflux axis ----------------------
  const exampleSeries = (
    <Example n={7} title="Number of stages along the reflux axis">
      <OriginMark of="engine" run={shortcutRun}
        note="one row per solution of the shortcut column: the points of the figure" />
      <OriginMark of="page" arithmetic="R/R_min and N/N_min: ratios of the engine's published values" />
      {answers.length > 0 ? (
        <Table withTableBorder withColumnBorders fz="xs" data-example-series="">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>R / R_min</Table.Th><Table.Th>R</Table.Th>
              <Table.Th>N</Table.Th><Table.Th>N / N_min</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {[...answers].sort((a, b) => a.R - b.R).map((a) => (
              <Table.Tr key={a.R}>
                <Table.Td>{fx(a.R / a.Rmin, 2)}</Table.Td>
                <Table.Td>{fx(a.R, 3)}</Table.Td>
                <Table.Td>{fx(a.N, 2)}</Table.Td>
                <Table.Td>{fx(a.N / a.Nmin, 2)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      ) : pending}
    </Example>
  );

  // ---- Example 8: Kirkbride ----------------------------------------------------
  const exampleKirkbride = (
    <Example n={8} title="Feed stage by the Kirkbride equation">
      {liveMark}
      <OriginMark of="page" arithmetic="N_R/N_S = [(z_HK/z_LK)(x_B,LK/x_D,HK)² (B/D)]^0.206 with z = 0.5, 0.5, x_B,LK = 1 − x_B,HK, x_D,HK = 1 − x_D,LK; N_S = N/(1 + N_R/N_S); feed stage = N − N_S; fraction = feed stage ÷ N" />
      {operating && operating.feedStage != null ? (() => {
        const ratio = extras?.B != null && extras.xB_HK != null
          ? kirkbrideRatio(1 - extras.xB_HK, 1 - operating.xD_LK, extras.B / operating.D)
          : null;
        return (
          <Text size="sm" data-example-kirkbride="">
            {ratio != null
              ? <>With the engine&apos;s product compositions and flows,
                N_R/N_S = {fx(ratio, 4)}, N_S = {fx(operating.N / (1 + ratio), 2)} and
                N_R = {fx(operating.N - operating.N / (1 + ratio), 2)}. </>
              : null}
            The engine publishes the feed stage {fx(operating.feedStage, 2)}, counted
            from the top, of N = {fx(operating.N, 2)}: a
            fraction {fx(kirkbrideFraction(operating), 3)} of the column. With
            the tied recoveries on the equimolar feed the bracket of the
            equation is 1 and the feed is at mid-column for every setting of
            the controls; an asymmetric feed or separation moves it.
          </Text>
        );
      })() : operating ? (
        <Text size="sm">The engine published no feed stage for this run.</Text>
      ) : pending}
    </Example>
  );

  // ---- Example 9: the duties ---------------------------------------------------
  const exampleDuties = (
    <Example n={9} title="Condenser and reboiler duties at the reflux ratio of the controls">
      {liveMark}
      {extras?.Qcondenser != null && extras.Qreboiler != null && operating ? (
        <Text size="sm" data-example-duties="">
          At R = {fx(operating.R, 4)} the engine publishes a condenser duty
          of {fx(extras.Qcondenser, 1)} kW and a reboiler duty
          of {fx(extras.Qreboiler, 1)} kW. The condenser duty is proportional
          to R + 1 at a given distillate; the reboiler duty follows it through
          the enthalpy balance.
        </Text>
      ) : pending}
    </Example>
  );

  // ---- The stage-by-stage column against the shortcut -------------------------
  const benchLadder = (
    <Stack gap="sm">
      <Example n={10} title="Stage count of the stage-by-stage column for the same products">
        <OriginMark of={["engine", "assumption"]} run={ladderRun}
          set={[TWO, "stage counts below and above"]}
          note="every point: the simultaneous stage-by-stage column solved in this browser (choupoSolve), one run per stage count" />
        {operating && compare && crossing.nStages != null ? (
          <Text size="sm" data-example-ladder="">
            The shortcut column gives N = {fx(operating.N, 2)}, tried
            as {shortcutStages} whole stages. The stage-by-stage column, at the
            same reflux ratio R = {fx(operating.R, 4)}, first reaches
            x_D,LK = {fx(target, 4)} with {crossing.nStages} stages
            {basis ? <>; N_min is {fx(basis.Nmin, 2)}</> : null}.
          </Text>
        ) : compare ? (
          <Text size="sm" c="dimmed">
            The stage-by-stage answer appears when its runs have finished.
          </Text>
        ) : (
          <Text size="sm" c="dimmed">The comparison is switched off.</Text>
        )}
        <Group gap={8} align="center" wrap="wrap">
          {operating && compare && crossing.nStages != null ? (
            <Tooltip withArrow multiline w={340}
              label="Both columns: same feed, same thermodynamic models, same reflux ratio, same distillate flow, same product specification. The shortcut gives a stage count in closed form; the stage-by-stage column is solved once per stage count until it reaches the same products.">
              <Badge variant="filled" color="teal" size="lg"
                styles={{ root: { textTransform: "none", cursor: "help" } }}>
                shortcut: {operating.N.toFixed(1)} stages
                {" → "}{shortcutStages} whole stages
                {"  ·  "}stage by stage: {crossing.nStages} stages
              </Badge>
            </Tooltip>
          ) : compare && ladder.busy ? (
            <Badge variant="light" color="gray" size="lg"
              styles={{ root: { textTransform: "none" } }}>
              stage-by-stage column · solving {ladder.done}/{ladderPoints.length}
            </Badge>
          ) : null}
        </Group>
      </Example>
      {ladder.failures.length > 0 && (
        <Alert color="red" variant="light"
          title="choupoSolve (WASM): stage counts that ended with an error">
          {ladder.failures.map((f) => (
            <Text key={f.label} size="xs" ff="monospace"
              style={{ whiteSpace: "pre-wrap" }}>
              {f.label}: {f.message}
            </Text>
          ))}
        </Alert>
      )}
      {compare && !ladder.busy && crossing.aboveWindow && rungs.length > 0 && (
        <Alert color="orange" variant="light"
          title="The ladder did not reach the separation">
          <Text size="xs">
            No stage count between {rungs[0]!.nStages} and{" "}
            {rungs[rungs.length - 1]!.nStages} reached x_D ={" "}
            {target.toFixed(4)}. The answer is above the range tried: raise
            &quot;stage counts above&quot;. The page extrapolates nothing.
          </Text>
        </Alert>
      )}
      {compare && !ladder.busy && crossing.belowWindow && (
        <Alert color="orange" variant="light"
          title="The lowest stage count tried already met the separation">
          <Text size="xs">
            {crossing.nStages} stages is the smallest count that was tried, so
            the answer may be lower. Raise &quot;stage counts below&quot;.
          </Text>
        </Alert>
      )}
      <Box style={{ display: "grid", gap: 14,
        gridTemplateColumns: "minmax(200px, 240px) 1fr" }}>
        <Stack gap={8}>
          <KnobField
            label="compare with the stage-by-stage column"
            hint="Off, the page solves the shortcut column alone.">
            <Switch size="sm" checked={compare} onChange={(e) => setCompare(e.currentTarget.checked)}
              label={compare ? "on" : "off"} />
          </KnobField>
          {compare && (
            <>
              <KnobNumber label="stage counts below the shortcut's result"
                value={knobs.ladderBelow} min={0} max={20} step={1} decimals={0}
                onChange={(v) => setKnobs({ ...knobs, ladderBelow: v })} />
              <KnobNumber label="stage counts above it"
                value={knobs.ladderAbove} min={0} max={20} step={1} decimals={0}
                onChange={(v) => setKnobs({ ...knobs, ladderAbove: v })} />
            </>
          )}
        </Stack>
        <Box pos="relative" style={{ minWidth: 0, height: 400 }}>
          {basis && rungs.length > 0 ? (
            <Suspense fallback={fallback}>
              <RigorousLadderPlot rungs={rungs} target={target}
                shortcutStages={shortcutStages} crossing={crossing} />
            </Suspense>
          ) : basis && !compare ? (
            <Box p="xl">
              <Text c="dimmed" size="sm" maw={560}>
                The comparison is switched off. Switched on, the stage-by-stage
                column is solved once per stage count around the shortcut&apos;s
                result.
              </Text>
            </Box>
          ) : basis ? (
            <Box p="xl">
              <Text c="dimmed" size="sm" maw={560}>
                The stage-by-stage runs are in progress
                {ladderPoints.length > 0
                  ? ` (${ladder.done} of ${ladderPoints.length} stage counts solved)`
                  : ""}. Each is a full solution of{" "}
                <code>{FUG_RIGOROUS_WITNESS}</code> in this browser, and they
                start once the shortcut series has finished, at the reflux
                ratio it returned.
              </Text>
            </Box>
          ) : null}
        </Box>
      </Box>

      <Text size="xs" c="dimmed">
        <strong>Assumptions behind the shortcut numbers above.</strong> The
        relative volatility is <strong>constant</strong>, evaluated at the
        feed bubble point{basis
          ? ` (α_LK = ${basis.alpha.toFixed(3)} here)`
          : ""}. The Underwood equations assume <strong>constant molar
        overflow</strong>. The result is a <strong>stage count, not a
        design</strong>, in equilibrium stages. The Gilliland step is an{" "}
        <strong>empirical correlation</strong> between two derived limits.
        {compare && crossing.nStages != null && operating
          ? ` Here the shortcut gives ${operating.N.toFixed(2)} stages and the`
            + ` stage-by-stage column reaches the same products with`
            + ` ${crossing.nStages}. The difference varies with the reflux`
            + ` ratio: towards total reflux the Gilliland term vanishes and the`
            + ` shortcut N tends to ${basis ? basis.Nmin.toFixed(2) : "N_min"},`
            + ` while the stage-by-stage answer stays a whole number.`
          : ""}
      </Text>
    </Stack>
  );

  // ---- the chapter: one section per quantity or method, titled by it ---------
  const bench = (node: ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: FUG_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "specification", title: FUG_STEPS[0]!.title,
      pieces: [bench(benchCurve), { kind: "step", n: 1 }, bench(exampleProducts)] },
    section("relative-volatility", 2, bench(exampleAlpha), bench(approximation)),
    section("fenske", 3, bench(exampleFenske)),
    section("distribution", 4, bench(exampleDistribution)),
    section("underwood", 5, bench(exampleUnderwood)),
    section("gilliland", 6, bench(exampleGilliland), bench(exampleSeries)),
    section("kirkbride", 7, bench(exampleKirkbride)),
    section("duties", 8, bench(exampleDuties)),
    section("stage-by-stage", 9, bench(benchLadder)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Shortcut design of a distillation column",
    question: FUG_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {operating
            ? <>For a light-key recovery of {fx(rLK, 3)} the engine gives
              α_LK = {fx(operating.alpha, 3)}, N_min = {fx(operating.Nmin, 2)} and
              R_min = {fx(operating.Rmin, 3)}; at
              R = {fx(knobs.refluxFactor, 2)} R_min = {fx(operating.R, 3)} the
              Gilliland correlation gives N = {fx(operating.N, 1)} equilibrium
              stages{operating.feedStage != null
                ? <>, with the feed {fx(operating.feedStage, 1)} stages from the top</>
                : null}.</>
            : <>The relative volatility, the two limits and the stage count of the
              column of the controls appear here when the engine has solved it.</>}
        </Text>
        {liveMark}
      </Group>
    ),
    steps: FUG_STEPS, quiz: FUG_QUIZ, limits: FUG_LIMITS,
    blocks,
  };
  return <LessonDocument tool="fug" doc={doc} />;
}
