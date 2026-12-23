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
  SlePairTool -- the chapter "Pair parameters from the solubility of a
  solid" (a handbook chapter, docs/design/c535-handbook-chapter.md; DEV.md 4c
  C316): a binary NRTL pair obtained INDIRECTLY, from how much of a solid a
  solvent dissolves.

  WHAT THE ENGINE COMPUTES AND WHAT THIS CHAPTER COMPUTES.  The engine
  evaluates the saturation condition of a solid for ICE (choupoProps,
  phaseSplitScan on the bundled case phaseSplit01_freeze_water_ethanol, run
  in the browser): Example 1 sets its printed numbers beside the relation of
  step 1.  The engine has no operation that turns the measured solubility of
  a molecular solid into an activity coefficient or fits a pair to it
  (src/propertyOps/FitParameters.cpp reads vapour-liquid and liquid-liquid
  evidence), so the benzoic-acid arithmetic and the regression are this
  chapter's (slePairMath.ts, pure and tested) and are marked `page`; the
  measurements are cited (slePairData.ts).  Its NRTL is the engine's loop
  transcribed and held to the engine's printed gamma by tests/slePair.test.ts.

  Charts are inline SVG (the EpsilonNtuTool / PinchCompositeTool precedent):
  the plotly bundle cannot load outside a browser, and the render test draws
  this chapter with react-dom/server.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import {
  Box, Group, NumberInput, SegmentedControl, Select, Stack, Table, Text, Title,
} from "@mantine/core";

import { useStore } from "../../state/store.js";
import { DEFAULT_PREFS, formatSig } from "../../state/displayUnits.js";
import { useMethodRun } from "../../case/methodRun.js";
import { SortTh, useSortable } from "../SortableTable.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import { SLE_LIMITS, SLE_OPENING, SLE_QUIZ, SLE_STEPS } from "./slePairLesson.js";
import {
  CP_CRYSTAL, CP_LIQUID, FUSION_WANG, FUSION_YANG, ICE_CSV, ICE_WITNESS, SOLVENTS, WATER_FUSION,
  type SolidFusion, type SolventSeries,
} from "./slePairData.js";
import {
  aard, checkPoints, dCpTerm, deltaCpAt, fitPair, gammaFromSolubility, iceRows, lnGammaBinary,
  lnIdealSolubility, predictSolubility, R_GAS, splitHeldOut,
  type BinaryPair, type Fusion,
} from "./slePairMath.js";

const BORDER = "var(--mantine-color-default-border)";

// ---- A small SVG plot ------------------------------------------------------------

interface Series {
  name: string;
  pts: readonly [number, number][];
  kind: "line" | "dash" | "dot" | "ring";
  color: string;
}

function niceTicks(lo: number, hi: number, n = 5): number[] {
  const span = hi - lo;
  if (!(span > 0)) return [lo];
  const raw = span / n;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-12 * span; v += step) out.push(v);
  return out;
}

export function SvgPlot({ series, xLabel, yLabel, sig, band, height = 260 }: {
  series: readonly Series[];
  xLabel: string;
  yLabel: string;
  sig: number;
  /** a shaded x-interval (the measured window) */
  band?: [number, number];
  height?: number;
}): JSX.Element {
  const W = 560, H = height, L = 62, Rm = 12, T = 12, B = 44;
  const all = series.flatMap((s) => s.pts).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
  const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (!(x1 > x0)) { x0 -= 1; x1 += 1; }
  if (!(y1 > y0)) { y0 -= 1; y1 += 1; }
  const py = 0.05 * (y1 - y0); y0 -= py; y1 += py;
  const X = (v: number) => L + ((v - x0) / (x1 - x0)) * (W - L - Rm);
  const Y = (v: number) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
  return (
    <Box>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`${yLabel} against ${xLabel}`}
        style={{ maxWidth: W, display: "block" }}>
        {band && (
          <rect x={X(Math.max(band[0], x0))} y={T} width={Math.max(0, X(Math.min(band[1], x1)) - X(Math.max(band[0], x0)))}
            height={H - T - B} fill="var(--mantine-color-gray-5)" opacity={0.15} />
        )}
        <line x1={L} y1={H - B} x2={W - Rm} y2={H - B} stroke="currentColor" opacity={0.5} />
        <line x1={L} y1={T} x2={L} y2={H - B} stroke="currentColor" opacity={0.5} />
        {niceTicks(x0, x1).map((v) => (
          <g key={`x${v}`}>
            <line x1={X(v)} y1={H - B} x2={X(v)} y2={H - B + 4} stroke="currentColor" opacity={0.5} />
            <text x={X(v)} y={H - B + 16} fontSize={10} textAnchor="middle" fill="currentColor">{formatSig(v, sig)}</text>
          </g>
        ))}
        {niceTicks(y0, y1).map((v) => (
          <g key={`y${v}`}>
            <line x1={L - 4} y1={Y(v)} x2={L} y2={Y(v)} stroke="currentColor" opacity={0.5} />
            <text x={L - 6} y={Y(v) + 3} fontSize={10} textAnchor="end" fill="currentColor">{formatSig(v, sig)}</text>
          </g>
        ))}
        <text x={(L + W - Rm) / 2} y={H - 8} fontSize={11} textAnchor="middle" fill="currentColor">{xLabel}</text>
        <text x={14} y={(T + H - B) / 2} fontSize={11} textAnchor="middle" fill="currentColor"
          transform={`rotate(-90 14 ${(T + H - B) / 2})`}>{yLabel}</text>
        {series.map((s) => {
          const ok = s.pts.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
          if (s.kind === "line" || s.kind === "dash") {
            const d = ok.map(([x, y], i) => `${i ? "L" : "M"}${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join("");
            return <path key={s.name} d={d} fill="none" stroke={s.color} strokeWidth={1.8}
              strokeDasharray={s.kind === "dash" ? "5 4" : undefined} />;
          }
          return (
            <g key={s.name}>
              {ok.map(([x, y], i) => (
                <circle key={i} cx={X(x)} cy={Y(y)} r={3.6}
                  fill={s.kind === "dot" ? s.color : "none"} stroke={s.color} strokeWidth={1.5} />
              ))}
            </g>
          );
        })}
      </svg>
      <Group gap={12} mt={2}>
        {series.map((s) => (
          <Group key={s.name} gap={4}>
            <svg width={22} height={10} aria-hidden="true">
              {s.kind === "line" || s.kind === "dash"
                ? <line x1={0} y1={5} x2={22} y2={5} stroke={s.color} strokeWidth={2}
                    strokeDasharray={s.kind === "dash" ? "5 3" : undefined} />
                : <circle cx={11} cy={5} r={3.5} fill={s.kind === "dot" ? s.color : "none"} stroke={s.color} />}
            </svg>
            <Text size="xs">{s.name}</Text>
          </Group>
        ))}
      </Group>
    </Box>
  );
}

const C_MEAS = "var(--mantine-color-blue-6)";
const C_HELD = "var(--mantine-color-orange-6)";
const C_IDEAL = "var(--mantine-color-gray-6)";
const C_FIT = "var(--mantine-color-teal-6)";
const C_ALT = "var(--mantine-color-grape-6)";

// ---- The page's computation, in one place ------------------------------------------

export const ALPHA_FAMILY = [0.1, 0.2, 0.3, 0.47] as const;
export const T_OTHER_END = 320;

export interface SleState {
  solvent: SolventSeries;
  fusion: SolidFusion;
  alpha: number;
}

/** Everything the Experiment moment shows for one choice of solvent, fusion
 *  data and alpha -- pure, so the render test and the page read one result. */
export function computeSle({ solvent, fusion, alpha }: SleState) {
  const s: Fusion = { Tfus: fusion.Tfus, dHfus: fusion.dHfus };
  const { train, held } = splitHeldOut(solvent.points);
  const gTrain = gammaFromSolubility(train, s);
  const fit = fitPair(gTrain, alpha);
  const inSample = checkPoints(train, fit.pair, s);
  const heldOut = checkPoints(held, fit.pair, s);
  const Ts = solvent.points.map((p) => p.T);
  const Tmin = Math.min(...Ts), Tmax = Math.max(...Ts);
  const curve: [number, number][] = [], extrap: [number, number][] = [], ideal: [number, number][] = [];
  for (let k = 0; k <= 40; ++k) {
    const T = Tmin + (Tmax - Tmin) * k / 40;
    curve.push([1000 / T, Math.log(predictSolubility(T, fit.pair, s).x1)]);
  }
  for (let k = 0; k <= 30; ++k) {
    const T = Tmax + (s.Tfus - 0.5 - Tmax) * k / 30;
    extrap.push([1000 / T, Math.log(predictSolubility(T, fit.pair, s).x1)]);
  }
  for (const T of [Math.min(Tmin, 270), s.Tfus]) ideal.push([1000 / T, lnIdealSolubility(T, s)]);
  // the other end: equally good fits that disagree where nothing was measured
  const half = solvent.points.slice(0, Math.ceil(solvent.points.length / 2));
  const others: { label: string; pair: BinaryPair; rms: number; fittedOn: string }[] = [];
  for (const a of ALPHA_FAMILY) {
    const f = fitPair(gTrain, a);
    others.push({ label: `α = ${a}`, pair: f.pair, rms: f.rmsLnGamma, fittedOn: "fitted points" });
  }
  const fCold = fitPair(gammaFromSolubility(half, s), alpha);
  others.push({ label: `cold half only, α = ${alpha}`, pair: fCold.pair, rms: fCold.rmsLnGamma,
    fittedOn: `the ${half.length} coldest points` });
  const Tmid = 0.5 * (Tmin + Tmax);
  const Thot = Math.min(370, s.Tfus - 5);
  const otherEnd = others.map((o) => {
    const mid = predictSolubility(Tmid, o.pair, s), hot = predictSolubility(Thot, o.pair, s);
    return {
    ...o,
    xMid: mid.x1,
    xHot: hot.x1,
    /** more than one saturated liquid at either T: the pair predicts a liquid-liquid split */
    split: mid.roots > 1 || hot.roots > 1,
    lnG2inf: lnGammaBinary(1, T_OTHER_END, o.pair)[1],
    aardAll: aard(checkPoints(solvent.points, o.pair, s)),
    };
  });
  return { s, train, held, fit, inSample, heldOut, curve, extrap, ideal, Tmin, Tmax, Tmid, Thot, otherEnd };
}

/** The measured point of a series nearest a temperature. */
export function nearest(series: SolventSeries, T: number) {
  return series.points.reduce((b, p) => (Math.abs(p.T - T) < Math.abs(b.T - T) ? p : b));
}


// ---- The chapter -----------------------------------------------------------------------

const CARD = { border: `1px solid ${BORDER}`, borderRadius: 6 } as const;

/** A worked example: headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

const numOrNull = (v: string | number): number | null =>
  (typeof v === "number" && Number.isFinite(v)) ? v
    : (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);

function PanTable({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder withColumnBorders fz="xs" mt={6}>{children}</Table>
    </Box>
  );
}

/** The measured point of each of the four series nearest a temperature. */
export function solventsNear(T: number, s: Fusion) {
  return SOLVENTS.map((v) => {
    const p = nearest(v, T);
    const xid = Math.exp(lnIdealSolubility(p.T, s));
    return { id: v.id, label: v.label, T: p.T, x1: p.x1, xIdeal: xid, gamma1: xid / p.x1 };
  });
}

/** Example 7: the melting point of the solid raised by 10 K with the pair kept. */
export function meltingShift(pair: BinaryPair, s: Fusion, dT = 10) {
  const hi: Fusion = { ...s, Tfus: s.Tfus + dT };
  return {
    idealBefore: Math.exp(lnIdealSolubility(298.15, s)), idealAfter: Math.exp(lnIdealSolubility(298.15, hi)),
    xBefore: predictSolubility(298.15, pair, s).x1, xAfter: predictSolubility(298.15, pair, hi).x1,
  };
}

export function SlePairTool(): JSX.Element {
  const prefs = useStore((s) => s.displayPrefs) ?? DEFAULT_PREFS;
  const sig = prefs.sigFigs ?? 3;
  const g = (v: number) => formatSig(v, sig);
  const [solventId, setSolventId] = useState<SolventSeries["id"]>("acetone");
  const [fusionId, setFusionId] = useState<"wang" | "yang">("wang");
  const [alphaIn, setAlphaIn] = useState<string | number>(0.3);
  const [iceT, setIceT] = useState<string | null>("258.15");
  const alpha = Math.min(0.6, Math.max(0.05, numOrNull(alphaIn) ?? 0.3));
  const solvent = SOLVENTS.find((v) => v.id === solventId)!;
  const fusion: SolidFusion = fusionId === "wang" ? FUSION_WANG : FUSION_YANG;
  const r = useMemo(() => computeSle({ solvent, fusion, alpha }), [solvent, fusion, alpha]);
  const sFus: Fusion = { Tfus: fusion.Tfus, dHfus: fusion.dHfus };
  const dcp = deltaCpAt(fusion.Tfus, CP_CRYSTAL, CP_LIQUID);

  // ---- the engine's ice, run in the browser ----------------------------------------
  const run = useMethodRun(ICE_WITNESS, [], "freeze", "choupoProps");
  const live = { mode: "live" as const, case: ICE_WITNESS, busy: run.busy, runKey: "freeze" };
  const ice = useMemo(() => {
    const csv = Object.entries(run.result?.csvFiles ?? {}).find(([k]) => k.endsWith(ICE_CSV))?.[1];
    return csv ? iceRows(csv) : [];
  }, [run.result]);
  const iceRow = ice.find((x) => x.T.toFixed(2) === iceT) ?? null;

  // ---- the plots --------------------------------------------------------------------
  const COLORS = [C_MEAS, C_FIT, C_ALT, C_HELD];
  const understandSeries: Series[] = [
    { name: "ideal solubility (every solvent)", kind: "line", color: C_IDEAL,
      pts: [270, fusion.Tfus].map((T) => [1000 / T, lnIdealSolubility(T, sFus)] as [number, number]) },
    ...SOLVENTS.map((v, i) => ({
      name: v.label, kind: "dot" as const, color: COLORS[i]!,
      pts: v.points.map((p) => [1000 / p.T, Math.log(p.x1)] as [number, number]),
    })),
  ];
  const gammaSeries: Series[] = SOLVENTS.map((v, i) => ({
    name: v.label, kind: "dot" as const, color: COLORS[i]!,
    pts: gammaFromSolubility(v.points, sFus).map((p) => [p.T, Math.log(p.gamma1)] as [number, number]),
  }));

  type Row = { T: number; x1: number; gMeas: number; gModel: number; xPred: number; dev: number; role: string };
  const rows: Row[] = useMemo(() => {
    const heldSet = new Set(r.held);
    return solvent.points.map((p) => {
      const lnXid = lnIdealSolubility(p.T, r.s);
      const gModel = Math.exp(lnGammaBinary(p.x1, p.T, r.fit.pair)[0]);
      const xPred = predictSolubility(p.T, r.fit.pair, r.s).x1;
      return { T: p.T, x1: p.x1, gMeas: Math.exp(lnXid) / p.x1, gModel, xPred,
        dev: 100 * (xPred - p.x1) / p.x1, role: heldSet.has(p) ? "held out" : "fitted" };
    });
  }, [r, solvent]);
  const sortable = useSortable(rows, {
    T: (x: Row) => x.T, x1: (x: Row) => x.x1, gMeas: (x: Row) => x.gMeas, gModel: (x: Row) => x.gModel,
    xPred: (x: Row) => x.xPred, dev: (x: Row) => x.dev, role: (x: Row) => x.role,
  });
  const cpRows = solvent.points.map((p) => ({ T: p.T, term: dCpTerm(p.T, { ...sFus, dCp: dcp.dCp }) }));
  const otherSeries: Series[] = r.otherEnd.map((o, i) => ({
    name: `ln γ₂, ${o.label}`, kind: i === r.otherEnd.length - 1 ? "dash" : "line",
    color: [C_FIT, C_MEAS, C_IDEAL, C_HELD, C_ALT][i % 5]!,
    pts: Array.from({ length: 41 }, (_, k) => {
      const x1 = k / 40;
      return [x1, lnGammaBinary(x1, T_OTHER_END, o.pair)[1]] as [number, number];
    }),
  }));
  const xs = solvent.points.map((p) => p.x1);

  // ---- the figure, drawn at once, with its controls -----------------------------------
  const fitBench = (
    <Stack gap="xs" data-fit-bench="">
      <Group gap={12} align="flex-end" wrap="wrap" data-fit-controls="">
        <Box>
          <Text size="xs" fw={600}>solvent</Text>
          <SegmentedControl size="xs" value={solventId} onChange={(v) => setSolventId(v as SolventSeries["id"])}
            data={SOLVENTS.map((v) => ({ label: v.label, value: v.id }))} />
        </Box>
        <Box>
          <Text size="xs" fw={600}>fusion data of the solid</Text>
          <SegmentedControl size="xs" value={fusionId} onChange={(v) => setFusionId(v as "wang" | "yang")}
            data={[{ label: FUSION_WANG.label, value: "wang" }, { label: FUSION_YANG.label, value: "yang" }]} />
        </Box>
        <NumberInput size="xs" w={120} label="α (NRTL)" value={alphaIn} onChange={setAlphaIn}
          min={0.05} max={0.6} step={0.05} decimalScale={2} />
      </Group>
      <Box>
        <OriginMark of={["reference", "page"]} note="points: Long et al. 2010; curves: this chapter's arithmetic" />
        <SvgPlot sig={sig} xLabel="1000 / T  [1/K]" yLabel="ln x₁" series={[
          { name: "ideal", kind: "line", color: C_IDEAL, pts: r.ideal },
          { name: "NRTL fit, measured range", kind: "line", color: C_FIT, pts: r.curve },
          { name: "NRTL fit, extrapolated to T_fus", kind: "dash", color: C_FIT, pts: r.extrap },
          { name: "fitted points", kind: "dot", color: C_MEAS, pts: r.train.map((p) => [1000 / p.T, Math.log(p.x1)]) },
          { name: "held-out points", kind: "ring", color: C_HELD, pts: r.held.map((p) => [1000 / p.T, Math.log(p.x1)]) },
        ]} />
      </Box>
      <Box data-fit-result="">
        <OriginMark of={["page", "reference", "assumption"]} assumed={`α = ${g(alpha)}; ${fusion.label}`}
          note={`fitted to ${r.train.length} of ${solvent.points.length} points of Long et al. 2010 (${solvent.label})`} />
        <Table withTableBorder fz="sm" mt={6}>
          <Table.Tbody>
            <Table.Tr><Table.Td>b₁₂ / K</Table.Td><Table.Td>{g(r.fit.pair.b12)}</Table.Td>
              <Table.Td>b₂₁ / K</Table.Td><Table.Td>{g(r.fit.pair.b21)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>in-sample rms of ln γ₁ ({r.train.length} points)</Table.Td><Table.Td>{g(r.fit.rmsLnGamma)}</Table.Td>
              <Table.Td>α</Table.Td><Table.Td>{g(alpha)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>in-sample mean |Δx₁|/x₁</Table.Td><Table.Td>{g(100 * aard(r.inSample))} %</Table.Td>
              <Table.Td>held-out mean |Δx₁|/x₁ ({r.held.length} points)</Table.Td><Table.Td>{g(100 * aard(r.heldOut))} %</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
        <Text size="xs" c="dimmed" mt={4}>
          In-sample: the points the fit used.  Held-out: every fourth point, predicted only.  The held-out
          points lie inside the measured temperature range and therefore test interpolation.
        </Text>
      </Box>
    </Stack>
  );

  // ---- Example 1: ice, the engine --------------------------------------------------------
  const iceWater = iceRow ? Math.exp(lnIdealSolubility(iceRow.T, WATER_FUSION)) : null;
  const exampleIce = (
    <Example n={1} title="Saturation condition of ice in aqueous ethanol">
      <OriginMark of={["engine", "page", "reference"]} run={live}
        arithmetic={`exp(−ΔH_fus/R (1/T − 1/T_t)) with ΔH_fus = ${WATER_FUSION.dHfus} J/mol and T_t = ${WATER_FUSION.Tfus} K`}
        note={`the liquor's composition, γ_w x_w and the engine's saturation value aEq are rows of ${ICE_CSV} from the engine's phaseSplitScan on ${ICE_WITNESS}; the water data are those of ${WATER_FUSION.record}`} />
      <Text size="sm">
        Water (1) crystallises as ice from a liquor of water and ethanol, cooled from 0 to −20 °C at 1 atm; the
        engine solves one isothermal flash at each temperature with the NRTL pair of the catalogue.  Where ice
        is present the liquor sits on the saturation line derived above with the solid pure and the solvent
        ethanol.
      </Text>
      <Select size="xs" w={200} label="temperature of the flash, K" allowDeselect={false}
        data={ice.filter((x) => x.solidFraction > 0).map((x) => x.T.toFixed(2))}
        value={iceT} onChange={setIceT} disabled={ice.length === 0} />
      {iceRow && iceWater !== null ? (
        <Text size="sm" data-example-ice="">
          T = {iceRow.T.toFixed(2)} K: the liquor holds x_w = {g(iceRow.xWater)} of water and the engine's
          γ_w x_w = {g(iceRow.aWater)}, hence γ_w = {g(iceRow.aWater / iceRow.xWater)}.  The relation of the next section
          without the heat-capacity term gives exp(−ΔG_fus/RT) = {g(iceWater)}; the engine prints {g(iceRow.aEq)}{" "}
          as its own saturation value, which is the ice law of Murphy and Koop (2005, eqs. 7 and 10: vapour-pressure ratio of ice
          to supercooled water, carrying the heat-capacity term).  The two differ by {g(Math.abs(iceWater - iceRow.aEq))} and the solid
          fraction at this temperature is {g(iceRow.solidFraction)}.
        </Text>
      ) : (
        <Text size="sm" c="dimmed">
          {run.err ?? "The example is evaluated when the engine's run of the scan has arrived."}
        </Text>
      )}
    </Example>
  );

  // ---- Example 2: Gibbs energy of fusion ----------------------------------------------------
  const lnWith = lnIdealSolubility(298.15, { ...sFus, dCp: dcp.dCp }, true);
  const lnWithout = lnIdealSolubility(298.15, sFus);
  const exampleFusion = (
    <Example n={2} title="Gibbs energy of fusion of benzoic acid at 298.15 K">
      <OriginMark of={["reference", "page"]}
        arithmetic="ΔG_fus = −R T × [the right-hand side of step 2]; the two terms evaluated separately"
        note={`${fusion.label}: T_fus ${g(fusion.Tfus)} K, ΔH_fus ${g(fusion.dHfus / 1000)} kJ/mol; ΔC_p from lines through Yang et al. 2012`} />
      <Text size="sm" data-example-fusion="">
        Enthalpy term: −ΔH_fus/R (1/T − 1/T_fus) = {g(lnWithout)}, so ΔG_fus = {g(-R_GAS * 298.15 * lnWithout / 1000)} kJ/mol
        without the heat-capacity term.  With ΔC_p = {g(dcp.dCp)} J/(mol·K) the second term adds {g(lnWith - lnWithout)} to
        the logarithm, and ΔG_fus becomes {g(-R_GAS * 298.15 * lnWith / 1000)} kJ/mol.
      </Text>
    </Example>
  );

  // ---- Example 3: ideal solubility, two laboratories -------------------------------------------
  const exampleIdeal = (
    <Example n={3} title="Ideal solubility of benzoic acid from two laboratories">
      <OriginMark of={["reference", "page"]}
        arithmetic="x_id = exp(−ΔH_fus/R (1/T − 1/T_fus))"
        note="the fusion data are the two laboratories' measurements; the evaluation is this chapter's" />
      <PanTable>
        <Table.Thead><Table.Tr>
          <Table.Th>laboratory</Table.Th><Table.Th>T_fus (K)</Table.Th><Table.Th>ΔH_fus (kJ/mol)</Table.Th>
          <Table.Th>x_id at 298.15 K</Table.Th><Table.Th>x_id at 323.15 K</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {[FUSION_WANG, FUSION_YANG].map((f) => (
            <Table.Tr key={f.label}>
              <Table.Td>{f.label}</Table.Td><Table.Td>{g(f.Tfus)}</Table.Td><Table.Td>{g(f.dHfus / 1000)}</Table.Td>
              <Table.Td>{g(Math.exp(lnIdealSolubility(298.15, f)))}</Table.Td>
              <Table.Td>{g(Math.exp(lnIdealSolubility(323.15, f)))}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Box>
        <SvgPlot sig={sig} xLabel="1000 / T  [1/K]" yLabel="ln x₁" series={understandSeries} height={240} />
        <Text size="xs" c="dimmed" mt={2}>
          The straight line is the ideal solubility of the selected laboratory's data; it reaches ln x₁ = 0
          at the melting point.  A point above it dissolves more than ideally (γ₁ &lt; 1), a point below it less
          (γ₁ &gt; 1).
        </Text>
      </Box>
    </Example>
  );

  // ---- Example 4: the heat-capacity term at each measured temperature ------------------------------
  const exampleCp = (
    <Example n={4} title={`Heat-capacity term at each measured temperature (${solvent.label})`}>
      <OriginMark of={["reference", "page"]}
        arithmetic="(ΔC_p/R)(T_fus/T − 1 + ln(T/T_fus)); factor = its exponential"
        note={`Cp lines through Yang et al. 2012: crystal ${g(dcp.cpS)}, liquid ${g(dcp.cpL)} J/(mol·K) at ${g(fusion.Tfus)} K; ΔC_p = ${g(dcp.dCp)} J/(mol·K)`} />
      <PanTable>
        <Table.Thead><Table.Tr><Table.Th>T (K)</Table.Th><Table.Th>term added to ln x₁ⁱᵈ</Table.Th><Table.Th>factor on x₁ⁱᵈ</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody data-dcp-table="">
          {cpRows.map((c) => (
            <Table.Tr key={c.T}><Table.Td>{g(c.T)}</Table.Td><Table.Td>{g(c.term)}</Table.Td><Table.Td>{g(Math.exp(c.term))}</Table.Td></Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
    </Example>
  );

  // ---- Example 5: gamma of the four solvents -------------------------------------------------------------
  const near = solventsNear(298.15, sFus);
  const exampleGamma = (
    <Example n={5} title="Activity coefficient of benzoic acid in four solvents near 298 K">
      <OriginMark of={["reference", "page"]}
        arithmetic="γ₁ = x₁ⁱᵈ/x₁ at the measured point nearest 298.15 K"
        note="measured: Long et al. 2010 (one article, one method); ideal solubility and γ₁: this chapter's arithmetic" />
      <PanTable>
        <Table.Thead><Table.Tr>
          <Table.Th>solvent</Table.Th><Table.Th>T (K)</Table.Th><Table.Th>x₁ measured</Table.Th>
          <Table.Th>x₁ ideal</Table.Th><Table.Th>γ₁</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody data-rank-table="">
          {near.map((q) => (
            <Table.Tr key={q.id}>
              <Table.Td>{q.label}</Table.Td><Table.Td>{q.T.toFixed(2)}</Table.Td><Table.Td>{g(q.x1)}</Table.Td>
              <Table.Td>{g(q.xIdeal)}</Table.Td><Table.Td>{g(q.gamma1)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="xs" c="dimmed">
        The solid alone decides the ideal column: it differs from row to row only because the measured
        temperatures differ a little.  The larger γ₁, the smaller the solubility; 2-propanol and acetone
        dissolve practically the same near 298 K, and their order is that of the two temperatures.
      </Text>
      <SvgPlot sig={sig} xLabel="T  [K]" yLabel="ln γ₁" series={gammaSeries} height={220} />
    </Example>
  );

  // ---- Example 6: the fit beside the measurement ------------------------------------------------------------
  const exampleFit = (
    <Example n={6} title={`Fitted pair beside the measurements (${solvent.label})`}>
      <OriginMark of={["page", "reference", "assumption"]} assumed={`α = ${g(alpha)}; ${fusion.label}`}
        note={`each row: the measurement of Long et al. 2010, the γ₁ it gives, the NRTL value of the fitted pair and the solubility the pair predicts`} />
      <PanTable>
        <Table.Thead><Table.Tr>
          <SortTh s={sortable} k="T">T (K)</SortTh>
          <SortTh s={sortable} k="x1">x₁ measured</SortTh>
          <SortTh s={sortable} k="gMeas">γ₁ from data</SortTh>
          <SortTh s={sortable} k="gModel">γ₁ NRTL</SortTh>
          <SortTh s={sortable} k="xPred">x₁ predicted</SortTh>
          <SortTh s={sortable} k="dev">Δx₁/x₁ (%)</SortTh>
          <SortTh s={sortable} k="role">role</SortTh>
        </Table.Tr></Table.Thead>
        <Table.Tbody data-residual-table="">
          {sortable.rows.map((x: Row) => (
            <Table.Tr key={x.T}>
              <Table.Td>{g(x.T)}</Table.Td><Table.Td>{g(x.x1)}</Table.Td><Table.Td>{g(x.gMeas)}</Table.Td>
              <Table.Td>{g(x.gModel)}</Table.Td><Table.Td>{g(x.xPred)}</Table.Td><Table.Td>{g(x.dev)}</Table.Td>
              <Table.Td>{x.role}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="xs" c="dimmed">
        Residuals that scatter about zero show that the form of the model follows the data; a run of one
        sign shows that it cannot, whatever the parameters (cyclohexane).
      </Text>
    </Example>
  );

  // ---- Example 7: a solid that melts 10 K higher -----------------------------------------------------------------
  const acetonePair = useMemo(() => computeSle({ solvent: SOLVENTS.find((v) => v.id === "acetone")!, fusion, alpha }).fit.pair,
    [fusion, alpha]);
  const shift = meltingShift(acetonePair, sFus);
  const exampleShift = (
    <Example n={7} title="Solubility in acetone of a solid that melts 10 K higher">
      <OriginMark of={["page", "assumption"]} assumed="the acetone pair of the controls kept; ΔH_fus kept; T_fus + 10 K"
        arithmetic="the saturation condition solved for x₁ with T_fus raised"
        note="the pair is a property of the solvent and the solute; the melting point enters only through the ideal solubility" />
      <Text size="sm" data-example-shift="">
        At 298.15 K the ideal solubility changes from {g(shift.idealBefore)} to {g(shift.idealAfter)} and the
        solubility predicted with the acetone pair from {g(shift.xBefore)} to {g(shift.xAfter)}, a fall of{" "}
        {g(100 * (1 - shift.xAfter / shift.xBefore))} %.
      </Text>
    </Example>
  );

  // ---- Example 8: the other end ---------------------------------------------------------------------------------
  const exampleEnd = (
    <Example n={8} title={`Pairs that agree on the measurements and part elsewhere (${solvent.label})`}>
      <OriginMark of={["page", "reference"]}
        note={`each row fitted to measurements of Long et al. 2010 (${solvent.label}); ${g(r.Tmid)} K lies inside the data, ${g(r.Thot)} K outside`} />
      <Box data-other-end="">
        <PanTable>
          <Table.Thead><Table.Tr>
            <Table.Th>fit</Table.Th><Table.Th>in-sample rms ln γ₁</Table.Th>
            <Table.Th>mean |Δx₁|/x₁, all points (%)</Table.Th>
            <Table.Th>x₁ at {g(r.Tmid)} K</Table.Th><Table.Th>x₁ at {g(r.Thot)} K</Table.Th>
            <Table.Th>γ₂^∞ at {T_OTHER_END} K</Table.Th>{r.otherEnd.some((o) => o.split) && <Table.Th>note</Table.Th>}
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {r.otherEnd.map((o) => (
              <Table.Tr key={o.label}>
                <Table.Td>{o.label}</Table.Td><Table.Td>{g(o.rms)}</Table.Td><Table.Td>{g(100 * o.aardAll)}</Table.Td>
                <Table.Td>{g(o.xMid)}</Table.Td><Table.Td>{g(o.xHot)}</Table.Td><Table.Td>{g(Math.exp(o.lnG2inf))}</Table.Td>
                {r.otherEnd.some((q) => q.split) && <Table.Td>{o.split ? "two saturated liquids (liquid–liquid split); the most dilute is shown" : ""}</Table.Td>}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </PanTable>
        <SvgPlot sig={sig} xLabel="x₁ (the solid's mole fraction)" yLabel={`ln γ₂ at ${T_OTHER_END} K`}
          series={otherSeries} band={[Math.min(...xs), Math.max(...xs)]} height={240} />
        <Text size="xs" c="dimmed" mt={2}>
          Shaded: the composition window of the measurements.  Inside it the fits nearly agree; towards
          x₁ = 1, the solvent dilute in the molten solid, they part.
        </Text>
        <Text size="sm" mt={6} data-c300-sentence="">
          A pair obtained from solubility alone leaves the acid-rich end and the solvent's own coefficient
          γ₂ outside what was measured.  Its residuals are in-sample for the points it was fitted to and
          held-out for the points it only predicted (a grade is labelled for what it is, and
          a held-out residual is recorded beside the in-sample one, never in place of it); both are residuals
          on the solvent-rich side.
        </Text>
      </Box>
    </Example>
  );

  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: SLE_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    { id: "fit", title: "Solubility of benzoic acid and the fitted NRTL pair", pieces: [bench(fitBench)] },
    section("saturation", 1, bench(exampleIce)),
    section("fusion", 2, bench(exampleFusion)),
    section("ideal", 3, bench(exampleIdeal)),
    section("heat-capacity", 4, bench(exampleCp)),
    section("gamma", 5, bench(exampleGamma)),
    section("regression", 6, bench(exampleFit)),
    section("prediction", 7, bench(exampleShift)),
    section("coverage", 8, bench(exampleEnd)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Pair parameters from the solubility of a solid",
    question: SLE_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Benzoic acid in {solvent.label}, {fusion.label}: b₁₂ = {g(r.fit.pair.b12)} K, b₂₁ = {g(r.fit.pair.b21)} K at
          α = {g(alpha)}; in-sample rms of ln γ₁ {g(r.fit.rmsLnGamma)} over {r.train.length} points, held-out mean
          deviation of x₁ {g(100 * aard(r.heldOut))} % over {r.held.length}.
        </Text>
        <OriginMark of={["page", "reference"]} note="fitted in this chapter's arithmetic to the measurements of Long et al. 2010" />
      </Group>
    ),
    steps: SLE_STEPS, quiz: SLE_QUIZ, limits: SLE_LIMITS,
    blocks,
  };
  return <LessonDocument tool="sle-pair" doc={doc} />;
}

export default SlePairTool;
