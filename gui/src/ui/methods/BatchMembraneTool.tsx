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
  BatchMembraneTool -- concentrating and washing behind a UF/NF membrane
  (the registry's "batch-membrane" entry).

  THE CHAPTER is a handbook chapter (C535, `form: "handbook"`;
  batchMembraneLesson.ts is the prose, as data): the opening paragraph, then
  the controls and the engine's figure, then one section per quantity with
  its worked examples (Examples 1-7, drawn from the run; Example 8, on a ratio
  between the two modes, is a recorded run of diafilter05) under it.  With no
  drawable run the figure area says so and the sections still stand.

  IT FEEDS ITSELF.  Two shipped witnesses run in the browser (choupoBatch
  WASM) with the reader's knobs written into their dicts:

    batch/membrane/diafilter01_nf_desalting     the clean twin
    batch/membrane/diafilter02_fouling_decline  the SAME charge, area,
                                                pressure and horizon, with a
                                                Hermia `cake` block and
                                                nothing else changed

  TWO WITNESSES RATHER THAN ONE KNOB, and the reason is a rule rather than a
  preference: `case/methodRun.ts` deliberately carries no way to ADD or
  re-nest a dict block ("a knob that needs one is a knob the witness case
  should declare"), and fouling is a whole `fouling {}` block with a law, a
  constant and a REQUIRED written reason.  Synthesising one here would make
  this page an editor.  So the fouling switch selects the case the engine
  runs, which is also the honest thing to show: the difference between the
  two answers IS the fouling, because nothing else differs.

  THE MODE KNOB IS A WORD OVERRIDE on the witness's own `mode` key -- one of
  the two words the engine accepts, written into the slot that already holds
  the other (BatchDiafilter.cpp:191-199).  It stays INLINE beside the plot
  rather than folding into a popover, under the credo's one stated exception:
  a control that FORKS THE CURVE stays visible, because seeing the fork is
  the lesson.  Flipping it changes what the horizontal axis MEANS -- N in
  constant volume, VCF in concentration -- which is step 3's whole point.

  WHAT IS COMPUTED HERE, AND WHY THAT IS ALLOWED.  The arithmetic in
  batchMembraneMath.ts is the METHOD BEING TAUGHT -- the exponential washout,
  the power law of a concentration, the composite loss, the wash time, a
  maximum located on a curve, and the governing group ln VCF + N with the
  yield ceiling it implies -- which is the one labelled exception to "no
  physics in the browser".  The engine is the judge: its own
  `washoutIdeal_<s>` is printed beside the hand law that must reproduce it,
  its `R_obs_<s>` trajectory is printed beside the constant the law assumed,
  and a disagreement is a finding about the assumption, never a moved answer.

  NOTHING IS INVENTED.  Every vessel parameter is read from the case's own
  `operation {}` block and every result number from the run's KPIs or
  trajectory; a parameter on neither surface is NAMED as unavailable with the
  surface it would come from, and there is no default area, TMP, k_film, rho
  or rejection anywhere on this page.  The ONE class of number here that
  comes from neither the case nor the run is the worked example of Millipore
  Technical Brief TB032 (Rev. C, 06/03, 03-117) p. 6, whose INPUTS are the
  source's and whose every output is recomputed from the closed form of step
  9 -- printed under a heading that says exactly that.

  WHAT THE PAGE DOES NOT CLAIM TO HAVE DONE.  Step 8's construction reads the
  flux curve in the product's starting buffer AND in the diafiltration
  buffer, and takes the lower of the two maxima.  Choupo sweeps one solution
  and no corpus case declares a second buffer's flux behaviour, so the page
  draws the one curve it has, marks its maximum, and says in the caption that
  the answer is NOT bracketed and which way the missing curve would move it.
\*---------------------------------------------------------------------------*/

import { useMemo, useState, type ReactNode } from "react";
import {
  Alert, Box, Group, Loader, SegmentedControl, Stack, Table, Text, Title,
} from "@mantine/core";

import type { TrajectoryData } from "../../adapters/SolverAdapter.js";
import type { CaseFiles } from "../../case/types.js";
import type { DictOverride } from "../../case/methodRun.js";
import { methodCase, useMethodRun } from "../../case/methodRun.js";
import { useStore } from "../../state/store.js";
import { KnobNumber, PanelNote } from "./knobPanel.js";
import { Panel } from "./AdsorptionIsothermsTool.js";
import { Plot, PLOT_COLORS, darkLayout } from "../plotting/plotly.js";
import {
  BATCH_MEMBRANE_LIMITS, BATCH_MEMBRANE_OPENING, BATCH_MEMBRANE_QUIZ, BATCH_MEMBRANE_STEPS,
} from "./batchMembraneLesson.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  type ConcentrationAxis, type ConservativeOptimum, type KpiMap,
  type OptimumScan, type Sample,
  type SoluteVerdict, type VesselDeclaration,
  LMH_PER_MS, TB032_EXAMPLE, concentrationAxis, conservativeOptimum,
  detectDiafilter,
  diafiltrationTime, gapDirection, lossCurve, lossFromGroup, lossGroup,
  productLoss, readSamples, readSolute, readVessel, scanWashOptimum,
  soluteVerdict, tb032Rows, trapezoid,
} from "./batchMembraneMath.js";
import { OriginMark, type OriginKind } from "./origin.js";
import { ENGINE_PLANT, engineTimes, enginePlantOrigin } from "./experiments/ufPlantEngine.js";


// ---- The two witnesses ------------------------------------------------------

export const BATCH_MEMBRANE_WITNESS_CLEAN =
  "batch/membrane/diafilter01_nf_desalting";
export const BATCH_MEMBRANE_WITNESS_FOULING =
  "batch/membrane/diafilter02_fouling_decline";

const FLOWSHEET = "system/flowsheetDict";
const CONTROL = "system/controlDict";

// ---- The engine knobs -------------------------------------------------------
// Every one writes a scalar (or, for the mode, a word) the witness already
// DECLARES, and the engine re-runs.  Nothing here adds a key.

export interface BatchMembraneKnob {
  id: string;
  label: string;
  file: string;
  key: string;
  /** The witness's own authored value -- the classroom default. */
  def: number;
  min: number;
  max: number;
  step: number;
  decimals?: number;
  /** The unit the dict declares; the override writes the NUMBER only. */
  unit: string;
}

export const BATCH_MEMBRANE_KNOBS: readonly BatchMembraneKnob[] = [
  { id: "P_feed", label: "feed pressure P_feed", file: FLOWSHEET,
    key: "P_feed", def: 10, min: 2, max: 40, step: 1, unit: "bar" },
  { id: "area", label: "membrane area A", file: FLOWSHEET, key: "area",
    def: 5, min: 0.5, max: 25, step: 0.5, decimals: 1, unit: "" },
  //  Turn it DOWN and the polarisation bites: the wall leaves the bulk, the
  //  osmotic pressure at the wall rises and the observed rejection moves.
  { id: "k_film", label: "film coefficient k_film", file: FLOWSHEET,
    key: "k_film", def: 1.0e-4, min: 5.0e-6, max: 1.0e-3, step: 5.0e-6,
    decimals: 6, unit: "m/s" },
  //  controlDict declares `endTime 160;` BARE (raw SI seconds, the "s" in a
  //  comment), so this knob's dict unit is the empty word.
  { id: "endTime", label: "horizon endTime (s)", file: CONTROL,
    key: "endTime", def: 160, min: 20, max: 2000, step: 10, unit: "" },
];

export type BatchMembraneKnobValues = { [id: string]: number };

/** The classroom wash length priced in the composite-loss row: a design
 *  QUESTION to start from, never a measurement.  Post-processing only. */
export const DESIGN_WASH_DIAVOLUMES = 5;

export function defaultKnobValues(): BatchMembraneKnobValues {
  const out: BatchMembraneKnobValues = {};
  for (const k of BATCH_MEMBRANE_KNOBS) out[k.id] = k.def;
  return out;
}

export type BatchMode = "constantVolume" | "concentration";

/**
 * Knob values + the mode word -> methodRun overrides.  The mode is a WORD
 * override on the key the witness already declares; non-finite numbers are
 * dropped so a knob keeps the witness's authored value rather than being
 * written as NaN.
 */
export function knobOverrides(
  values: BatchMembraneKnobValues, mode: BatchMode,
): DictOverride[] {
  const out: DictOverride[] = [
    { file: FLOWSHEET, key: "mode", word: mode },
  ];
  for (const k of BATCH_MEMBRANE_KNOBS) {
    const v = values[k.id];
    if (v !== undefined && Number.isFinite(v))
      out.push({ file: k.file, key: k.key, value: v, unit: k.unit });
  }
  return out;
}

// ---- Display formatting -----------------------------------------------------

function fmt(v: number | null | undefined, digits = 5): string {
  return typeof v === "number" && Number.isFinite(v)
    ? v.toPrecision(digits) : "—";
}

function pct(v: number | null | undefined): string {
  return typeof v === "number" && Number.isFinite(v)
    ? `${(100 * v).toFixed(2)} %` : "—";
}

// ---- What the page draws, as ONE pure assembly ------------------------------

export interface BatchMembraneView {
  unit: string;
  solutes: string[];
  constantVolume: boolean;
  V0: number | null;
  /** The run's own final clock reading: N in constant volume, VCF otherwise. */
  N: number | null;
  vcf: number | null;
  samples: Sample[] | null;
  verdicts: SoluteVerdict[];
  vessel: VesselDeclaration;
  /** The trapezoid of Q_p over the WRITTEN samples, and the integrator's own
   *  accepted permeated volume beside it (BatchDiafilter.H:375-380). */
  VpermTrapezoid: number | null;
  VpermState: number | null;
  /** The J_w c scan and its maximum -- concentration mode only, on the
   *  retained solute (the one with the HIGHEST initial rejection: it is the
   *  one whose inventory fixes how small the vessel can be). */
  retained: string | null;
  scan: OptimumScan | null;
  /** The conservative two-buffer rule of step 8, applied to whatever curves
   *  exist.  Choupo sweeps ONE solution, so `bracketed` is false and the
   *  page says so rather than implying the construction was completed. */
  dfOptimum: ConservativeOptimum | null;
  /** The bulk-concentration series of each solute, for the main plot. */
  series: { [solute: string]: { cb: number[]; R: number[] } };
  /** The unit the product-concentration axis is DRAWN in: g/L when the run
   *  published a molar mass for `retained`, otherwise the run's own kmol/m³.
   *  The scan itself stays in the engine's unit -- see `concentrationAxis`. */
  cAxis: ConcentrationAxis;
}

/**
 * Assemble everything the page shows from ONE run and ONE case.  Pure, so the
 * decisions in it are testable under node; the component only draws it.
 */
export function buildView(
  trajectory: TrajectoryData | undefined, kpis: KpiMap | undefined,
  files: CaseFiles | null,
  //  The RUN's own molar masses.  Optional because a result recorded before
  //  the engine stamped them carries none, and that absence must keep
  //  meaning what it meant rather than being filled in from elsewhere.
  molarMass?: { [component: string]: number },
): BatchMembraneView | null {
  const det = detectDiafilter(
    trajectory ? Object.keys(trajectory.vars) : [], kpis);
  if (!det.active || det.unit === null) return null;
  const block = kpis?.[det.unit];
  const V0 = typeof block?.["V_initial_m3"] === "number"
    ? block["V_initial_m3"] : null;
  const N = typeof block?.["diavolumes"] === "number"
    ? block["diavolumes"] : null;
  const vcf = typeof block?.["concentrationFactor"] === "number"
    ? block["concentrationFactor"] : null;

  const samples = readSamples(trajectory, det.unit, V0 ?? NaN);
  const verdicts = det.solutes.map(
    (s) => soluteVerdict(block, s, N, vcf));

  const series: BatchMembraneView["series"] = {};
  for (const s of det.solutes) {
    const ser = readSolute(trajectory, det.unit, s);
    if (ser !== null) series[s] = { cb: ser.cb, R: ser.R };
  }

  //  The RETAINED species: the highest initial rejection the run reports.
  //  Chosen from the run, never from a name -- a page that looked for "the
  //  divalent salt" would work on one witness and nowhere else.
  let retained: string | null = null;
  let bestR0 = -Infinity;
  for (const v of verdicts)
    if (v.R0 !== null && v.R0 > bestR0) { bestR0 = v.R0; retained = v.solute; }

  const cb = retained !== null ? series[retained]?.cb : undefined;
  const scan = !det.constantVolume && samples !== null && cb !== undefined
    ? scanWashOptimum(samples, cb) : null;

  //  ONE CURVE, and the decision carries that fact.  Step 8's construction
  //  wants the flux measured with the product in the starting buffer AND in
  //  the diafiltration buffer; nothing in the corpus declares the second, so
  //  exactly one candidate is offered and `bracketed` comes back false.
  const bestPoint = scan === null ? undefined : scan.points[scan.iMax];
  const dfOptimum = scan !== null && scan.interior && bestPoint !== undefined
    ? conservativeOptimum([
      { buffer: "the solution this case declares", c: bestPoint.c }])
    : null;

  return {
    unit: det.unit, solutes: det.solutes, constantVolume: det.constantVolume,
    V0, N, vcf, samples, verdicts, vessel: readVessel(files, det.unit),
    VpermTrapezoid: samples === null ? null
      : trapezoid(samples.map((s) => s.t), samples.map((s) => s.Qp)),
    VpermState: samples === null ? null
      : (samples[samples.length - 1]?.Vperm ?? null),
    retained, scan, dfOptimum, series,
    cAxis: concentrationAxis(retained, molarMass),
  };
}

const PROVENANCE = (witness: string): string =>
  `Case: tutorials/${witness}, a brine of two salts behind an NF270 membrane. `
  + "The engine's batch binary runs it in the browser with the values set "
  + "in the controls; the classical arithmetic is evaluated by this chapter "
  + "and compared with the engine's own rejection trajectory and washout "
  + "results.";

const CARD = {
  border: "1px solid var(--mantine-color-default-border)", borderRadius: 6,
} as const;

/** A worked example: headed "Example n", standing in the text where its
 *  quantity is defined, with the origin of its numbers under the heading. */
function Example({ n, title, origin, originNote, children }: {
  n: number; title: string; origin: OriginKind | readonly OriginKind[];
  originNote: string; children: ReactNode;
}): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={{ ...CARD, minWidth: 0 }}>
      <Title order={5}>Example {n}. {title}</Title>
      <Box mt={4} mb={4}><OriginMark of={origin} note={originNote} /></Box>
      <Stack gap={6}>{children}</Stack>
    </Box>
  );
}

// ---- The tool ---------------------------------------------------------------

export function BatchMembraneTool(): JSX.Element {
  const appResult = useStore((s) => s.runResult);
  const appFiles = useStore((s) => s.caseFiles);

  const hasAppTrajectory = appResult?.trajectory !== undefined;
  const [source, setSource] = useState<"classroom" | "current">("classroom");
  const src: "classroom" | "current" =
    hasAppTrajectory && source === "current" ? "current" : "classroom";

  const [mode, setMode] = useState<BatchMode>("constantVolume");
  const [fouled, setFouled] = useState(false);
  const [knobs, setKnobs] = useState<BatchMembraneKnobValues>(defaultKnobValues);
  //  A DESIGN VALUE, not data about any rig: how long a wash to price in the
  //  composite loss of Example 7.  It is post-processing -- it re-draws and
  //  never re-runs the engine -- and the chapter says so where it is set.
  const [washN, setWashN] = useState(DESIGN_WASH_DIAVOLUMES);

  const witness = fouled
    ? BATCH_MEMBRANE_WITNESS_FOULING : BATCH_MEMBRANE_WITNESS_CLEAN;
  const overrides = knobOverrides(knobs, mode);
  const runKey = JSON.stringify([witness, mode, knobs]);
  const { result: classroom, err, busy } = useMethodRun(
    src === "classroom" ? witness : null, overrides, runKey, "choupoBatch");

  const result = src === "current" ? appResult : classroom;
  const trajectory: TrajectoryData | undefined = result?.trajectory;
  const kpis: KpiMap | undefined = result?.kpis;

  const files: CaseFiles | null = useMemo(() => {
    if (src === "current") return appFiles ?? null;
    try { return methodCase(witness, overrides); }
    catch { return null; }
    // runKey is the change signal for the overrides.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, appFiles, runKey]);

  const molarMass = result?.componentMolarMass;
  const view = useMemo(
    () => buildView(trajectory, kpis, files, molarMass),
    [trajectory, kpis, files, molarMass]);

  // ---- The controls -----------------------------------------------------------
  const controls = (
    <Panel title="controls: mode, membrane and rig" origin="assumption"
      originNote="the mode, the membrane twin and the rig values are set here">
      {hasAppTrajectory && (
        <SegmentedControl size="xs" value={src} fullWidth
          onChange={(v) => setSource(v === "current" ? "current" : "classroom")}
          data={[
            { label: "Chapter case", value: "classroom" },
            { label: "Current run", value: "current" },
          ]} />
      )}
      {src === "classroom" && (
        <>
          <Text size="xs" fw={600} c="dimmed" tt="uppercase">
            mode: the term Q_d
          </Text>
          <SegmentedControl size="xs" value={mode} fullWidth orientation="vertical"
            onChange={(v) => setMode(
              v === "concentration" ? "concentration" : "constantVolume")}
            data={[
              { label: "Wash (Q_d = Q_p)", value: "constantVolume" },
              { label: "Concentrate (Q_d = 0)", value: "concentration" },
            ]} />
          <Text size="xs" fw={600} c="dimmed" tt="uppercase" mt={6}>
            membrane: twin differing by fouling only
          </Text>
          <SegmentedControl size="xs" value={fouled ? "fouled" : "clean"}
            fullWidth
            onChange={(v) => setFouled(v === "fouled")}
            data={[
              { label: "Clean", value: "clean" },
              { label: "Hermia cake", value: "fouled" },
            ]} />
          <Text size="xs" fw={600} c="dimmed" tt="uppercase" mt={6}>
            wash length of the loss row (re-draws only)
          </Text>
          <KnobNumber label="wash length N [diavolumes]"
            value={washN} min={0} max={30} step={0.5} decimals={1}
            onChange={setWashN} />
          <Text size="xs" c="dimmed">
            A design value, not data about any rig: it prices the composite
            loss of Example 7 and leaves the run unchanged.
          </Text>
          <Text size="xs" fw={600} c="dimmed" tt="uppercase" mt={6}>
            rig values (re-run the engine)
          </Text>
          {busy && (
            <Group gap={6} wrap="nowrap" align="center">
              <Loader size="xs" />
              <Text size="xs" c="dimmed">integrating the vessel</Text>
            </Group>
          )}
          {BATCH_MEMBRANE_KNOBS.map((k) => (
            <KnobNumber key={k.id}
              label={k.unit ? `${k.label} [${k.unit}]` : k.label}
              value={knobs[k.id] ?? k.def} min={k.min} max={k.max}
              step={k.step} decimals={k.decimals}
              onChange={(v) => setKnobs((st) => ({ ...st, [k.id]: v }))} />
          ))}
          <PanelNote>{PROVENANCE(witness)}</PanelNote>
        </>
      )}
    </Panel>
  );

  const refusal = src === "classroom" && err !== null ? (
    <Alert color="red" variant="light"
      title="The engine stopped; its message, verbatim">
      <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>
        {err}
      </Text>
    </Alert>
  ) : null;

  // ---- What the figure area shows when nothing is drawable -------------------
  const noFigure = (
    <Box style={{ display: "flex", alignItems: "center",
      justifyContent: "center", padding: 12, minHeight: 200 }}>
      {src === "classroom" && err === null ? (
        busy || classroom === null ? (
          <Group gap="sm" wrap="nowrap" align="center">
            <Loader size="sm" />
            <Text size="sm" c="dimmed">the engine is integrating the vessel</Text>
          </Group>
        ) : (
          <Text size="sm" c="dimmed" ta="center" maw={520}>
            The run finished without the batch membrane surfaces (a
            V_permeated_m3 / diavolumes KPI block and a V_m3 trajectory
            column); the construction has nothing to draw.
          </Text>
        )
      ) : (
        <Text size="sm" c="dimmed" ta="center" maw={520}>
          The construction needs a choupoBatch run containing a
          batchDiafilter vessel: its KPI block publishes V_permeated_m3 and
          diavolumes, and its trajectory carries V_m3, J_w_LMH and one
          c_b_/c_p_/R_obs_ triple per solute.  The open case holds none, or
          one whose make-up ratio is not 0 or 1 from start to end: the closed
          forms drawn here are those of one mode.
        </Text>
      )}
    </Box>
  );

  // ---- The main figure: each solute's retained fraction on its own clock ---
  let figure: JSX.Element = noFigure;
  if (view !== null) {
    const { samples } = view;
    const clockLabel = view.constantVolume
      ? "N  [diavolumes]" : "VCF = V_0/V  [-]";
    const clockOf = (s: Sample): number => view.constantVolume ? s.N : s.vcf;
    const traces: object[] = [];
    if (samples !== null) {
      const x = samples.map(clockOf);
      view.solutes.forEach((s, i) => {
        const ser = view.series[s];
        const c0 = ser?.cb[0];
        if (!ser || c0 === undefined || !(c0 > 0)) return;
        //  n/n_0 from the run: c_b V / (c_b0 V_0).  In constant volume the
        //  volume ratio is one and this is the concentration ratio; in
        //  concentration mode it is not, which is why the volume is carried.
        const y = ser.cb.map((c, k) => {
          const smp = samples[k];
          return smp === undefined || view.V0 === null || !(view.V0 > 0)
            ? NaN : (c * smp.V) / (c0 * view.V0);
        });
        traces.push({
          type: "scatter", mode: "lines", name: `${s}: run`,
          x, y,
          line: { color: PLOT_COLORS.series[i % PLOT_COLORS.series.length],
            width: 2, dash: "solid" },
        });
        //  The hand law on the SAME clock, from the run's own R_0.
        const R0 = view.verdicts.find((v) => v.solute === s)?.R0;
        if (typeof R0 === "number" && Number.isFinite(R0)) {
          const ideal = x.map((cl) => view.constantVolume
            ? Math.exp(-(1 - R0) * cl)
            : Math.pow(cl, -(1 - R0)));
          traces.push({
            type: "scatter", mode: "lines", name: `${s}: constant-R law`,
            x, y: ideal,
            line: { color: PLOT_COLORS.series[i % PLOT_COLORS.series.length],
              width: 1, dash: "dash" },
          });
        }
      });
    }
    figure = (
      <Box style={{ minWidth: 0 }}>
        <Box style={{ minWidth: 0, height: 400 }}>
          <Plot
            data={traces}
            layout={{
              ...darkLayout,
              title: { text: `Retained fraction, ${view.unit}`,
                font: { ...darkLayout.font, size: 14 } },
              xaxis: { ...darkLayout.xaxis, title: { text: clockLabel },
                type: view.constantVolume ? "linear" : "log" },
              yaxis: { ...darkLayout.yaxis,
                title: { text: "n / n_0  [-]" }, type: "log" },
              legend: { ...darkLayout.legend, x: 0.02, y: 0.02,
                xanchor: "left" },
            }}
            useResizeHandler
            style={{ width: "100%", height: "100%" }}
          />
        </Box>
        <Text size="xs" c="dimmed" mt={4}>
          Solid curves: the retained fraction n/n_0 of each solute in the
          engine run, against the clock of the mode set.  Dashed curves: the
          constant-rejection law of the section on constant-rejection
          retention, evaluated at the run&apos;s own initial rejection; no
          value of it is declared.  The horizontal axis is N in constant
          volume and VCF in concentration.
        </Text>
      </Box>
    );
  }

  const figurePanel = (
    <Box>
      {refusal}
      <OriginMark of={["engine", "page"]}
        note="solid curves: the engine's run in this browser (choupoBatch); dashed: this chapter's constant-rejection law at the run's own initial R" />
      <Box style={{ display: "grid", gap: 14, marginTop: 6,
        gridTemplateColumns: "minmax(200px, 250px) 1fr" }}>
        <Stack gap={8}>{controls}</Stack>
        {figure}
      </Box>
    </Box>
  );

  // ---- The examples (only where a run is drawable) -------------------------
  const vessel = view?.vessel;
  const samples = view?.samples ?? null;
  const lastSample = samples?.[samples.length - 1] ?? null;
  const best = view?.scan?.points[view.scan.iMax];
  //  The wash time at the run's own end state and at the optimum, both on
  //  the DECLARED area -- so a case that declares none prints a dash.
  const washTime = (V: number | null, J_LMH: number | null): number | null =>
    V !== null && J_LMH !== null && vessel !== undefined
      && vessel.area !== null
      && Number.isFinite(V) && Number.isFinite(J_LMH) && J_LMH > 0
      ? diafiltrationTime(1, V, vessel.area, J_LMH / LMH_PER_MS) : null;

  const tableHead = view === null ? null : (
    <Table.Thead>
      <Table.Tr>
        <Table.Th>quantity</Table.Th>
        {view.solutes.map((s) => <Table.Th key={s}>{s}</Table.Th>)}
      </Table.Tr>
    </Table.Thead>
  );
  const soluteRow = (label: string, cell: (v: SoluteVerdict) => string) => (
    <Table.Tr key={label}>
      <Table.Td>{label}</Table.Td>
      {view?.verdicts.map((v) => <Table.Td key={v.solute}>{cell(v)}</Table.Td>)}
    </Table.Tr>
  );

  // Example 1: the run's clocks and its permeated volume.
  const exClocks = view === null ? null : (
    <Example n={1} title="Clocks, permeated volume and flux of the run"
      origin={["engine", "page"]}
      originNote="the run's published states; the trapezoid is this chapter's re-quadrature of the written samples">
      <Box style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders style={{ fontSize: 12 }}
          verticalSpacing={2}>
          <Table.Tbody>
            <Table.Tr>
              <Table.Td>V_0 / V at the end [m³]</Table.Td>
              <Table.Td>{fmt(view.V0)} / {fmt(lastSample?.V ?? null)}</Table.Td>
            </Table.Tr>
            <Table.Tr>
              <Table.Td>the run&apos;s clocks: N, VCF</Table.Td>
              <Table.Td>{fmt(view.N)}, {fmt(view.vcf)}</Table.Td>
            </Table.Tr>
            <Table.Tr>
              <Table.Td>
                permeated volume [m³]: integrator state, then the trapezoid
                over the written samples
              </Table.Td>
              <Table.Td>
                {fmt(view.VpermState, 8)} vs {fmt(view.VpermTrapezoid, 8)}
                {view.VpermState !== null && view.VpermTrapezoid !== null
                  && view.VpermState > 0
                  ? `  (${((view.VpermTrapezoid / view.VpermState - 1) * 100)
                    .toFixed(4)} %)` : ""}
              </Table.Td>
            </Table.Tr>
            <Table.Tr>
              <Table.Td>water flux, first and last sample [L/(m²·h)]</Table.Td>
              <Table.Td>
                {fmt(samples?.[0]?.J_LMH ?? null)} →{" "}
                {fmt(lastSample?.J_LMH ?? null)}
              </Table.Td>
            </Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed">
        The permeated volume is an integrated state; the trapezoid beside it
        is the same quantity re-quadratured over the written samples alone.
        The difference is the write mesh, and the engine&apos;s header gives
        the reason the state is the authority (BatchDiafilter.H).
      </Text>
    </Example>
  );

  // Example 2: the closed forms against the engine.
  const exConstant = view === null ? null : (
    <Example n={2} title="Retained fraction at constant rejection, against the run"
      origin={["engine", "page"]}
      originNote="each row names whether the engine published it or this chapter recomputed it">
      <Box style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders style={{ fontSize: 12 }}
          verticalSpacing={2}>
          {tableHead}
          <Table.Tbody>
            {soluteRow("n/n_0 the vessel reached, engine (recovery)",
              (v) => pct(v.recovery))}
            {soluteRow("engine's washoutIdeal (constant volume only)",
              (v) => pct(v.washoutIdeal))}
            {soluteRow("the same law, recomputed by this chapter",
              (v) => pct(v.handIdeal))}
            {soluteRow("constant-R power law on VCF (this chapter's, concentration)",
              (v) => pct(v.handRetainedConc))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed">
        {view.constantVolume
          ? "The engine published the ideal and this chapter recomputed it "
            + "from the same R_0 and N; where the two rows agree, one law is "
            + "quoted twice and not two laws."
          : "In concentration mode the engine publishes no idealization, "
            + "because the washout law is not the law of this mode "
            + "(BatchDiafilter.cpp).  The power-law row is this chapter's own, "
            + "from the engine's R_0 and VCF."}
      </Text>
    </Example>
  );

  // Example 3: the observed rejection moves.
  const exRejection = view === null ? null : (
    <Example n={3} title="Observed rejection along the run"
      origin={["engine", "page"]}
      originNote="R_initial and R_final are the engine's; the direction of the gap is read from them by this chapter">
      <Box style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders style={{ fontSize: 12 }}
          verticalSpacing={2}>
          {tableHead}
          <Table.Tbody>
            {soluteRow("R_obs at t = 0, engine (R_initial)", (v) => fmt(v.R0, 6))}
            {soluteRow("R_obs at the end, engine (R_final)", (v) => fmt(v.R1, 6))}
          </Table.Tbody>
        </Table>
      </Box>
      {view.verdicts.map((v) => {
        const dir = gapDirection(v);
        return dir === null ? null : (
          <Text key={v.solute} size="xs" c="dimmed">
            <Text span fw={600}>{v.solute}:</Text> {dir}.
          </Text>
        );
      })}
    </Example>
  );

  // Example 4: the fouling declaration.
  const exFouling = view === null || vessel === undefined ? null : (
    <Example n={4} title="Fouling declared by the case"
      origin={["engine", "assumption"]}
      originNote="the vessel values and the fouling block are the case's declarations; the permeance ratio is the run's">
      <Text size="sm">
        {vessel.fouling === null
          ? "This run declares no fouling block, so the permeance is the "
            + "membrane record's clean value throughout and the flux moves "
            + "only through the physics of osmotic pressure and "
            + "polarization.  The membrane control selects the twin that "
            + "declares one."
          : `This run declares Hermia's \`${vessel.fouling.law}\` law with `
            + `k = ${fmt(vessel.fouling.k)}.  The case's own required `
            + `reason, verbatim: "${vessel.fouling.reason
              ?? "(none declared; the engine stops on such a block)"}"`}
      </Text>
      {lastSample?.permeanceRatio !== null
        && lastSample?.permeanceRatio !== undefined && (
        <Text size="sm">
          A_eff / A_w at the end: {pct(lastSample.permeanceRatio)}; water flux
          from {fmt(samples?.[0]?.J_LMH ?? null)} to{" "}
          {fmt(lastSample.J_LMH)} L/(m²·h).
        </Text>
      )}
      <VesselNote vessel={vessel} />
    </Example>
  );

  // Example 5: the time of one diavolume.
  const exTime = view === null ? null : (
    <Example n={5} title="Time of one diavolume"
      origin={["engine", "page"]}
      originNote="V and J_w from the run, the area from the case; t = N V / (A J_w) evaluated by this chapter">
      <Box style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders style={{ fontSize: 12 }}
          verticalSpacing={2}>
          <Table.Tbody>
            <Table.Tr>
              <Table.Td>one diavolume at the run&apos;s end state [s]</Table.Td>
              <Table.Td>
                {fmt(washTime(lastSample?.V ?? null,
                  lastSample?.J_LMH ?? null))}
              </Table.Td>
            </Table.Tr>
            <Table.Tr>
              <Table.Td>one diavolume at the marked maximum of Example 6 [s]</Table.Td>
              <Table.Td>
                {fmt(washTime(
                  view.V0 !== null && best !== undefined && best.vcf > 0
                    ? view.V0 / best.vcf : null,
                  best?.J_LMH ?? null))}
              </Table.Td>
            </Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed">
        A dash marks an input the case does not publish: the vessel values
        in Example 4 name each one and the surface it would come from.  The
        second row needs a concentration-mode run with a maximum inside the
        window.
      </Text>
    </Example>
  );

  // Example 6: the construction on the run.
  const cScale = view?.cAxis.scale ?? 1;
  const cUnit = view?.cAxis.unit ?? "";
  const jcUnit = view?.cAxis.productUnit ?? "";
  const optimumTraces: object[] = [];
  if (view !== null && view.scan !== null) {
    const pts = view.scan.points;
    const cs = pts.map((p) => p.c * cScale);
    const vcfs = pts.map((p) => p.vcf);
    optimumTraces.push({
      type: "scatter", mode: "lines",
      name: `C · J_f  (${view.retained ?? ""})`,
      x: cs, y: pts.map((p) => p.Jc * cScale),
      customdata: vcfs,
      hovertemplate:
        `C = %{x:.4g} ${cUnit}<br>C·J_f = %{y:.4g} ${jcUnit}`
        + "<br>VCF = %{customdata:.4g}<extra></extra>",
      line: { color: PLOT_COLORS.accent, width: 2 },
    });
    optimumTraces.push({
      type: "scatter", mode: "lines", yaxis: "y2",
      name: "filtrate flux J_f (right axis)",
      x: cs, y: pts.map((p) => p.J_LMH),
      customdata: vcfs,
      hovertemplate:
        `C = %{x:.4g} ${cUnit}<br>J_f = %{y:.4g} L/(m²·h)`
        + "<br>VCF = %{customdata:.4g}<extra></extra>",
      line: { color: PLOT_COLORS.warm2, width: 1.5, dash: "dot" },
    });
    const bp = pts[view.scan.iMax];
    if (bp !== undefined)
      optimumTraces.push({
        type: "scatter", mode: "markers",
        name: view.scan.interior
          ? "maximum (interior)" : "largest point (at an end)",
        x: [bp.c * cScale], y: [bp.Jc * cScale],
        customdata: [bp.vcf],
        hovertemplate:
          `C = %{x:.4g} ${cUnit}<br>C·J_f = %{y:.4g} ${jcUnit}`
          + "<br>VCF = %{customdata:.4g}<extra></extra>",
        marker: { color: PLOT_COLORS.warm, size: 11, symbol: "diamond" },
      });
  }

  const exOptimum = view === null ? null : (
    <Example n={6} title="Flux-concentration product on the engine's trajectory"
      origin={["engine", "page"]}
      originNote="C and J_f from the run; their product and its maximum are computed by this chapter">
      {view.scan === null ? (
        <Text size="sm" c="dimmed">
          The flux-concentration trade needs a run that sweeps the
          concentration, and a constant-volume wash holds the volume, so the
          retained species barely moves.  In concentration mode the engine
          walks up the concentration axis itself, the product J_w·c is read
          from that trajectory and its maximum is marked.  The curve is a
          concentration run&apos;s flux, with every solute concentrated
          together: during a wash the permeating salts drain away and the
          flux at the same concentration is higher.
        </Text>
      ) : (
        <>
          <Box style={{ minWidth: 0, height: 340 }}>
            <Plot
              data={optimumTraces}
              layout={{
                ...darkLayout,
                margin: { ...darkLayout.margin, r: 56 },
                title: { text: "C · J_f against product concentration, "
                  + "with the flux it is built from",
                  font: { ...darkLayout.font, size: 13 } },
                xaxis: { ...darkLayout.xaxis,
                  title: { text:
                    `product concentration C (${view.retained ?? "—"})`
                    + `  [${cUnit}]` },
                  type: "log" },
                yaxis: { ...darkLayout.yaxis,
                  title: { text: `C · J_f  [${jcUnit}]` } },
                yaxis2: { ...darkLayout.yaxis,
                  title: { text: "J_f  [L/(m²·h)]" },
                  overlaying: "y", side: "right", showgrid: false,
                  automargin: true },
                legend: { ...darkLayout.legend, x: 0.02, y: 0.02,
                  xanchor: "left" },
              }}
              useResizeHandler
              style={{ width: "100%", height: "100%" }}
            />
          </Box>
          <Text size="xs" c="dimmed">
            The abscissa is the product concentration the run publishes; the
            VCF that produced each point is in the hover, because the rig is
            steered by it.  The retained species is chosen from the run as the
            solute with the highest initial rejection: {view.retained ?? "—"}.{" "}
            {view.scan.interior
              ? `The maximum is inside the window this run swept: `
                + `C = ${fmt(best === undefined ? null
                    : best.c * cScale, 4)} ${cUnit} `
                + `(VCF = ${fmt(best?.vcf, 4)}), `
                + `J_f = ${fmt(best?.J_LMH, 4)} L/(m²·h).`
              : "The largest point of this run lies at an end of the "
                + "window, so the run did not bracket an optimum; an end "
                + "point is not a maximum.  A longer or shorter horizon "
                + "moves the window until the product turns over."}
          </Text>
          <Text size="xs" c="dimmed">
            <Text span fw={600}>One buffer.</Text>{" "}
            {view.dfOptimum === null || view.dfOptimum.bracketed
              ? "The construction reads two flux curves and takes the lower "
                + "of their two maxima."
              : `The construction reads two flux curves, the product in its `
                + `starting buffer and in the wash buffer, and takes the `
                + `lower of their two maxima.  This chapter has `
                + `${view.dfOptimum.candidates.length}: `
                + `${view.dfOptimum.candidates[0]?.buffer ?? "—"}.  The `
                + `mark above is that one curve's answer, not the `
                + `two-buffer construction: it is not bracketed, a second `
                + `curve would give a second maximum with the true optimum `
                + `between them, and the conservative rule would take the `
                + `lower.  No case in the corpus declares a second buffer's `
                + `flux behavior, so the curve is not drawn.`}{" "}
            {view.cAxis.converted
              ? `The bench method plots g/L against L/(m²·h), and so does `
                + `the axis above: the run publishes the concentration in `
                + `kmol/m³ and the molar mass of ${view.retained} beside `
                + `it (${fmt(view.cAxis.molarMass, 4)} kg/kmol, this `
                + `run's own), and kmol/m³ × kg/kmol is kg/m³, which is `
                + `g/L.  The factor is the molar mass alone, and a positive `
                + `constant cannot move which point is largest.`
              : "The bench method plots g/L against L/(m²·h).  This run "
                + "published no molar mass for the retained species, so the "
                + "axis is the run's own unit (kmol/m³); the conversion "
                + "would need a number the run cannot supply."}
          </Text>
        </>
      )}
    </Example>
  );

  // Example 7: product loss against the governing group, and the source's example.
  const GROUPS: number[] = [];
  for (let g = 0; g <= 16.0001; g += 0.25) GROUPS.push(g);
  const retainedVerdict = view === null || view.retained === null ? undefined
    : view.verdicts.find((v) => v.solute === view.retained);
  const runR0 = retainedVerdict?.R0 ?? null;
  const runGroup = view !== null && view.vcf !== null && view.vcf > 0
    && view.N !== null ? lossGroup(view.vcf, view.N) : null;
  const lossTraces: object[] = TB032_EXAMPLE.family.map((R, i) => ({
    type: "scatter", mode: "lines", name: `R = ${R}`,
    x: GROUPS, y: lossCurve(R, GROUPS).map((f) => 100 * f),
    line: { color: PLOT_COLORS.series[i % PLOT_COLORS.series.length],
      width: 1.5, dash: "dot" },
  }));
  if (runR0 !== null && Number.isFinite(runR0))
    lossTraces.push({
      type: "scatter", mode: "lines",
      name: `R = ${runR0.toPrecision(4)}: this run's ${view?.retained ?? ""}`,
      x: GROUPS, y: lossCurve(runR0, GROUPS).map((f) => 100 * f),
      line: { color: PLOT_COLORS.accent, width: 2.5 },
    });
  if (runR0 !== null && Number.isFinite(runR0)
    && runGroup !== null && Number.isFinite(runGroup))
    lossTraces.push({
      type: "scatter", mode: "markers", name: "this run",
      x: [runGroup], y: [100 * lossFromGroup(runR0, runGroup)],
      marker: { color: PLOT_COLORS.warm, size: 11, symbol: "diamond" },
    });

  const exLoss = (
    <Example n={7} title="Product loss against the governing group"
      origin={["engine", "page", "reference"]}
      originNote="curves recomputed here from the closed form; the solid curve and the diamond use this run's R and G; the worked example's inputs are Millipore TB032's">
      <Box style={{ minWidth: 0, height: 320 }}>
        <Plot
          data={lossTraces}
          layout={{
            ...darkLayout,
            title: { text: "Product lost against the governing group "
              + "G = ln VCF + N",
              font: { ...darkLayout.font, size: 13 } },
            xaxis: { ...darkLayout.xaxis,
              title: { text: "G = ln VCF + N  [-]" }, range: [0, 16] },
            yaxis: { ...darkLayout.yaxis,
              title: { text: "product lost to the filtrate  [%]" },
              range: [0, 50] },
            legend: { ...darkLayout.legend, x: 0.62, y: 0.05,
              xanchor: "left" },
          }}
          useResizeHandler
          style={{ width: "100%", height: "100%" }}
        />
      </Box>
      <Text size="xs" c="dimmed">
        The dotted family is drawn at the four retentions of the source&apos;s
        own figure, every value recomputed from loss = 1 − exp((R − 1)G).  The
        solid curve is this run&apos;s initial rejection for{" "}
        {view?.retained ?? "—"}, and the diamond is the run: G = ln(
        {fmt(view?.vcf ?? null, 4)}) + {fmt(view?.N ?? null, 4)} ={" "}
        {fmt(runGroup, 4)}.  Between R = 0.99 and R = 0.999 the loss falls
        roughly tenfold at every group.
      </Text>
      {view !== null && (
        <Box style={{ overflowX: "auto" }}>
          <Table withTableBorder withColumnBorders style={{ fontSize: 12 }}
            verticalSpacing={2}>
            <Table.Tbody>
              <Table.Tr>
                <Table.Td>
                  product lost by concentrating to {best !== undefined
                    ? "the marked VCF of Example 6" : "the run's VCF"} and then
                  washing {washN} diavolumes, at constant R
                </Table.Td>
                <Table.Td>
                  {runR0 !== null && Number.isFinite(runR0)
                    && (best?.vcf ?? view.vcf) !== null
                    ? pct(productLoss(runR0, (best?.vcf ?? view.vcf) as number,
                      washN)) : "—"}
                </Table.Td>
              </Table.Tr>
            </Table.Tbody>
          </Table>
          <Text size="xs" c="dimmed">
            The loss row is the composite closed form with the wash length set
            in the controls; it carries the constant-R assumption, and the run
            of Example 3 shows what the rejection did.
          </Text>
        </Box>
      )}
      <Text size="sm" fw={600} mt={6}>
        The source&apos;s worked example, recomputed
      </Text>
      <Box style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders style={{ fontSize: 12 }}
          verticalSpacing={2}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>the process</Table.Th>
              <Table.Th>R</Table.Th>
              <Table.Th>G = ln VCF + N</Table.Th>
              <Table.Th>product lost</Table.Th>
              <Table.Th>old buffer left, exp(−N)</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {tb032Rows().map((r) => (
              <Table.Tr key={r.what}>
                <Table.Td>{r.what}</Table.Td>
                <Table.Td>{r.R}</Table.Td>
                <Table.Td>{r.G.toFixed(4)}</Table.Td>
                <Table.Td>{(100 * r.loss).toFixed(2)} %</Table.Td>
                <Table.Td>{(100 * Math.exp(-r.N)).toFixed(3)} %</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed">
        Inputs are the source&apos;s (VCF = {TB032_EXAMPLE.vcf},
        N = {TB032_EXAMPLE.N}, the shortened wash N = {TB032_EXAMPLE.Ncut},
        a goal of losing less than {(100 * TB032_EXAMPLE.goal).toFixed(0)} %,
        retentions {TB032_EXAMPLE.R} and {TB032_EXAMPLE.Rbetter}); every other
        number in the table is computed from the closed form of the section on
        the governing group.  The source rounds ln 20 to 3 and this chapter
        does not, so the printed figures differ in the third decimal.  The last
        column is the washout law at R = 0, the buffer exchange the wash exists
        to achieve.  Millipore Technical Brief TB032 (Rev. C, 06/03, 03-117),
        &ldquo;Protein Concentration and Diafiltration by Tangential Flow
        Filtration&rdquo;, p. 6.
      </Text>
    </Example>
  );

  // ---- The chapter: one section per quantity or method, titled by it -------
  const exPartial = <PartialRatioExample />;
  const bench = (node: ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: BATCH_MEMBRANE_STEPS.find((st) => st.n === n)!.title,
      pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The controls and the figure stand before their own text: the figure's
    //  top is on the first screen.
    { id: "state", title: BATCH_MEMBRANE_STEPS[0]!.title,
      pieces: [bench(figurePanel), { kind: "step", n: 1 }] },
    section("modes", 2),
    section("clocks", 3, bench(exClocks)),
    section("constant-rejection", 4, bench(exConstant)),
    section("observed-rejection", 5, bench(exRejection)),
    section("fouling", 6, bench(exFouling)),
    section("time", 7, bench(exTime)),
    section("construction", 8, bench(exOptimum)),
    section("governing-group", 9, bench(exLoss), bench(exPartial)),
  ];

  const retainedRecovery = view === null || view.retained === null ? null
    : (view.verdicts.find((v) => v.solute === view.retained)?.recovery ?? null);
  const doc: LessonDoc = {
    form: "handbook",
    title: "Batch membrane filtration: concentration and diafiltration",
    question: BATCH_MEMBRANE_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {view !== null
            ? <>With the controls as set, the engine&apos;s run ends at VCF = {fmt(view.vcf, 4)}
              {" "}and N = {fmt(view.N, 4)}; the retained solute {view.retained ?? "—"} keeps{" "}
              {pct(retainedRecovery)} of its moles.</>
            : <>The engine&apos;s run appears here when the case holds a batch membrane vessel.</>}
        </Text>
        <OriginMark of="engine" />
      </Group>
    ),
    steps: BATCH_MEMBRANE_STEPS, quiz: BATCH_MEMBRANE_QUIZ,
    limits: BATCH_MEMBRANE_LIMITS,
    blocks,
  };
  return <LessonDocument tool="batch-membrane" doc={doc} />;
}

/** Example 8: one make-up ratio between 0 and 1 beside the two modes in turn, two recorded runs of one charge
 *  (bin/curate/record_uf_plant_run.py; the ratio is the one that leaves the same salt in the same volume). */
export function PartialRatioExample(): JSX.Element {
  const a = ENGINE_PLANT, p = a.partial, a0 = a.points[0]!, a1 = a.points[a.points.length - 1]!;
  const lnA = Math.log(a.VCF), lnP = Math.log(p.V_initial_L / p.V_final_L);
  const rows: [string, string, string][] = [
    ["time, h", fmt(engineTimes().t_total_h, 4), fmt(p.t_end_s / 3600, 4)],
    ["volume left, L", fmt(a1.V_L, 4), fmt(p.V_final_L, 4)],
    ["salt left, ppm", fmt(a1.cs_ppm, 4), fmt(p.cs_ppm, 4)],
    ["ln VCF + N", `${fmt(lnA, 4)} + ${fmt(a.diavolumes, 4)} = ${fmt(lnA + a.diavolumes, 4)}`,
      `${fmt(lnP, 4)} + ${fmt(p.diavolumes, 4)} = ${fmt(lnP + p.diavolumes, 4)}`],
    ["wash water, kg", fmt(a.m_DF_kg, 4), fmt(p.m_DF_kg, 4)],
    ["permeate, L", fmt(a1.V_perm_L, 4), fmt(p.V_perm_L, 4)],
  ];
  return (
    <Box p="xs" data-example={8} style={{ ...CARD, minWidth: 0 }}>
      <Title order={5}>Example 8. A make-up ratio between 0 and 1</Title>
      <Box mt={4} mb={4}>
        <OriginMark of={["engine", "page"]} run={enginePlantOrigin()}
          note="two runs of diafilter05_peg_nacl_one_run, as shipped and with one ratio from start to end; ln VCF + N is this chapter's sum of two engine values" />
      </Box>
      <Stack gap={6}>
        <Text size="sm">
          One charge, {fmt(a0.V_L, 4)} L with {fmt(a0.C_gL, 3)} g/L of polymer and {fmt(a0.cs_ppm, 4)} ppm of salt on {fmt(a.area_m2, 4)} m²,
          is brought to one product in two ways: at a make-up ratio α of 0 and then of 1, or at α = {p.ratio} from the first second to the last.
        </Text>
        <Box style={{ overflowX: "auto" }}>
          <Table withTableBorder withColumnBorders style={{ fontSize: 12 }} verticalSpacing={2}>
            <Table.Thead><Table.Tr>
              <Table.Th>quantity</Table.Th><Table.Th>0, then 1</Table.Th><Table.Th>{p.ratio} throughout</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {rows.map(([q, x, y]) => <Table.Tr key={q}><Table.Td>{q}</Table.Td><Table.Td>{x}</Table.Td><Table.Td>{y}</Table.Td></Table.Tr>)}
            </Table.Tbody>
          </Table>
        </Box>
        <Text size="sm">
          The governing group is the same to {fmt(Math.abs((lnP + p.diavolumes) / (lnA + a.diavolumes) - 1) * 100, 1)} %, so the salt left is the same.
          The water is not: the partial ratio uses {fmt(p.m_DF_kg / a.m_DF_kg, 2)} times as much.  A diavolume costs the volume that stands in the
          vessel when it is delivered, {fmt(a.V_r_L, 4)} L once the batch is concentrated and up to {fmt(a0.V_L, 4)} L before.  By hand,
          dV = −(1 − α) Q_p dt and dN = α Q_p dt/V give N = α/(1 − α) ln VCF = {fmt((p.ratio / (1 - p.ratio)) * lnP, 4)}, and the vessel
          shrinks 1/(1 − α) = {fmt(1 / (1 - p.ratio), 3)} times more slowly than at α = 0.
        </Text>
        <Text size="sm">
          What the partial ratio gives in exchange is a gentler path: the polymer reaches its highest concentration only at the end, instead of
          standing at it for the {fmt(engineTimes().t_DF_h, 2)} h of the wash.
        </Text>
      </Stack>
    </Box>
  );
}

/** Where each vessel number came from, and which are unavailable. */
function VesselNote({ vessel }: { vessel: VesselDeclaration }): JSX.Element {
  return (
    <Text size="xs" c="dimmed" mt={4}>
      Vessel, read from the case: mode = {vessel.mode ?? "—"}, membrane ={" "}
      {vessel.membrane ?? "—"}, transport = {vessel.transport ?? "—"},
      A = {fmt(vessel.area, 4)} m², TMP = {fmt(
        vessel.tmp === null ? null : vessel.tmp / 1e5, 4)} bar,
      k_film = {fmt(vessel.kFilm, 4)} m/s, ρ from the property dictionary (the package&apos;s)
      {" "}(system/flowsheetDict, operation {"{}"} of the unit).
      {vessel.missing.length > 0 && (
        <>
          {" "}Unavailable and never defaulted: {vessel.missing.join("; ")}.
        </>
      )}
    </Text>
  );
}
