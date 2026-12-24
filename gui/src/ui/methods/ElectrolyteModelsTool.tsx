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
  ElectrolyteModelsTool -- "Activity models for aqueous electrolytes", a
  handbook chapter (C535 rollout, step 6).

  THE TASK (CLAUDE.md section 10): for a solution of salts, state what the
  Debye-Hueckel limit, Davies, Pitzer and eNRTL each give for the mean
  activity and osmotic coefficients, how far each is from the evaluated
  table of the same salt at 25 C, what the difference costs as an osmotic
  pressure, which model a solution calls for, and what
  the engine does when the catalogue lacks a pair.

  WHAT IS THE ENGINE'S.  Four props cases per salt run in the browser with
  choupoProps on open: Pitzer and eNRTL through the package a process unit
  declares (electrolyteActivity), Davies through the speciation solver on
  free ions and with the catalogue's ion pairs; two more cases for MgSO4 run
  on the reader's request (one is refused by design).  The CHAPTER draws them
  beside the measured tables of the tree and does the closed-form arithmetic
  gui/src/case/electrolyteModels.ts holds (the limiting law, Davies' and
  Pitzer's equations evaluated by hand, a mean from activities, phi from a_w,
  Pi from a_w, deviations); every panel and example says which is which.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  Alert, Badge, Box, Button, Code, Group, Loader, SegmentedControl, Select, Stack, Table, Text, Title,
} from "@mantine/core";

import { useCaseFilesRun } from "../../case/methodRun.js";
import { filesToCaseFiles } from "../../cases/tutorials.js";
import { ink } from "../../theme/inks.js";
import {
  A_PHI_25, DAVIES_I_MAX, EM_CASE_NAME, EM_REFUSAL_MS, EM_REFUSAL_SALT, EM_SALTS, M_WATER, R_GAS, T_25, V_WATER_25,
  awFromPhi, chooseModel, daviesHandGamma, daviesMolalities, debyeHuckelLimit, deviation, deviationNearI,
  emMolalities, emOnOpenCaseFiles, emPackageCaseFiles, emPackageThermo, ionicStrength, nuOf,
  osmoticPressureBar, pairedSpecies, pitzerHandGamma, readDaviesRun, readPackageRun, saltById,
  type ChoiceAnswers, type ChoiceModel, type ChoiceUse, type MeasuredTable, type ModelPoint, type SaltDef,
} from "../../case/electrolyteModels.js";
import { inSampleAgainst, measuredTable, pairRecord, pairStem, pitzerParams } from "./electrolyteModelsData.js";
import { OriginMark, type OriginKind } from "./origin.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { EM_LIMITS, EM_OPENING, EM_QUIZ, EM_STEPS } from "./electrolyteModelsLesson.js";

// ---- drawing ------------------------------------------------------------------------

const GRID = "var(--mantine-color-default-border)";
const INK = "var(--mantine-color-dimmed)";
const TEXT = "var(--mantine-color-text)";

export interface SeriesStyle { key: string; label: string; color: string; dash?: string }

/** The series styles, resolved at render so that the ink follows the colour mode. */
function seriesStyles(): Record<"pitzer" | "enrtl" | "davies" | "daviesPairs" | "dh" | "dhAlone", SeriesStyle> {
  return {
    pitzer: { key: "pitzer", label: "Pitzer", color: ink("info") },
    enrtl: { key: "enrtl", label: "eNRTL", color: ink("success"), dash: "10 4" },
    davies: { key: "davies", label: "Davies, free ions", color: ink("error") },
    daviesPairs: { key: "daviesPairs", label: "Davies + catalogue ion pairs", color: ink("warning"), dash: "4 3" },
    dh: { key: "dh", label: "Debye-Hückel limit", color: INK, dash: "2 3" },
    //  The limit drawn alone is the subject of its plot: solid.
    dhAlone: { key: "dhAlone", label: "Debye-Hückel limit", color: TEXT },
  };
}

export const fmt = (v: number, d = 3): string => {
  if (!Number.isFinite(v)) return "—";
  const s = v.toFixed(d);
  return /^-0\.?0*$/.test(s) ? s.slice(1) : s;
};
export const pct = (v: number, d = 2): string => (Number.isFinite(v) ? `${v > 0 ? "+" : ""}${fmt(v, d)} %` : "—");

export interface Line { style: SeriesStyle; pts: [number, number][] }
export interface Dots { label: string; pts: [number, number][]; open?: [number, number][] }

/** A plain SVG plot: lines (models) and dots (measurements), an optional
 *  log10 x axis, clipped to the frame.  Lines that leave the frame are
 *  clipped, never rescaled to fit -- the frame is set by the measurements. */
export function Plot({ lines, dots, xLabel, yLabel, logX, x0, x1, y0, y1, aria, shadeFrom }: {
  lines: Line[]; dots: Dots; xLabel: string; yLabel: string; logX: boolean;
  x0: number; x1: number; y0: number; y1: number; aria: string;
  /** Optional: the x beyond which no measurement exists; that part of the frame is shaded. */
  shadeFrom?: number;
}): JSX.Element {
  const W = 620, H = 360, L = 64, R = 16, T = 14, B = 52;
  const fx = (x: number) => logX ? Math.log10(x) : x;
  const X = (x: number) => L + (W - L - R) * (fx(x) - fx(x0)) / (fx(x1) - fx(x0));
  const Y = (y: number) => T + (H - T - B) * (1 - (y - y0) / (y1 - y0));
  const xt: number[] = [];
  if (logX) for (let e = Math.ceil(Math.log10(x0) - 1e-9); e <= Math.log10(x1) + 1e-9; e++) xt.push(10 ** e);
  else { const st = niceStep((x1 - x0) / 6); for (let v = Math.ceil(x0 / st) * st; v <= x1 + 1e-9; v += st) xt.push(v); }
  const yst = niceStep((y1 - y0) / 6);
  const yt: number[] = [];
  for (let v = Math.ceil(y0 / yst) * yst; v <= y1 + 1e-9; v += yst) yt.push(Number(v.toFixed(10)));
  const path = (pts: [number, number][]) => pts.filter(([x]) => x >= x0 && x <= x1)
    .map(([x, y], k) => `${k ? "L" : "M"}${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(" ");
  const clip = `clip-${aria.replace(/\W/g, "")}`;
  return (
    <Box style={{ width: "100%", maxWidth: 680, margin: "0 auto" }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={aria} style={{ display: "block" }}>
        <defs><clipPath id={clip}><rect x={L} y={T} width={W - L - R} height={H - T - B} /></clipPath></defs>
        <rect x={L} y={T} width={W - L - R} height={H - T - B} fill="none" stroke={GRID} />
        {xt.map((v) => (
          <g key={`x${v}`}>
            <line x1={X(v)} x2={X(v)} y1={T} y2={H - B} stroke={GRID} strokeWidth={0.6} />
            <text x={X(v)} y={H - B + 18} fontSize={13} textAnchor="middle" fill={INK}>{tick(v)}</text>
          </g>
        ))}
        {yt.map((v) => (
          <g key={`y${v}`}>
            <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke={GRID} strokeWidth={0.6} />
            <text x={L - 6} y={Y(v) + 4} fontSize={13} textAnchor="end" fill={INK}>{tick(v)}</text>
          </g>
        ))}
        <text x={(L + W - R) / 2} y={H - 8} fontSize={14} textAnchor="middle" fill={TEXT}>{xLabel}</text>
        <text x={16} y={(T + H - B) / 2} fontSize={14} textAnchor="middle" fill={TEXT}
          transform={`rotate(-90 16 ${(T + H - B) / 2})`}>{yLabel}</text>
        <g clipPath={`url(#${clip})`}>
          {shadeFrom !== undefined && shadeFrom < x1 && (
            <rect x={X(shadeFrom)} y={T} width={W - R - X(shadeFrom)} height={H - T - B}
              fill={GRID} opacity={0.35} data-shade="beyond-table" data-shade-from={shadeFrom} />
          )}
          {lines.map((l) => (
            <path key={l.style.key} d={path(l.pts)} fill="none" stroke={l.style.color} strokeWidth={2.2}
              strokeDasharray={l.style.dash} />
          ))}
          {dots.pts.map(([x, y], k) => (
            <circle key={`d${k}`} cx={X(x)} cy={Y(y)} r={4} fill={TEXT} />
          ))}
          {(dots.open ?? []).map(([x, y], k) => (
            <circle key={`o${k}`} cx={X(x)} cy={Y(y)} r={5} fill="var(--mantine-color-body)" stroke={TEXT} strokeWidth={1.6} />
          ))}
        </g>
      </svg>
    </Box>
  );
}

function niceStep(raw: number): number {
  const p = 10 ** Math.floor(Math.log10(raw));
  const f = raw / p;
  return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p;
}
function tick(v: number): string {
  if (v === 0) return "0";
  if (Math.abs(v) >= 1000 || Math.abs(v) < 0.01) return v.toExponential(0);
  return String(Number(v.toPrecision(3)));
}

export function Legend({ items, dotLabel, openLabel }: {
  items: SeriesStyle[]; dotLabel: string; openLabel?: string;
}): JSX.Element {
  return (
    <Group gap={14} wrap="wrap">
      <Text size="xs"><Text span fw={700}>●</Text> {dotLabel}</Text>
      {openLabel && <Text size="xs"><Text span fw={700}>○</Text> {openLabel}</Text>}
      {items.map((s) => (
        <Text key={s.key} size="xs"><Text span c={s.color} fw={700}>{s.dash ? "╌╌" : "——"}</Text> {s.label}</Text>
      ))}
    </Group>
  );
}


// ---- cards ----------------------------------------------------------------------------

/** A boxed block of the figure and its controls; the origin is required and literal at every use. */
export function Panel({ title, origin, originNote, children }: {
  title: string; origin: OriginKind | readonly OriginKind[];
  originNote?: string; children: ReactNode;
}): JSX.Element {
  return (
    <Box px="sm" py="sm" style={{ border: `1px solid ${GRID}`, borderRadius: 6, minWidth: 0 }}>
      <Text size="xs" c="dimmed" fw={700} mb={4}>{title}</Text>
      <Box mb={8}><OriginMark of={origin} note={originNote} /></Box>
      <Stack gap={10}>{children}</Stack>
    </Box>
  );
}

/** A worked example: headed "Example n", standing where its quantity is defined. */
function Example({ n, title, origin, originNote, children }: {
  n: number; title: string; origin: OriginKind | readonly OriginKind[];
  originNote?: string; children: ReactNode;
}): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={{ border: `1px solid ${GRID}`, borderRadius: 6, minWidth: 0 }}>
      <Title order={5}>Example {n}. {title}</Title>
      <Box mt={4} mb={6}><OriginMark of={origin} note={originNote} /></Box>
      <Stack gap={8}>{children}</Stack>
    </Box>
  );
}

/** Tables scroll inside their own box, never the page. */
export function Wide({ children }: { children: ReactNode }): JSX.Element {
  return <Box style={{ overflowX: "auto", maxWidth: "100%" }}>{children}</Box>;
}

export function Status({ busy, err, what }: { busy: boolean; err: string | null; what: string }): JSX.Element | null {
  if (err)
    return (
      <Alert color="red" variant="light" title="the engine run did not finish">
        <Text size="sm" style={{ overflowWrap: "anywhere" }}>{err}</Text>
      </Alert>
    );
  if (busy)
    return (
      <Group gap={8} wrap="nowrap">
        <Loader size="xs" />
        <Text size="sm" c="dimmed">{what}</Text>
      </Group>
    );
  return null;
}


const USE_LABEL: Record<ChoiceUse, string> = {
  waters: "a water near 25 °C", mixedSolvent: "a mixed solvent", amine: "amine gas treating", volatile: "volatile weak electrolytes",
  dedicated: "a mixture with its own formulation", oneSet: "ions of one closed set, with temperature or heats", record: "a salt in water outside the uses above",
};
const MODEL_LABEL: Record<ChoiceModel, string> = {
  davies: "Davies", pitzerHMW: "Pitzer (pitzerHMW)", eNRTL: "eNRTL", edwardsPitzer: "Edwards-Pitzer", dedicated: "the formulation of the mixture", extendedUNIQUAC: "extended UNIQUAC", byRecord: "Pitzer or eNRTL, by the record of the salt",
};

const SALT_SHORT: Record<string, string> = { NaCl: "NaCl", KCl: "KCl", CaCl2: "CaCl₂", Na2SO4: "Na₂SO₄" };

interface ModelRow {
  key: string; label: string; style: SeriesStyle; pts: ModelPoint[];
  inSample: string; heldOut: boolean;
}

// ---- the chapter ---------------------------------------------------------------------------

export function ElectrolyteModelsTool(): JSX.Element {
  const STYLE = seriesStyles();
  const [saltId, setSaltId] = useState<string>(EM_SALTS[0]!.id);
  const s: SaltDef = saltById(saltId);
  const table: MeasuredTable = useMemo(() => measuredTable(s), [s]);
  const ms = useMemo(() => emMolalities(table), [table]);
  const dms = useMemo(() => daviesMolalities(s, ms), [s, ms]);

  //  The four runs on open (EM_ON_OPEN): built by the same function the
  //  native test runs, so what the test holds to exit 0 is what is sent here.
  const runP = useCaseFilesRun(
    () => filesToCaseFiles(EM_CASE_NAME, emOnOpenCaseFiles(s, ms, "Pitzer")), `P|${s.id}`, "choupoProps");
  const runE = useCaseFilesRun(
    () => filesToCaseFiles(EM_CASE_NAME, emOnOpenCaseFiles(s, ms, "eNRTL")), `E|${s.id}`, "choupoProps");
  const runD = useCaseFilesRun(
    () => filesToCaseFiles(EM_CASE_NAME, emOnOpenCaseFiles(s, ms, "Davies")), `D|${s.id}`, "choupoProps");
  const runDP = useCaseFilesRun(
    () => filesToCaseFiles(EM_CASE_NAME, emOnOpenCaseFiles(s, ms, "DaviesPairs")), `DP|${s.id}`, "choupoProps");

  const pitzer = useMemo(() => readPackageRun(runP.result, s, "Pitzer", ms), [runP.result, s, ms]);
  const enrtl = useMemo(() => readPackageRun(runE.result, s, "eNRTL", ms), [runE.result, s, ms]);
  const davies = useMemo(() => readDaviesRun(runD.result, s, dms, false), [runD.result, s, dms]);
  const daviesPairs = useMemo(() => readDaviesRun(runDP.result, s, dms, true), [runDP.result, s, dms]);
  const pairs = useMemo(() => pairedSpecies(runDP.result, s, dms), [runDP.result, s, dms]);

  const recP = pairRecord(s, "Pitzer"), recE = pairRecord(s, "eNRTL");
  const vP = inSampleAgainst(recP, table), vE = inSampleAgainst(recE, table);
  const models: ModelRow[] = [
    { key: "pitzer", label: "Pitzer", style: STYLE.pitzer, pts: pitzer,
      inSample: vP.inSample ? `yes: ${vP.why}` : `no: ${vP.why}`, heldOut: vP.heldOutRows },
    { key: "enrtl", label: "eNRTL", style: STYLE.enrtl, pts: enrtl,
      inSample: vE.inSample ? `yes: ${vE.why}` : `no: ${vE.why}`, heldOut: vE.heldOutRows },
    { key: "davies", label: "Davies, free ions", style: STYLE.davies, pts: davies,
      inSample: "no: Davies has no fitted parameter", heldOut: false },
    { key: "daviesPairs", label: "Davies + ion pairs", style: STYLE.daviesPairs, pts: daviesPairs,
      inSample: "no: the ion pairs' constants are the catalogue's", heldOut: false },
  ];
  //  The two Davies curves differ only where the catalogue forms an ion pair
  //  that matters; they are drawn as one when they agree to 0.5 % everywhere.
  const pairsMatter = useMemo(() => daviesPairs.some((p) => {
    const f = davies.find((q) => q.m === p.m);
    return f !== undefined && Math.abs(p.gamma / f.gamma - 1) > 0.005;
  }), [davies, daviesPairs]);

  const mMax = table.rows[table.rows.length - 1]!.m;
  const Imax = ionicStrength(s, mMax);
  const heldOutRow = (r: { index: number }) => r.index % 4 === 3 && r.index !== 0 && r.index !== table.rows.length - 1;
  const anyHeld = models.some((m) => m.heldOut);

  // ---- the limiting law alone: ln gamma vs sqrt(I) -------------------------------------
  const dhLine: [number, number][] = useMemo(() => {
    const out: [number, number][] = [];
    for (let k = 0; k <= 60; k++) {
      const sI = Math.sqrt(Imax) * k / 60;
      out.push([sI, -3 * A_PHI_25 * s.zc * s.za * sI]);
    }
    return out;
  }, [s, Imax]);
  const lnMeas: [number, number][] = table.rows.map((r) => [Math.sqrt(ionicStrength(s, r.m)), Math.log(r.gamma)]);
  const lnMin = Math.min(...lnMeas.map((p) => p[1]));
  const lnMax = Math.max(...lnMeas.map((p) => p[1]), 0);
  const first = table.rows[0]!;
  const dhFirst = debyeHuckelLimit(s, first.m);

  // ---- the model plots -------------------------------------------------------------------
  const drawn = models.filter((m) => m.key !== "daviesPairs" || pairsMatter);
  const asLine = (m: ModelRow, w: "gamma" | "phi"): Line => ({ style: m.style, pts: m.pts.map((p) => [p.m, p[w]]) });
  const dhGamma: Line = { style: STYLE.dh, pts: ms.map((m) => [m, debyeHuckelLimit(s, m).gamma]) };
  const gMeas = table.rows.map((r) => r.gamma), pMeas = table.rows.map((r) => r.phi);
  const gLo = Math.max(0, Math.min(...gMeas) * 0.7), gHi = Math.max(1.05, Math.max(...gMeas) * 1.25);
  const pLo = Math.min(0.5, Math.min(...pMeas) - 0.1), pHi = Math.max(1.1, Math.max(...pMeas) + 0.1);
  const split = (w: "gamma" | "phi") => {
    const closed: [number, number][] = [], open: [number, number][] = [];
    for (const r of table.rows) (anyHeld && heldOutRow(r) ? open : closed).push([r.m, r[w]]);
    return { closed, open };
  };
  const sg = split("gamma"), sp = split("phi");
  const leftFrame = models.filter((m) => m.pts.some((p) => p.gamma > gHi || p.gamma < gLo)).map((m) => m.label);

  // ---- the molality of the worked examples ------------------------------------------------
  const mOptions = table.rows.map((r) => String(r.m));
  const [mPick, setMPick] = useState<string>("0.5");
  const mSel = mOptions.includes(mPick) ? Number(mPick) : table.rows[Math.min(4, table.rows.length - 1)]!.m;
  const rowSel = table.rows.find((r) => r.m === mSel)!;
  const Isel = ionicStrength(s, mSel);
  const awMeas = awFromPhi(s, mSel, rowSel.phi);
  const piMeas = osmoticPressureBar(awMeas);
  const at = (m: ModelRow): ModelPoint | undefined => m.pts.find((x) => x.m === mSel);
  const dev = (g: number | undefined): string => (g === undefined ? "—" : pct(100 * (g - rowSel.gamma) / rowSel.gamma, 2));

  // ---- selection --------------------------------------------------------------------------
  const [ans, setAns] = useState<ChoiceAnswers>({
    amine: false, acidGases: false, dedicatedMixture: false, otherSolvent: false, temperatureOrHeat: false, insideOneSet: false, question: "water", ionicStrength: "above0.1",
  });
  const verdict = chooseModel(ans);
  const dav01 = deviationNearI(davies, table, s, 0.1), dav05 = deviationNearI(davies, table, s, 0.5);
  const pit05 = deviationNearI(pitzer, table, s, 0.5);

  // ---- pair records ------------------------------------------------------------------------
  //  The two MgSO4 runs start on request, never on open: one of them is
  //  DESIGNED to be refused (today's catalogue: no eNRTL record for Mg-SO4), and a run started
  //  on open must finish -- the site smoke counts every run that exits
  //  non-zero as a failure of the page and cannot tell a refusal the lesson
  //  wants from an engine that broke.  The refusal is the same engine's.
  const mg = EM_REFUSAL_SALT;
  const [askMg, setAskMg] = useState(false);
  const runRP = useCaseFilesRun(askMg
    ? () => filesToCaseFiles(EM_CASE_NAME, emPackageCaseFiles(mg, "Pitzer", EM_REFUSAL_MS)) : null,
  "R|Pitzer|MgSO4", "choupoProps");
  const runRE = useCaseFilesRun(askMg
    ? () => filesToCaseFiles(EM_CASE_NAME, emPackageCaseFiles(mg, "eNRTL", EM_REFUSAL_MS)) : null,
  "R|eNRTL|MgSO4", "choupoProps");
  const mgPitzer = readPackageRun(runRP.result, mg, "Pitzer", EM_REFUSAL_MS);
  const refusalLine = (runRE.log ?? "").split("\n").map((l) => l.trim())
    .find((l) => /fatal error|no parameters/i.test(l)) ?? null;

  const busyAny = runP.busy || runE.busy || runD.busy || runDP.busy;
  const pp = pitzerParams(s);
  const pitzerHand = pp ? pitzerHandGamma(s, pp, mSel) : NaN;
  const daviesHand = daviesHandGamma(s, mSel);

  // ---- the figure and its controls: first on the page -----------------------------------------
  const bench = (
    <Stack gap="sm" data-card="bench">
      <Panel title="Salt and molality" origin="assumption"
        originNote="the salt and the molality of the worked examples are set here; every figure and example follows them">
        <Group gap={16} align="flex-end" wrap="wrap">
          <Box style={{ flex: "1 1 320px" }}>
            <Text size="xs" mb={2}>salt</Text>
            <SegmentedControl fullWidth data={EM_SALTS.map((x) => ({ value: x.id, label: SALT_SHORT[x.id] ?? x.id }))}
              value={saltId} onChange={setSaltId} />
          </Box>
          <Select label="molality of the worked examples, mol/kg" data={mOptions} value={String(mSel)}
            onChange={(v) => { if (v) setMPick(v); }} allowDeselect={false} style={{ maxWidth: 220 }} />
        </Group>
        <Text size="sm">
          {s.label}: {s.nuC} {s.cation}<sup>{s.zc > 1 ? `${s.zc}+` : "+"}</sup> and {s.nuA} {s.anion}
          <sup>{s.za > 1 ? `${s.za}−` : "−"}</sup> per formula unit, so I = {fmt(ionicStrength(s, 1), 0)} m.
          Measured table: {table.rows.length} rows from {fmt(table.rows[0]!.m, 2)} to {fmt(mMax, 2)} mol/kg
          (I up to {fmt(Imax, 2)} mol/kg).
        </Text>
      </Panel>
      <Panel title="Mean activity coefficient: four engine runs against the measured table" origin={["engine", "page", "reference"]}
        originNote="each model's γ± is computed by choupoProps in the browser; the Debye-Hückel curve, Davies' mean with ion pairs and every deviation are this chapter's arithmetic; the dots are the evaluated table">
        <Stack gap={4}>
          <Status busy={runP.busy} err={runP.err} what="Pitzer: engine run in progress" />
          <Status busy={runE.busy} err={runE.err} what="eNRTL: engine run in progress" />
          <Status busy={runD.busy} err={runD.err} what="Davies, free ions: speciation run in progress" />
          <Status busy={runDP.busy} err={runDP.err} what="Davies with the catalogue's ion pairs: run in progress" />
        </Stack>
        <Plot aria="mean activity coefficient plot" logX x0={1e-3} x1={mMax * 1.05} y0={gLo} y1={gHi}
          xLabel="m, mol/kg (log scale)" yLabel="γ±"
          lines={[dhGamma, ...[...drawn].reverse().map((m) => asLine(m, "gamma"))]}
          dots={{ label: "measured", pts: sg.closed, open: sg.open }} />
        <Legend items={[...drawn.map((m) => m.style), STYLE.dh]} dotLabel={`measured: ${tableCite(table)}`}
          openLabel={anyHeld ? "a row the eNRTL regression held out" : undefined} />
        {!busyAny && leftFrame.length > 0 && (
          <Text size="xs" c="dimmed">
            {leftFrame.join(" and ")} {leftFrame.length === 1 ? "leaves" : "leave"} the frame, which is set by the
            measurements; the comparison table has the numbers. Davies is run only up to I = {DAVIES_I_MAX} mol/kg.
          </Text>
        )}
      </Panel>
    </Stack>
  );

  // ---- Example 1: the limiting law alone ----------------------------------------------------
  const example1 = (
    <Example n={1} title="Limiting law against the measured table" origin={["page", "reference"]}
      originNote="the line is this chapter's arithmetic with the engine's A_phi = 0.3915; the dots are the evaluated table">
      <Plot aria="limiting law plot" logX={false} x0={0} x1={Math.sqrt(Imax) * 1.02}
        y0={Math.min(lnMin, -3 * A_PHI_25 * s.zc * s.za * Math.sqrt(Imax)) * 1.05 - 0.05}
        y1={Math.max(0.1, lnMax + 0.1)}
        xLabel="√I, (mol/kg)^½" yLabel="ln γ±"
        lines={[{ style: STYLE.dhAlone, pts: dhLine }]} dots={{ label: "measured", pts: lnMeas }} />
      <Legend items={[STYLE.dhAlone]} dotLabel={`measured: ${tableCite(table)}`} />
      <Text size="sm">
        For {s.label} the line is ln γ± = −3 × {A_PHI_25} × |{s.zc} × {s.za}| × √I. At the first row of the table,
        m = {fmt(first.m, 2)} mol/kg (I = {fmt(ionicStrength(s, first.m), 2)} mol/kg), it gives
        γ± = {fmt(dhFirst.gamma, 4)} against the measured {fmt(first.gamma, 4)}{" "}
        ({pct(100 * (dhFirst.gamma - first.gamma) / first.gamma, 1)}), and φ = {fmt(dhFirst.phi, 4)} against{" "}
        {fmt(first.phi, 4)}. A straight line in √I is all the limit contains; the measured coefficient turns and,
        for most salts, rises again.
      </Text>
    </Example>
  );

  // ---- Example 2: Davies ----------------------------------------------------------------------------
  const dFree = at(models[2]!), dPair = at(models[3]!);
  const example2 = (
    <Example n={2} title={`Davies' equation for ${s.label} at ${fmt(mSel, 2)} mol/kg`} origin={["engine", "page", "reference"]}
      originNote="the free-ion and ion-pair rows are speciation runs of the engine; the equation row is this chapter's arithmetic with A = 0.51; the measured row is the evaluated table">
      <Wide>
        <Table fz="xs" striped withTableBorder style={{ minWidth: 520 }}>
          <Table.Thead><Table.Tr>
            <Table.Th>from</Table.Th><Table.Th>γ±</Table.Th><Table.Th>δ against measured</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr><Table.Td>measured, I = {fmt(Isel, 3)} mol/kg</Table.Td><Table.Td>{fmt(rowSel.gamma, 4)}</Table.Td><Table.Td>—</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>equation of the section, A = 0.51</Table.Td><Table.Td>{fmt(daviesHand, 4)}</Table.Td><Table.Td>{dev(daviesHand)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>engine, free ions</Table.Td>
              <Table.Td>{dFree ? fmt(dFree.gamma, 4) : (Isel > DAVIES_I_MAX ? `not run above I = ${DAVIES_I_MAX}` : "—")}</Table.Td>
              <Table.Td>{dev(dFree?.gamma)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>engine, with the catalogue's ion pairs</Table.Td>
              <Table.Td>{dPair ? fmt(dPair.gamma, 4) : (Isel > DAVIES_I_MAX ? `not run above I = ${DAVIES_I_MAX}` : "—")}</Table.Td>
              <Table.Td>{dev(dPair?.gamma)}</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="sm">
        With I = {fmt(Isel, 3)} mol/kg: √I/(1 + √I) − 0.3 I = {fmt(Math.sqrt(Isel) / (1 + Math.sqrt(Isel)) - 0.3 * Isel, 4)}, so
        log₁₀ γ± = −0.51 × |{s.zc} × {s.za}| × that = {fmt(Math.log10(daviesHand), 4)}. The free-ion run of the engine
        evaluates the same equation through the speciation solver; the ion-pair run lets the catalogue's equilibria
        remove ions from solution.
        {pairsMatter
          ? ` Here the solver forms ${pairs.join(", ")}, and the stoichiometric mean γ± of that run is the chapter's arithmetic on the free-ion activities the engine wrote, ((a₊^ν₊ a₋^ν₋)/((ν₊m)^ν₊ (ν₋m)^ν₋))^(1/ν).`
          : pairs.length
            ? ` The solver forms ${pairs.join(", ")} only in traces: the runs with and without ion pairs agree to 0.5 % at every molality, and one Davies curve is drawn in the figure.`
            : " The catalogue holds no ion pair for these ions."}
        {" "}The osmotic coefficient of a Davies run is −ln a_w /(M_w ν m) with M_w = {M_WATER} kg/mol, from the engine's a_w.
        {s.id === "Na2SO4" && pairsMatter ? " For this salt Davies comes within a few per cent at low ionic strength only with the NaSO4− ion pair, which is chemistry the catalogue declares and Davies does not contain." : ""}
      </Text>
    </Example>
  );

  // ---- Example 3: Pitzer ----------------------------------------------------------------------------
  const pPt = at(models[0]!);
  const example3 = (
    <Example n={3} title={`Pitzer's equation for ${s.label} at ${fmt(mSel, 2)} mol/kg`} origin={["engine", "page", "reference"]}
      originNote="the engine row is a choupoProps run; the equation row is this chapter's arithmetic on the 25 °C parameters of the catalogue record; the measured row is the evaluated table">
      {pp ? (
        <Text size="sm">
          Record {pairStem(s)}.dat at 25 °C: β⁽⁰⁾ = {pp.beta0}, β⁽¹⁾ = {pp.beta1}, β⁽²⁾ = {pp.beta2} kg/mol,
          C<sup>φ</sup> = {pp.Cphi} (kg/mol)², α₁ = {pp.alpha1}, α₂ = {pp.alpha2}; A<sub>φ</sub> = {A_PHI_25} and
          b = 1.2. At m = {fmt(mSel, 2)} mol/kg, I = {fmt(Isel, 3)} mol/kg.
        </Text>
      ) : null}
      <Wide>
        <Table fz="xs" striped withTableBorder style={{ minWidth: 520 }}>
          <Table.Thead><Table.Tr>
            <Table.Th>from</Table.Th><Table.Th>γ±</Table.Th><Table.Th>δ against measured</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr><Table.Td>measured</Table.Td><Table.Td>{fmt(rowSel.gamma, 4)}</Table.Td><Table.Td>—</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>equation of the section, parameters of the record</Table.Td>
              <Table.Td>{fmt(pitzerHand, 4)}</Table.Td><Table.Td>{dev(pitzerHand)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>engine</Table.Td>
              <Table.Td>{pPt ? fmt(pPt.gamma, 4) : "—"}</Table.Td><Table.Td>{dev(pPt?.gamma)}</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="sm">
        The equation row and the engine row evaluate one relation with one set of parameters; their difference is
        {pPt && Number.isFinite(pitzerHand) ? ` ${pct(100 * (pPt.gamma - pitzerHand) / pitzerHand, 3)}` : " —"}. The
        difference from the measured row is the quality of the fit of the record.
      </Text>
    </Example>
  );

  // ---- Example 4: eNRTL -----------------------------------------------------------------------------
  const ePt = at(models[1]!);
  const example4 = (
    <Example n={4} title={`eNRTL for ${s.label} at ${fmt(mSel, 2)} mol/kg`} origin={["engine", "reference"]}
      originNote="the eNRTL value is a choupoProps run; the measured value is the evaluated table; the record lines are the catalogue's files as bundled">
      <Text size="sm">
        Engine: γ± = {ePt ? fmt(ePt.gamma, 4) : "—"} ({dev(ePt?.gamma)} against the measured {fmt(rowSel.gamma, 4)}),
        φ = {ePt ? fmt(ePt.phi, 4) : "—"} against {fmt(rowSel.phi, 4)}.
        {" "}In-sample: {vE.inSample ? "yes" : "no"}, {vE.why}.
      </Text>
      {recE && (
        <Text size="xs" c="dimmed" style={{ overflowWrap: "anywhere" }}>
          {recE.file}: source "{recE.source}"
        </Text>
      )}
    </Example>
  );

  // ---- Example 5: the comparison over the whole table --------------------------------------------
  const example5 = (
    <Example n={5} title={`Models against the whole table of ${s.label}`} origin={["engine", "page", "reference"]}
      originNote="each model's γ± and φ is computed by choupoProps; Davies' φ, the mean with ion pairs and every deviation are this chapter's arithmetic; the dots are the evaluated table">
      <Plot aria="osmotic coefficient plot" logX x0={1e-3} x1={mMax * 1.05} y0={pLo} y1={pHi}
        xLabel="m, mol/kg (log scale)" yLabel="φ"
        lines={[...drawn].reverse().map((m) => asLine(m, "phi"))}
        dots={{ label: "measured", pts: sp.closed, open: sp.open }} />
      <Legend items={drawn.map((m) => m.style)} dotLabel={`measured: ${tableCite(table)}`}
        openLabel={anyHeld ? "a row the eNRTL regression held out" : undefined} />
      <Wide>
        <Table fz="xs" striped withTableBorder style={{ minWidth: 720 }}>
          <Table.Thead><Table.Tr>
            <Table.Th>model</Table.Th><Table.Th>γ±: mean |δ|</Table.Th><Table.Th>γ±: worst δ (at m)</Table.Th>
            <Table.Th>φ: mean |δ|</Table.Th><Table.Th>φ: worst δ</Table.Th>
            <Table.Th>held-out rows: mean |δ γ±|</Table.Th><Table.Th>fitted to this table</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {drawn.map((m) => {
              const g = deviation(m.pts, table, "gamma"), p = deviation(m.pts, table, "phi");
              const h = m.heldOut ? deviation(m.pts, table, "gamma", heldOutRow) : null;
              const rec = m.key === "pitzer" ? recP : m.key === "enrtl" ? recE : null;
              return (
                <Table.Tr key={m.key}>
                  <Table.Td><Text span size="xs" c={m.style.color} fw={700}>{m.label}</Text></Table.Td>
                  <Table.Td>{g ? `${fmt(g.aadPct, 2)} % (${g.n} rows)` : "—"}</Table.Td>
                  <Table.Td>{g ? `${pct(g.worstSigned)} (${fmt(g.worstM, 2)})` : "—"}</Table.Td>
                  <Table.Td>{p ? `${fmt(p.aadPct, 2)} %` : "—"}</Table.Td>
                  <Table.Td>{p ? `${pct(p.worstSigned)} (${fmt(p.worstM, 2)})` : "—"}</Table.Td>
                  <Table.Td>{h ? `${fmt(h.aadPct, 2)} % (${h.n} rows)` : "—"}</Table.Td>
                  <Table.Td>
                    <Badge size="xs" variant="light" color={m.inSample.startsWith("yes") ? "yellow" : "gray"}>
                      {m.inSample.startsWith("yes") ? "in-sample" : "not regressed here"}
                    </Badge>{" "}
                    <Text span size="xs">{m.inSample.replace(/^(yes|no): /, "")}</Text>
                    {rec && <Text size="xs" c="dimmed" style={{ overflowWrap: "anywhere" }}>{rec.file}: source "{rec.source}"</Text>}
                  </Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="xs" c="dimmed">
        δ = 100 (model − measured)/measured at each row of the table; every model was run at exactly those
        molalities. Davies is compared on the rows with I ≤ {DAVIES_I_MAX} mol/kg. A model marked in-sample was
        regressed to this table: its δ shows that the fit worked.
        {anyHeld ? " The held-out rows were left out of that regression (every fourth row); they are interleaved points of the same source and cannot contradict it." : ""}
      </Text>
      <details>
        <summary style={{ cursor: "pointer" }}><Text span size="xs">Declaration passed to the engine for Pitzer and eNRTL</Text></summary>
        <Code block fz="xs" style={{ overflowX: "auto" }}>{emPackageThermo(s, "Pitzer")}</Code>
        <Text size="xs" mt={4}>eNRTL: the same file with <Text span ff="monospace" size="xs">model eNRTL;</Text>.
          Davies: a <Text span ff="monospace" size="xs">speciate</Text> operation with{" "}
          <Text span ff="monospace" size="xs">activityModel davies;</Text> on an aqueous surface declaring{" "}
          <Text span ff="monospace" size="xs">model Davies;</Text>.</Text>
      </details>
    </Example>
  );

  // ---- Example 6: osmotic pressure --------------------------------------------------------------
  const example6 = (
    <Example n={6} title={`Osmotic pressure of ${s.label} at ${fmt(mSel, 2)} mol/kg`} origin={["engine", "page", "assumption"]}
      originNote="a_w comes from each engine run; Π from a_w is this chapter's arithmetic; the molality is set in the bench">
      <Wide>
        <Table fz="xs" striped withTableBorder style={{ minWidth: 340 }}>
          <Table.Thead><Table.Tr>
            <Table.Th>from</Table.Th><Table.Th>a_w</Table.Th><Table.Th>Π, bar</Table.Th><Table.Th>against measured</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr>
              <Table.Td>measured, φ = {fmt(rowSel.phi, 4)}</Table.Td>
              <Table.Td>{fmt(awMeas, 6)}</Table.Td><Table.Td>{fmt(piMeas, 2)}</Table.Td><Table.Td>—</Table.Td>
            </Table.Tr>
            {(() => {
              const aw = awFromPhi(s, mSel, 1), pi = osmoticPressureBar(aw);
              return (
                <Table.Tr>
                  <Table.Td>ideal, φ = 1</Table.Td>
                  <Table.Td>{fmt(aw, 6)}</Table.Td><Table.Td>{fmt(pi, 2)}</Table.Td>
                  <Table.Td>{pct(100 * (pi - piMeas) / piMeas, 1)}</Table.Td>
                </Table.Tr>
              );
            })()}
            {drawn.map((m) => {
              const p = m.pts.find((x) => x.m === mSel);
              const pi = p ? osmoticPressureBar(p.aw) : NaN;
              return (
                <Table.Tr key={m.key}>
                  <Table.Td><Text span size="xs" c={m.style.color} fw={700}>{m.label}</Text></Table.Td>
                  <Table.Td>{p ? fmt(p.aw, 6) : (m.key.startsWith("davies") && Isel > DAVIES_I_MAX ? `not run above I = ${DAVIES_I_MAX}` : "—")}</Table.Td>
                  <Table.Td>{p ? fmt(pi, 2) : "—"}</Table.Td>
                  <Table.Td>{p ? pct(100 * (pi - piMeas) / piMeas, 1) : "—"}</Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="xs" c="dimmed">
        The a_w of the models are the engine's; the a_w of the measured row is computed from the table's φ by
        ln a_w = −ν m M_w φ with ν = {nuOf(s)} and M_w = {M_WATER} kg/mol; the ideal row is φ = 1, van 't Hoff's law
        in its molality form (molar volume of pure water, not the molarity of the solution).
        Π = −(R T / V̄_w) ln a_w with R = {R_GAS} J/(mol K), T = {T_25} K and
        V̄_w = {(V_WATER_25 * 1e5).toFixed(3)} × 10⁻⁵ m³/mol, the engine's molar volume of water at 25 °C; 1 bar = 10⁵ Pa.
      </Text>
    </Example>
  );

  // ---- Example 7: selection -----------------------------------------------------------------------
  const example7 = (
    <Example n={7} title="Model for a given solution" origin={["engine", "page", "assumption"]}
      originNote="the answers are inputs; the deviations quoted are this chapter's arithmetic on the engine runs of the bench">
      <Stack gap={8}>
        {([
          ["amine", "Amine solution that absorbs CO₂"],
          ["otherSolvent", "Solvent besides water present (an alcohol, a glycol)"],
          ["acidGases", "NH₃, CO₂ or H₂S dissolved in water, without an amine"],
          ["dedicatedMixture", "Concentrated LiBr-water or NaOH-water, with nothing else dissolved"],
          ["temperatureOrHeat", "Temperature away from 25 °C, or heats asked for"],
          ["insideOneSet", "Every ion among H⁺, Na⁺, K⁺, Cl⁻, SO₄²⁻, NO₃⁻ and OH⁻ (one set of extended UNIQUAC)"],
        ] as const).map(([key, label]) => (
          <Box key={key}>
            <Text size="sm" fw={500} mb={4}>{label}</Text>
            <SegmentedControl size="xs" data={["no", "yes"]} value={ans[key] ? "yes" : "no"}
              onChange={(v) => setAns({ ...ans, [key]: v === "yes" })} />
          </Box>
        ))}
        <Box>
          <Text size="sm" fw={500} mb={4}>Question asked of the solution</Text>
          <SegmentedControl size="xs" orientation="vertical"
            data={[{ value: "water", label: "scaling, osmotic pressure or pH" }, { value: "concentrated", label: "one concentrated salt" }]}
            value={ans.question} onChange={(v) => setAns({ ...ans, question: v as ChoiceAnswers["question"] })} />
        </Box>
        <Box>
          <Text size="sm" fw={500} mb={4}>Highest ionic strength reached, mol/kg (decides for a water near 25 °C)</Text>
          <SegmentedControl size="xs"
            data={[{ value: "below0.1", label: "below 0.1" }, { value: "above0.1", label: "above 0.1" }]}
            value={ans.ionicStrength}
            onChange={(v) => setAns({ ...ans, ionicStrength: v as ChoiceAnswers["ionicStrength"] })} />
        </Box>
      </Stack>
      <Box px="sm" py="xs" data-choice={verdict.model} style={{ borderLeft: `3px solid ${ink("info")}` }}>
        <Text size="sm" fw={700}>Use: {USE_LABEL[verdict.use]}. Model: {MODEL_LABEL[verdict.model]}</Text>
        <Text size="xs" ff="monospace" style={{ overflowWrap: "anywhere" }}>{verdict.declare}</Text>
        <Stack gap={2} mt={4}>{verdict.because.map((b) => <Text key={b} size="sm">{b}</Text>)}</Stack>
        {verdict.seeTool && <Text size="xs" c="dimmed" mt={4}>Related EduTool: <Text span ff="monospace" size="xs">{verdict.seeTool}</Text>.</Text>}
      </Box>
      <Text size="sm">
        Measured on {s.label}: Davies on free ions is{" "}
        {dav01 ? `${pct(dav01.pct, 1)} from the table at I = ${fmt(dav01.I, 2)}` : "not yet run"}
        {dav05 ? ` and ${pct(dav05.pct, 1)} at I = ${fmt(dav05.I, 2)} mol/kg` : ""}; Pitzer is{" "}
        {pit05 ? `${pct(pit05.pct, 2)} at I = ${fmt(pit05.I, 2)}` : "not yet run"}.
      </Text>
    </Example>
  );

  // ---- Example 8: the pair records ------------------------------------------------------------------
  const example8 = (
    <Example n={8} title="MgSO₄ under Pitzer and under eNRTL" origin={["engine", "reference"]}
      originNote="two runs of choupoProps; the record list is the catalogue's files as bundled">
      {!askMg && (
        <Button size="xs" variant="default" data-engine-run="electrolyteModels-MgSO4"
          onClick={() => setAskMg(true)} style={{ alignSelf: "flex-start" }}>
          Engine run: MgSO₄ under Pitzer and under eNRTL
        </Button>
      )}
      <Status busy={runRP.busy} err={null} what="Pitzer on MgSO4: engine run in progress" />
      <Status busy={runRE.busy} err={null} what="eNRTL on MgSO4: engine run in progress" />
      <Box>
        <Text size="sm" fw={700}>Pitzer</Text>
        <Text size="sm">{mgPitzer.length
          ? mgPitzer.map((p) => `γ± = ${fmt(p.gamma, 4)} at ${p.m} mol/kg`).join("; ")
          : runRP.err ?? "—"}</Text>
      </Box>
      <Box>
        <Text size="sm" fw={700}>eNRTL</Text>
        {runRE.err || refusalLine
          ? <Text size="xs" ff="monospace" c="red" style={{ overflowWrap: "anywhere" }}>{refusalLine ?? runRE.err}</Text>
          : <Text size="sm">{runRE.result ? "an answer: the catalogue now holds an eNRTL record for Mg-SO4" : "—"}</Text>}
      </Box>
      <Text size="xs" c="dimmed">
        No measured table of MgSO4 is held here, so the Pitzer values are compared with nothing; one model answers and the
        other refuses, naming the file it searched for.
      </Text>
      <Wide>
        <Table fz="xs" striped withTableBorder style={{ minWidth: 300 }}>
          <Table.Thead><Table.Tr>
            <Table.Th>salt</Table.Th><Table.Th>Pitzer record</Table.Th><Table.Th>eNRTL record</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {[...EM_SALTS, EM_REFUSAL_SALT].map((x) => {
              const a = pairRecord(x, "Pitzer"), b = pairRecord(x, "eNRTL");
              return (
                <Table.Tr key={x.id}>
                  <Table.Td>{x.id}</Table.Td>
                  <Table.Td>{a ? `${pairStem(x)}.dat` : "none"}</Table.Td>
                  <Table.Td>{b ? `${pairStem(x)}.dat` : <Text span size="xs" c="red">none</Text>}</Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Wide>
    </Example>
  );

  const node = (n: ReactNode): Piece => ({ kind: "bench", node: n });
  const stepBlock = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: EM_STEPS.find((x) => x.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure and its controls stand before the text: the figure's top is on the first screen.
    { id: "limiting-law", title: EM_STEPS[0]!.title,
      pieces: [node(bench), { kind: "step", n: 1 }, node(example1)] },
    stepBlock("davies", 2, node(example2)),
    stepBlock("pitzer", 3, node(example3)),
    stepBlock("enrtl", 4, node(example4)),
    stepBlock("comparison", 5, node(example5)),
    stepBlock("osmotic-pressure", 6, node(example6)),
    stepBlock("selection", 7, node(example7)),
    stepBlock("pair-records", 8, node(example8)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Activity models for aqueous electrolytes",
    question: EM_OPENING,
    steps: EM_STEPS, quiz: EM_QUIZ, limits: EM_LIMITS,
    blocks,
  };
  return <LessonDocument tool="electrolyte-models" doc={doc} />;
}

export default ElectrolyteModelsTool;

/** "Hamer and Wu (1972), Table 16" from the table's own source line. */
export function tableCite(t: MeasuredTable): string {
  const who = (/^(.*?),\s*(?:Osmotic|Evaluated)/.exec(t.source)?.[1] ?? t.source)
    .replace(/\b[A-Z]\.\s*(?:-?[A-Z]\.\s*)*/g, "").replace(/\s+/g, " ").trim();
  const year = /\((\d{4})\)/.exec(t.source)?.[1] ?? "";
  return `${who} (${year}), ${t.location.split(",")[0]}`;
}

