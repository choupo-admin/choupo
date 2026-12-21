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
  McCabeTool -- the EduTool `mccabe`, the chapter "Binary distillation: the
  McCabe-Thiele method" (handbook form, C535,
  docs/design/c535-handbook-chapter.md).

  The reader's task, in one sentence: "I need the number of equilibrium stages
  of a binary column, or one of the quantities the construction is built from
  (the equilibrium curve, the operating lines, the q-line, the minimum reflux,
  the minimum number of stages), with its relation, its validity and the
  engine's value."

  WHAT IS DRAWN.  The opening paragraph; then, at once, the diagram with its
  controls: the equilibrium curve y*(x) is a choupoProps run (binaryVleSpec,
  kind mccabe) started when the page opens, and McCabePlot draws the lines and
  the staircase on it.  Then one section per quantity, each with its worked
  example.  Examples 1 to 8 are the page's geometry (case/mccabeThiele.ts) on
  the engine's curve of the pair, the models and the pressure of the controls,
  at the reference specification (the opening values of the diagram's
  controls, `defaultSpec()`).  Example 9 reads two LIVE engine runs of one
  column, `column02_simultaneous` (constant molar overflow) and
  `column06_fullMESH` (stage energy balances), and what the page computes on
  their published profiles is marked as the page's.  No number is typed from a
  book or from a golden.

  McCabePlot keeps its own R, q and composition controls (it is shared with the
  Explorer); the examples therefore state their specification and do not follow
  those controls.
\*---------------------------------------------------------------------------*/

import { useEffect, useMemo, useState } from "react";
import {
  Alert, Box, Button, Group, Loader, Select, Stack, Table, Text, Title,
} from "@mantine/core";
import { IconExternalLink } from "@tabler/icons-react";

import { metaByName, type ComponentMeta } from "../../case/catalogue.js";
import type { ExploreSpec } from "../../case/exploreSynth.js";
import {
  buildMccabe, defaultSpec, eqCurveFromPoints, eqCurveFromTxyCsv, minimumReflux, yStar,
  type EqCurve, type MccabeResult, type MccabeSpec,
} from "../../case/mccabeThiele.js";
import {
  binaryVleSpec, orderBinaryByVolatility, type LocalUnifac,
} from "../../case/methodFeeds.js";
import { useMethodRun } from "../../case/methodRun.js";
import { hasPair } from "../../case/pairsCatalogue.js";
import { hasUnifacGroups } from "../../case/unifacGroups.js";
import { paToDisplay, parsePressure, pressureLabel } from "../../state/displayUnits.js";
import { useStore } from "../../state/store.js";
import { popOutExploreMccabe } from "../explore/exploreMccabePopOut.js";
import { dropCsvColumn } from "../plotting/csvShape.js";
import { McCabePlot } from "../plotting/McCabePlot.js";
import { HandOffFooter, useEngineCsv } from "./engineBench.js";
import { KnobField, KnobNumber } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  MCCABE_LIMITS, MCCABE_OPENING, MCCABE_QUIZ, MCCABE_STEPS,
} from "./mccabeLesson.js";
import { OriginMark, type EngineRun } from "./origin.js";

/** The two engine columns of Example 9: one specification, two models. */
export const MCCABE_CMO_WITNESS = "steady/distillation/column02_simultaneous";
export const MCCABE_MESH_WITNESS = "steady/distillation/column06_fullMESH";

/** The reference specification of the worked examples: the opening values of
 *  the diagram's controls. */
export const MCCABE_REFERENCE: MccabeSpec = defaultSpec();
/** The reflux ratio of the examples, as a multiple of the minimum. */
export const MCCABE_REFERENCE_MULTIPLE = 1.3;
export const MCCABE_Q_VALUES: readonly number[] = [1.2, 1, 0.5, 0];
export const MCCABE_MULTIPLES: readonly number[] = [1.05, 1.1, 1.2, 1.3, 1.5, 2, 3, 5];
export const MCCABE_EFFICIENCIES: readonly number[] = [1, 0.7, 0.5];
export const MCCABE_ALPHA_AT: readonly number[] = [0.1, 0.5, 0.9];

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;
const MONO = { size: "xs", ff: "monospace" } as const;
const REFERENCE = ["the reference specification"] as const;

function fmt(x: number | null | undefined, d = 3): string {
  return x === null || x === undefined || !Number.isFinite(x) ? "—" : x.toFixed(d);
}
function fmtN(n: number | null | undefined): string {
  return n === null || n === undefined || Number.isNaN(n) ? "—" : Number.isFinite(n) ? String(n) : "infinite";
}

// Relative volatility at x on a curve: the ratio of y/(1 - y) at equilibrium to x/(1 - x).
export function alphaAt(curve: EqCurve, x: number): number {
  const y = yStar(curve, x);
  return (y / (1 - y)) / (x / (1 - x));
}

/** Fenske's minimum number of stages for a constant relative volatility. */
export function fenskeStages(xD: number, xB: number, alpha: number): number {
  return Math.log((xD / (1 - xD)) * ((1 - xB) / xB)) / Math.log(alpha);
}

/** One equilibrium stage of a staircase: the liquid and the vapour leaving it,
 *  and the operating line that gives the vapour of the stage below. */
export interface StageRow { n: number; x: number; y: number; line: "rectifying" | "stripping" | "" }

/** The stages of a staircase, top down.  The corner of stage k on the curve is
 *  point 2k - 1 of the polyline. */
export function stageRows(res: MccabeResult): StageRow[] {
  if (!Number.isFinite(res.nStages)) return [];
  const rows: StageRow[] = [];
  for (let k = 1; k <= res.nStages; k++) {
    const p = res.staircase[2 * k - 1];
    if (!p) break;
    rows.push({ n: k, x: p.x, y: p.y,
      line: k === res.nStages ? "" : k < res.feedStage ? "rectifying" : "stripping" });
  }
  return rows;
}

/** What the engine published for a column: the stage profile of the more
 *  volatile component and the KPIs the comparison reads. */
export interface PublishedColumn {
  unit: string; light: string;
  x: number[]; y: number[];
  R: number; D: number; B: number; q: number | null;
  nStages: number; feedStage: number; boilup: number | null;
}

/** Pick the column out of a run: the profile on the axis `stage` with a pair
 *  of x_ and y_ columns, the more volatile component being the one richer at
 *  the top, and the KPIs of the unit of the same name. */
export function publishedColumn(
  profiles: readonly { unit: string; xAxis?: string; columns: { [k: string]: number[] } }[] | undefined,
  kpis: { [unit: string]: { [key: string]: number } } | undefined,
): PublishedColumn | null {
  for (const p of profiles ?? []) {
    const comps = Object.keys(p.columns).filter((c) => c.startsWith("x_") && p.columns[`y_${c.slice(2)}`])
      .map((c) => c.slice(2));
    if (comps.length !== 2) continue;
    const top = (c: string): number => p.columns[`x_${c}`]?.[0] ?? 0;
    const light = top(comps[0]!) >= top(comps[1]!) ? comps[0]! : comps[1]!;
    const k = kpis?.[p.unit];
    const x = p.columns[`x_${light}`] ?? [], y = p.columns[`y_${light}`] ?? [];
    if (!k || x.length < 2 || y.length !== x.length) continue;
    const R = k["R"], D = k["D"], B = k["B"], nStages = k["nStages"], feedStage = k["feedStage"];
    if (R === undefined || D === undefined || B === undefined || nStages === undefined
      || feedStage === undefined) continue;
    const qKey = Object.keys(k).find((key) => /^feed_.+_q$/.test(key));
    return { unit: p.unit, light, x, y, R, D, B, q: qKey ? k[qKey]! : null,
      nStages, feedStage, boilup: k["V_boilup_kmol_h"] ?? null };
  }
  return null;
}

/** The departure of a column's passing streams from the rectifying line
 *  y = (R x + x_D)/(R + 1), over the cuts above the feed stage: x_D is the
 *  vapour of stage 1 (total condenser).  Returns the largest absolute
 *  departure and the stage whose liquid it belongs to. */
export function rectifyingResidual(col: PublishedColumn): { max: number; stage: number } {
  const xD = col.y[0]!;
  let max = 0, stage = 1;
  for (let n = 1; n < col.feedStage && n < col.x.length; n++) {
    const r = Math.abs(col.y[n]! - (col.R * col.x[n - 1]! + xD) / (col.R + 1));
    if (r > max) { max = r; stage = n; }
  }
  return { max, stage };
}

/** The page's staircase for a published column: the equilibrium curve is the
 *  column's own stage pairs (x_n, y_n) with the two pure ends, the products
 *  are the column's, the feed composition is the overall balance, and R and q
 *  are the column's. */
export function columnStaircase(col: PublishedColumn): { zF: number; xD: number; xB: number; res: MccabeResult } | null {
  const curve = eqCurveFromPoints([0, ...col.x, 1], [0, ...col.y, 1]);
  if (!curve || col.q === null) return null;
  const xD = col.y[0]!, xB = col.x[col.x.length - 1]!;
  const zF = (col.D * xD + col.B * xB) / (col.D + col.B);
  const res = buildMccabe(curve, { xF: zF, xD, xW: xB, R: col.R, q: col.q,
    totalCondenser: true, partialReboiler: true });
  return { zF, xD, xB, res };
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

export function McCabeTool({ catalogue, localUnifac, componentFiles }: {
  catalogue: ComponentMeta[];
  localUnifac: LocalUnifac;
  componentFiles: Record<string, string>;
}): JSX.Element {
  const prefs = useStore((s) => s.displayPrefs);
  const Pu = prefs.pressure;
  const [compA, setCompA] = useState("benzene");
  const [compB, setCompB] = useState("toluene");
  const [activity, setActivity] = useState("NRTL");
  const [eos, setEos] = useState("idealGas");
  const [P, setP] = useState(101325);   // Pa, canonical SI
  const [nPts, setNPts] = useState(60);

  const vleNames = useMemo(
    () => catalogue.filter((m) => m.vleAble).map((m) => m.name).sort(),
    [catalogue]);

  // The default model (same rule as the Explorer): a fitted-pair model with no
  // curated pair collapses to ideal; when the pair has UNIFAC groups instead,
  // default to predictive UNIFAC.  Fires only on a component change, so a
  // manual model pick for the same pair is respected.
  useEffect(() => {
    const unifacAble = (c: string) =>
      (metaByName(c, catalogue)?.hasUnifac ?? false) || hasUnifacGroups(c, localUnifac);
    if (!unifacAble(compA) || !unifacAble(compB)) return;
    setActivity((prev) =>
      (prev === "NRTL" || prev === "Wilson") && !hasPair(prev, compA, compB) ? "UNIFAC" : prev);
  }, [compA, compB, catalogue, localUnifac]);

  const pairOk = compA !== compB && !!metaByName(compA, catalogue)?.vleAble
    && !!metaByName(compB, catalogue)?.vleAble;
  const spec = useMemo<ExploreSpec | null>(() => pairOk
    ? binaryVleSpec({
        pair: [compA, compB], catalogue, kind: "mccabe",
        activity, eos, P, n: nPts, localUnifac,
        componentFiles: Object.keys(componentFiles).length > 0 ? componentFiles : undefined,
      })
    : null,
  [pairOk, compA, compB, catalogue, activity, eos, P, nPts, localUnifac, componentFiles]);

  const { csv, err, busy, advisories } = useEngineCsv(spec);
  // The plot reads y_eq_<more volatile>: the pair goes in the order the spec ran it.
  const [vA, vB] = orderBinaryByVolatility([compA, compB], catalogue);
  const mccabeCsv = csv ? dropCsvColumn(csv, "liquid_stable") : null;
  // The same curve the diagram draws, for the worked examples.
  const curve = useMemo(() => (mccabeCsv ? eqCurveFromTxyCsv(mccabeCsv, vA) : null), [mccabeCsv, vA]);

  // The two columns of Example 9 run when the page opens: nothing waits for a button.
  const cmoRun = useMethodRun(MCCABE_CMO_WITNESS, [], "", "choupoSolve");
  const meshRun = useMethodRun(MCCABE_MESH_WITNESS, [], "", "choupoSolve");

  // A fitted-pair model with no curated pair is announced, never drawn as if fitted.
  const idealLie = (activity === "NRTL" || activity === "Wilson") && pairOk
    && !hasPair(activity, compA, compB)
    ? `The catalogue holds no ${activity} pair for ${compA}–${compB}: the curve drawn is the ideal `
      + `mixture's and shows no azeotrope. UNIFAC predicts the pair from the components' groups; `
      + `a fitted ${activity} pair is added to the catalogue as a record.`
    : null;

  const alerts: React.ReactNode[] = [];
  if (err) alerts.push(<Alert key="err" color="red" variant="light">{err}</Alert>);
  if (!pairOk) alerts.push(
    <Alert key="pair" color="yellow" variant="light" title="Two different components required">
      The construction needs two different components that both carry vapour-liquid equilibrium data.
    </Alert>);
  if (idealLie) alerts.push(
    <Alert key="ideal" color="orange" variant="light" title="Ideal mixing assumed">
      <Text size="xs">{idealLie}</Text>
    </Alert>);
  if (advisories.length > 0) alerts.push(
    <Alert key="adv" color="yellow" variant="light" title="Solver advisory">
      {advisories.map((a) => <Text key={a} size="xs">{a}</Text>)}
    </Alert>);

  const where = `${vA}/${vB}, ${activity} liquid, ${eos} vapour, P = ${fmt(paToDisplay(P, Pu), 3)} ${pressureLabel(Pu)}`;
  const ref = MCCABE_REFERENCE;
  const refText = `x_F = ${fmt(ref.xF, 2)}, x_D = ${fmt(ref.xD, 2)}, x_B = ${fmt(ref.xW, 2)}, q = ${fmt(ref.q, 0)}`;

  // ---- the reference construction on the engine's curve --------------------------
  const base = curve ? buildMccabe(curve, ref) : null;
  const rMin = base ? base.rMin : null;
  const Rref = rMin !== null ? MCCABE_REFERENCE_MULTIPLE * rMin : null;
  const atRef = curve && Rref !== null ? buildMccabe(curve, { ...ref, R: Rref }) : null;

  const curveMarks = (arithmetic: string) => (
    <>
      <OriginMark of="engine" note={`the equilibrium curve y*(x), a choupoProps run: ${where}`} />
      <OriginMark of="page" note="the construction on that curve (gui/src/case/mccabeThiele.ts)"
        arithmetic={arithmetic} />
      <OriginMark of="assumption" assumed={`the reference specification: ${refText}; constant molar overflow`}
        set={REFERENCE} />
    </>
  );
  const pending = (
    <Text size="sm" c={err ? "red" : "dimmed"} data-example-pending="">
      {err ? err
        : !pairOk ? "The example needs a pair with vapour-liquid equilibrium data."
        : "The numbers of this example are computed on the engine's curve and appear when the run has finished."}
    </Text>
  );

  // ---- the figure and its controls, on the first screen --------------------------
  const plotPane = (
    <Box style={{ minWidth: 0, position: "relative" }}>
      {mccabeCsv ? (
        <McCabePlot csv={mccabeCsv} compA={vA} compB={vB} P={P} allowWide
          workedExample={{ multiple: MCCABE_REFERENCE_MULTIPLE }} />
      ) : (
        <Box style={{ height: 420, display: "flex", alignItems: "center", justifyContent: "center" }}>
          {busy
            ? <Group gap={8}><Loader size="sm" /><Text size="sm" c="dimmed">computing the equilibrium curve…</Text></Group>
            : <Text size="sm" c="dimmed" ta="center" maw={460}>
                The engine computes the equilibrium curve y*(x) of the pair at P; the operating
                lines and the staircase are constructed on it.
              </Text>}
        </Box>
      )}
    </Box>
  );

  const setupRail = (
    <>
      <KnobField label="light">
        <Select size="xs" searchable data={vleNames} value={compA} w="100%"
          onChange={(v) => setCompA(v ?? compA)} allowDeselect={false} />
      </KnobField>
      <KnobField label="heavy">
        <Select size="xs" searchable data={vleNames} value={compB} w="100%"
          onChange={(v) => setCompB(v ?? compB)} allowDeselect={false} />
      </KnobField>
      <KnobField label="γ (activity model)">
        <Select size="xs" data={["ideal", "NRTL", "Wilson", "UNIFAC"]} value={activity}
          onChange={(v) => setActivity(v ?? "NRTL")} w="100%" allowDeselect={false} />
      </KnobField>
      <KnobField label="EoS (vapour)">
        <Select size="xs" data={["idealGas", "SRK", "PR"]} value={eos}
          onChange={(v) => setEos(v ?? "idealGas")} w="100%" allowDeselect={false} />
      </KnobField>
      <KnobNumber label={`P (${pressureLabel(Pu)})`} value={paToDisplay(P, Pu)}
        onChange={(v) => setP(parsePressure(v, Pu))} />
      <KnobNumber label="points on the curve" value={nPts} min={2}
        onChange={setNPts} />
      {busy && (
        <Group gap={6} wrap="nowrap">
          <Loader size="xs" /><Text size="xs" c="dimmed">computing…</Text>
        </Group>
      )}
      {mccabeCsv && (
        <Button variant="light" size="compact-xs" color="accent"
          style={{ gridColumn: "1 / -1", justifySelf: "start" }}
          leftSection={<IconExternalLink size={14} />}
          aria-label="pop out McCabe analyzer"
          onClick={() => popOutExploreMccabe({
            csv: mccabeCsv, compA: vA, compB: vB, P, model: activity,
          })}>
          Open the diagram in a window
        </Button>
      )}
    </>
  );

  const benchCard = (
    <Box data-mccabe-bench="" p="xs" style={CARD}>
      {/*  The setup stands ABOVE the figure as one wrapping row, so the figure and its own controls have
          the full width of the column (Vítor, 2026-12-21: the controls were drawn over the diagram). */}
      <Stack gap="sm">
        <Stack gap={8} data-mccabe-setup="">
          <OriginMark of="assumption" note="the pair, the models and the pressure set here; R, q, the compositions and the tray efficiency set on the diagram" />
          <Box style={{ display: "grid", gap: 10, alignItems: "end", gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))" }}>
            {setupRail}
          </Box>
        </Stack>
        <Box style={{ minWidth: 0 }}>
          <OriginMark of={["engine", "page"]}
            note="y*(x) is a choupoProps run in this browser; the operating lines, the staircase and the stage counts are the page's geometry on that curve" />
          {plotPane}
        </Box>
      </Stack>
      <Text size="xs" c="dimmed" mt={4} data-mccabe-caption="">
        Abscissa: liquid mole fraction x of the more volatile component. Ordinate: vapour mole
        fraction y of the same component. Total pressure: {fmt(paToDisplay(P, Pu), 3)} {pressureLabel(Pu)},
        the same at every point of the curve. Curve: y*(x) from the engine. Lines: rectifying,
        stripping and q-line, for the reflux ratio R, the feed condition q and the compositions
        x_D, x_F and x_B (bottoms) set beside the diagram. Read-out: N as the fractional and the
        whole count of equilibrium stages, the trays, the feed stage, N_min, R_min and R/R_min.
      </Text>
    </Box>
  );

  // ---- Example 1: relative volatility along the engine's curve --------------------
  const exampleAlpha = (
    <Example n={1} title="Relative volatility along the engine's curve">
      <OriginMark of="engine" note={`the equilibrium curve y*(x), a choupoProps run: ${where}`} />
      <OriginMark of="page" arithmetic="α = [y*/(1 − y*)]/[x/(1 − x)], y* by linear interpolation of the engine's points" />
      {!curve ? pending : (
        <>
          <Table withTableBorder withColumnBorders fz="sm" maw={420} data-example-table="alpha">
            <Table.Thead><Table.Tr>
              <Table.Th>x</Table.Th><Table.Th>y*(x)</Table.Th><Table.Th>α</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {MCCABE_ALPHA_AT.map((x) => (
                <Table.Tr key={x}>
                  <Table.Td>{fmt(x, 2)}</Table.Td><Table.Td>{fmt(yStar(curve, x), 4)}</Table.Td>
                  <Table.Td>{fmt(alphaAt(curve, x), 3)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
          <Text size="sm">
            A curve of constant relative volatility would give one value in the third column.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 2: the operating lines at the reference reflux ---------------------
  const exampleLines = (
    <Example n={2} title="Operating lines at 1.3 times the minimum reflux">
      {curveMarks("slope R/(R + 1), intercept x_D/(R + 1); intersection with the q-line; stripping line through (x_B, x_B) and the intersection; boil-up ratio V̄/B = 1/(slope − 1)")}
      {!atRef || Rref === null ? pending : (
        <Text {...MONO} data-example-arithmetic="">
          R_min = {fmt(rMin, 3)};  R = {MCCABE_REFERENCE_MULTIPLE} R_min = {fmt(Rref, 3)};
          {" "}rectifying line: y = {fmt(atRef.rol.m, 4)} x + {fmt(atRef.rol.b, 4)};
          {" "}intersection with the q-line: ({fmt(atRef.feedInt.x, 4)}, {fmt(atRef.feedInt.y, 4)});
          {" "}stripping line: y = {fmt(atRef.sol.m, 4)} x − {fmt(-atRef.sol.b, 4)};
          {" "}L̄/V̄ = {fmt(atRef.sol.m, 4)};  boil-up ratio V̄/B = {fmt(1 / (atRef.sol.m - 1), 3)}.
        </Text>
      )}
    </Example>
  );

  // ---- Example 3: the feed condition at a fixed reflux ratio ----------------------
  const exampleQ = (
    <Example n={3} title="Feed condition at a fixed reflux ratio">
      {curveMarks("q-line slope q/(q − 1); R_min(q) from the pinch; N by the staircase at the reflux ratio of Example 2")}
      {!curve || Rref === null ? pending : (
        <>
          <Table withTableBorder withColumnBorders fz="sm" maw={620} data-example-table="q">
            <Table.Thead><Table.Tr>
              <Table.Th>q</Table.Th><Table.Th>slope of the q-line</Table.Th><Table.Th>R_min</Table.Th>
              <Table.Th>R/R_min</Table.Th><Table.Th>N</Table.Th><Table.Th>feed stage</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {MCCABE_Q_VALUES.map((q) => {
                const r = buildMccabe(curve, { ...ref, q, R: Rref });
                return (
                  <Table.Tr key={q}>
                    <Table.Td>{fmt(q, 1)}</Table.Td>
                    <Table.Td>{r.qVertical ? "vertical" : fmt(r.qLine?.m, 2)}</Table.Td>
                    <Table.Td>{fmt(r.rMin, 3)}</Table.Td>
                    <Table.Td>{r.rMin > 0 ? fmt(Rref / r.rMin, 2) : "—"}</Table.Td>
                    <Table.Td>{fmtN(r.nStages)}</Table.Td>
                    <Table.Td>{Number.isFinite(r.nStages) ? r.feedStage : "—"}</Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
          <Text size="sm">
            R = {fmt(Rref, 3)} in every row. A feed of lower q has a larger minimum reflux, so the
            same reflux ratio is a smaller multiple of it; a row at or below its minimum has an
            infinite count.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 4: the stages of the staircase ----------------------------------
  const rows = atRef ? stageRows(atRef) : [];
  const exampleStages = (
    <Example n={4} title="Stage compositions of the staircase">
      {curveMarks("x_n from y*(x_n) = y_n; y_{n+1} from the operating line of the section; the line changes on the first stage below the intersection")}
      {!atRef || Rref === null ? pending : rows.length === 0 ? (
        <Text size="sm">No finite stage count at this specification (at or below the minimum reflux): the staircase is not drawn.</Text>
      ) : (
        <>
          <Table withTableBorder withColumnBorders fz="sm" maw={560} data-example-table="stages">
            <Table.Thead><Table.Tr>
              <Table.Th>stage n</Table.Th><Table.Th>x_n</Table.Th><Table.Th>y_n</Table.Th>
              <Table.Th>line to stage n + 1</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {rows.slice(0, 40).map((r) => (
                <Table.Tr key={r.n}>
                  <Table.Td>{r.n}{r.n === atRef.feedStage ? " (feed)" : ""}{r.n === atRef.nStages ? " (reboiler)" : ""}</Table.Td>
                  <Table.Td>{fmt(r.x, 4)}</Table.Td><Table.Td>{fmt(r.y, 4)}</Table.Td>
                  <Table.Td>{r.line || "—"}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
          <Text {...MONO} data-example-arithmetic="">
            R = {fmt(Rref, 3)};  N = {fmtN(atRef.nStages)} (fractional {fmt(atRef.nStagesFractional, 2)});
            {" "}feed stage {atRef.feedStage};  trays with a total condenser and a partial reboiler: {fmtN(atRef.trays)}.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 5: the minimum number of stages ---------------------------------
  const aD = curve ? alphaAt(curve, ref.xD) : null;
  const aB = curve ? alphaAt(curve, ref.xW) : null;
  const aMean = aD !== null && aB !== null && aD > 0 && aB > 0 ? Math.sqrt(aD * aB) : null;
  const exampleNmin = (
    <Example n={5} title="Minimum number of stages, stepped and by Fenske">
      {curveMarks("N_min by steps between the curve and the diagonal; Fenske with the geometric mean of α at x_D and x_B")}
      {!base || aMean === null ? pending : (
        <Text {...MONO} data-example-arithmetic="">
          stepped on the curve: N_min = {fmtN(base.nMin)};  α at x_D = {fmt(aD, 3)};  α at x_B = {fmt(aB, 3)};
          {" "}geometric mean = {fmt(aMean, 3)};  Fenske: N_min ={" "}
          {aMean > 1 ? fmt(fenskeStages(ref.xD, ref.xW, aMean), 2) : "undefined (α ≤ 1 at a product)"}.
        </Text>
      )}
    </Example>
  );

  // ---- Example 6: the minimum reflux from the pinch -----------------------------
  const pinch = curve ? minimumReflux(curve, ref.xF, ref.xD, ref.q) : null;
  const yAtFeed = curve ? yStar(curve, ref.xF) : null;
  const exampleRmin = (
    <Example n={6} title="Minimum reflux from the pinch">
      {curveMarks("pinch (x_p, y_p); R_min = (x_D − y_p)/(y_p − x_p)")}
      {!pinch || yAtFeed === null ? pending : !pinch.pinch ? (
        <Text size="sm">The q-line does not meet the curve at this specification.</Text>
      ) : (
        <>
          <Text {...MONO} data-example-arithmetic="">
            pinch: x_p = {fmt(pinch.pinch.x, 4)}, y_p = {fmt(pinch.pinch.y, 4)};
            {" "}R_min = ({fmt(ref.xD, 2)} − {fmt(pinch.pinch.y, 4)})/({fmt(pinch.pinch.y, 4)} − {fmt(pinch.pinch.x, 4)}) ={" "}
            {fmt(pinch.rMin, 3)}.
          </Text>
          <Text size="sm">
            {Math.abs(pinch.pinch.x - ref.xF) < 1e-6
              ? <>The pinch is where the q-line meets the curve, at the feed composition (y* at x_F = {fmt(yAtFeed, 4)}).</>
              : <>The pinch lies above the feed composition: the rectifying line is tangent to the curve
                before it reaches the q-line (y* at x_F = {fmt(yAtFeed, 4)}).</>}
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 7: stages against the multiple of the minimum reflux ----------------
  const exampleMultiple = (
    <Example n={7} title="Stages against the multiple of the minimum reflux">
      {curveMarks("R = multiple × R_min; N by the staircase; V/V_min = (R + 1)/(R_min + 1)")}
      {!curve || !base || rMin === null ? pending : (
        <>
          <Table withTableBorder withColumnBorders fz="sm" maw={520} data-example-table="multiple">
            <Table.Thead><Table.Tr>
              <Table.Th>R/R_min</Table.Th><Table.Th>R</Table.Th><Table.Th>N</Table.Th>
              <Table.Th>V/V_min</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {MCCABE_MULTIPLES.map((m) => {
                const r = buildMccabe(curve, { ...ref, R: m * rMin });
                return (
                  <Table.Tr key={m}>
                    <Table.Td>{fmt(m, 2)}</Table.Td><Table.Td>{fmt(m * rMin, 3)}</Table.Td>
                    <Table.Td>{fmtN(r.nStages)}</Table.Td>
                    <Table.Td>{fmt((m * rMin + 1) / (rMin + 1), 3)}</Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
          <Text size="sm">
            R_min = {fmt(rMin, 3)} and N_min = {fmtN(base.nMin)} are the two limits of the table.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 8: trays at three Murphree efficiencies ---------------------------
  const exampleMurphree = (
    <Example n={8} title="Trays at three Murphree efficiencies">
      {curveMarks("y_eff = y_op + E_MV (y* − y_op) on the trays; the partial reboiler steps to y*")}
      {!curve || Rref === null ? pending : (
        <>
          <Table withTableBorder withColumnBorders fz="sm" maw={460} data-example-table="murphree">
            <Table.Thead><Table.Tr>
              <Table.Th>E_MV</Table.Th><Table.Th>steps</Table.Th><Table.Th>trays</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {MCCABE_EFFICIENCIES.map((e) => {
                const r = buildMccabe(curve, { ...ref, R: Rref, efficiency: e });
                return (
                  <Table.Tr key={e}>
                    <Table.Td>{fmt(e, 1)}</Table.Td><Table.Td>{fmtN(r.nStages)}</Table.Td>
                    <Table.Td>{fmtN(r.trays)}</Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
          <Text size="sm">
            R = {fmt(Rref, 3)}, total condenser, partial reboiler: the trays are the steps less the reboiler.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 9: two columns of the engine on one specification ------------------
  const cmo = cmoRun.result ? publishedColumn(cmoRun.result.profiles, cmoRun.result.kpis) : null;
  const mesh = meshRun.result ? publishedColumn(meshRun.result.profiles, meshRun.result.kpis) : null;
  const cmoMark: EngineRun = { mode: "live", case: MCCABE_CMO_WITNESS, busy: cmoRun.busy };
  const meshMark: EngineRun = { mode: "live", case: MCCABE_MESH_WITNESS, busy: meshRun.busy };
  const stair = cmo ? columnStaircase(cmo) : null;
  const colErr = cmoRun.err ?? meshRun.err;
  const colRow = (label: string, f: (c: PublishedColumn) => string) => (
    <Table.Tr>
      <Table.Td>{label}</Table.Td><Table.Td>{cmo ? f(cmo) : "—"}</Table.Td><Table.Td>{mesh ? f(mesh) : "—"}</Table.Td>
    </Table.Tr>
  );
  const exampleColumns = (
    <Example n={9} title="Two columns of the engine on one specification">
      <Box data-engine-half={MCCABE_CMO_WITNESS}>
        <OriginMark of="engine" note="column02_simultaneous: model simultaneous, constant molar overflow; its stage profile and KPIs" run={cmoMark} />
        <OriginMark of="engine" note="column06_fullMESH: the same column with an energy balance on every stage; its stage profile and KPIs" run={meshMark} />
        <OriginMark of="page" note="arithmetic on the published profiles"
          arithmetic="departure = max |y_{n+1} − (R x_n + x_D)/(R + 1)| over the cuts above the feed stage; z_F = (D x_D + B x_B)/(D + B); the staircase on the stage pairs (x_n, y_n) of the first column" />
        {!cmo || !mesh ? (
          <Text size="sm" c={colErr ? "red" : "dimmed"} data-example-pending="">
            {colErr ?? "The numbers of this example are read from the two engine runs and appear when they have finished."}
          </Text>
        ) : (
          <Stack gap={6} mt={6}>
            <Table withTableBorder withColumnBorders fz="sm" maw={720} data-example-table="columns">
              <Table.Thead><Table.Tr>
                <Table.Th>quantity</Table.Th><Table.Th>constant molar overflow</Table.Th>
                <Table.Th>stage energy balances</Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                {colRow("equilibrium stages; feed stage", (c) => `${c.nStages}; ${c.feedStage}`)}
                {colRow("reflux ratio R", (c) => fmt(c.R, 2))}
                {colRow("feed condition q (enthalpic)", (c) => fmt(c.q, 4))}
                {colRow(`x_D (${cmo.light})`, (c) => fmt(c.y[0], 4))}
                {colRow(`x_B (${cmo.light})`, (c) => fmt(c.x[c.x.length - 1], 4))}
                {colRow("boil-up, kmol/h", (c) => fmt(c.boilup, 1))}
                {colRow("largest departure from the rectifying line", (c) => rectifyingResidual(c).max.toExponential(1))}
                {colRow("at the liquid of stage", (c) => String(rectifyingResidual(c).stage))}
              </Table.Tbody>
            </Table>
            {stair && (
              <Text {...MONO} data-example-arithmetic="">
                construction on the {cmo.x.length} stage pairs of the constant-molar-overflow column
                (the curve interpolated between them): z_F = {fmt(stair.zF, 4)};
                {" "}R_min = {fmt(stair.res.rMin, 3)};  R/R_min = {stair.res.rMin > 0 ? fmt(cmo.R / stair.res.rMin, 2) : "—"};
                {" "}N = {fmtN(stair.res.nStages)} (fractional {fmt(stair.res.nStagesFractional, 2)}), optimum feed stage{" "}
                {Number.isFinite(stair.res.nStages) ? stair.res.feedStage : "—"};  the column was declared with{" "}
                {cmo.nStages} stages and the feed on stage {cmo.feedStage}.
              </Text>
            )}
            <Text size="sm">
              Both columns have the declared stages, feed stage, reflux ratio and distillate rate. The
              passing streams of the constant-molar-overflow column lie on the rectifying line to the
              tolerance of its solution; those of the column with stage energy balances leave it by
              the amount in the table, and its product compositions and boil-up differ accordingly.
            </Text>
          </Stack>
        )}
      </Box>
    </Example>
  );

  // ---- the chapter: one section per quantity or method, titled by it -------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: MCCABE_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "equilibrium-curve", title: MCCABE_STEPS[0]!.title,
      pieces: [bench(benchCard), bench(<HandOffFooter spec={spec} alerts={[]} />),
        { kind: "step", n: 1 }, bench(exampleAlpha)] },
    section("constant-molar-overflow", 2),
    section("operating-lines", 3, bench(exampleLines)),
    section("q-line", 4, bench(exampleQ)),
    section("stepping", 5, bench(exampleStages)),
    section("feed-stage", 6),
    section("total-reflux", 7, bench(exampleNmin)),
    section("minimum-reflux", 8, bench(exampleRmin)),
    section("reflux-multiple", 9, bench(exampleMultiple)),
    section("murphree", 10, bench(exampleMurphree)),
    section("azeotropes", 11),
    section("rigorous-column", 12, bench(exampleColumns)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Binary distillation: the McCabe-Thiele method",
    question: MCCABE_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {!base || !atRef || Rref === null
            ? <>The reference numbers appear when the engine has computed the curve.</>
            : <>For {where}, at {refText}: R<sub>min</sub> = {fmt(rMin, 3)}, N<sub>min</sub> ={" "}
              {fmtN(base.nMin)}, and N = {fmtN(atRef.nStages)} at R = {MCCABE_REFERENCE_MULTIPLE} R<sub>min</sub> ={" "}
              {fmt(Rref, 3)}.</>}
        </Text>
        <OriginMark of={["engine", "page"]}
          note="the equilibrium curve is the engine's; the pinch, the steps at total reflux and the staircase are the page's geometry on it" />
      </Group>
    ),
    steps: MCCABE_STEPS, quiz: MCCABE_QUIZ, limits: MCCABE_LIMITS,
    blocks,
  };
  return <LessonDocument tool="mccabe" doc={doc} alerts={alerts} />;
}
