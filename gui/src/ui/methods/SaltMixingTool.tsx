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
  SaltMixingTool -- "Salt mixtures: Pitzer mixing parameters from ternary
  solubility", a handbook chapter (C535 rollout, step 6; DEV.md 4c C316).

  THE TASK (CLAUDE.md section 10): from a measured solubility curve of
  NaCl + KCl + water, say what a second salt does to the first one's
  solubility and why, how much of that the single-salt data already
  predict, what the two mixing parameters theta and psi add, and whether a
  value fitted at one temperature holds at another.

  WHAT IS THE ENGINE'S.  Example 3 runs the shipped witness
  props/electrolyte/pitzer_gamma_hamer_wu (choupoProps, in the browser) and
  sets its single-salt gamma+- beside this chapter's own Pitzer arithmetic;
  the mixture half of that example and the engine's fit of theta and psi
  (Example 5) are RECORDED runs (saltMixingEngineRecord.ts,
  saltMixingKNaClRecord.ts) with the case and the commit named.  Every
  other number is the chapter's own arithmetic (saltMixingModel.ts, pure and
  tested), marked as such.
\*---------------------------------------------------------------------------*/

import { useMemo, useState, type ReactNode } from "react";
import {
  Alert, Badge, Box, Checkbox, Group, Loader, SegmentedControl, Slider, Stack, Table, Text, Title,
} from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import { formatSig } from "../../state/displayUnits.js";
import { Plot, darkLayout } from "../plotting/plotly.js";
import { SortTh, useSortable } from "../SortableTable.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import { NH4NaDiagnosisCard, NH4NaFieldsCard, NH4NaZeroCard } from "./SaltMixingNH4Na.js";
import {
  SALT_MIXING_LIMITS, SALT_MIXING_OPENING, SALT_MIXING_QUIZ, SALT_MIXING_STEPS,
} from "./saltMixingLesson.js";
import {
  FARELO_1993, FARELO_2005, FARELO_TABLE1, FARELO_TABLE2, LITERATURE_MIXING,
} from "./saltMixingData.js";
import { ENGINE_MIXTURES, ENGINE_RECORD, ENGINE_SINGLE_SALT } from "./saltMixingEngineRecord.js";
import { KNACL_CASE, KNACL_FIT, KNACL_HELD } from "./saltMixingKNaClRecord.js";
import { lnGammaPair, lnGammaPMSingle, MOLAR_MASS } from "./saltMixingMath.js";
import {
  binaryFromKsp, branchCurve, commonIonTable, coolingDesign, eutonicAt, FIT_HALF_WIDTH,
  FIT_TEMPERATURES, fitAt, isothermAt, KCL, KSP_KCL, KSP_NACL, lnKspCatalogue, lnKspMeasured,
  measuredBinaryMolality, MODELS, NACL, PSI_CAT, rowPredictions, scoreModels, sixSystems,
  THETA_CAT, type ModelId,
} from "./saltMixingModel.js";

/** The shipped witness the chapter runs (props, 25 C, six 1-1 salts). */
export const SALT_MIXING_WITNESS = "props/electrolyte/pitzer_gamma_hamer_wu";

const BORDER = "var(--mantine-color-default-border)";
const g = (v: number | null | undefined): string =>
  v === null || v === undefined ? "—" : formatSig(v);

/** A worked example: headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={{ border: `1px solid ${BORDER}`, borderRadius: 6 }}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}


// ---- the engine's single-salt kernel, run live ----------------------------------

const csvNamed = (files: { [k: string]: string } | undefined, name: string): string =>
  Object.entries(files ?? {}).find(([k]) => k === name || k.endsWith(`/${name}`))?.[1] ?? "";

/** Rows (m, gamma+-) of a pitzerActivity table: header m,gamma_pm,phi,a_w,... */
export function readGammaRows(csv: string): { m: number; gpm: number }[] {
  return csv.trim().split("\n").slice(1)
    .map((l) => l.split(","))
    .map((c) => ({ m: Number(c[0]), gpm: Number(c[1]) }))
    .filter((r) => Number.isFinite(r.m) && Number.isFinite(r.gpm));
}

/** The row of the table whose molality is nearest to `m`. */
export function nearestRow(rows: readonly { m: number; gpm: number }[], m: number): { m: number; gpm: number } | null {
  let best: { m: number; gpm: number } | null = null;
  for (const r of rows) if (best === null || Math.abs(r.m - m) < Math.abs(best.m - m)) best = r;
  return best;
}

const SINGLE_SALT_POINTS: readonly { salt: "NaCl" | "KCl"; file: string; op: string; m: number }[] = [
  { salt: "NaCl", file: "pitzer_nacl.csv", op: "gamma_nacl", m: 1 },
  { salt: "NaCl", file: "pitzer_nacl.csv", op: "gamma_nacl", m: 3 },
  { salt: "NaCl", file: "pitzer_nacl.csv", op: "gamma_nacl", m: 6 },
  { salt: "KCl", file: "pitzer_kcl.csv", op: "gamma_kcl", m: 1 },
  { salt: "KCl", file: "pitzer_kcl.csv", op: "gamma_kcl", m: 3 },
  { salt: "KCl", file: "pitzer_kcl.csv", op: "gamma_kcl", m: 4.5 },
];

// ---- Experiment pieces ---------------------------------------------------------

const plotBox = (h = 360) => ({ width: "100%", height: h });
const layout = (title: string, x: string, y: string, extra: Record<string, unknown> = {}) => ({
  ...darkLayout,
  title: { text: title, font: { ...darkLayout.font, size: 13 } },
  xaxis: { ...darkLayout.xaxis, title: { text: x } },
  yaxis: { ...darkLayout.yaxis, title: { text: y } },
  legend: { ...darkLayout.legend, orientation: "h", y: -0.25 },
  margin: { ...darkLayout.margin, b: 110 },
  ...extra,
});

// ---- Experiment pieces ---------------------------------------------------------

function BinaryFigure(): JSX.Element {
  const data = useMemo(() => {
    const Ts = Array.from({ length: 36 }, (_, i) => 293 + i * 2);
    const tr: unknown[] = [];
    for (const s of ["NaCl", "KCl"] as const) {
      const mw = MOLAR_MASS[s]!;
      const pts = FARELO_TABLE1[s];
      tr.push({ x: pts.map((p) => p[0]), y: pts.map((p) => p[1]), type: "scatter",
        mode: "markers", name: `${s} measured (Farelo 1993, Table 1)` });
      tr.push({ x: Ts, y: Ts.map((T) => measuredBinaryMolality(s, T) * mw), type: "scatter",
        mode: "lines", line: { dash: "dot" }, name: `${s} Farelo's correlation (Table 2)` });
      tr.push({ x: Ts, y: Ts.map((T) => binaryFromKsp(s, T, lnKspCatalogue(s, T)) * mw),
        type: "scatter", mode: "lines", name: `${s} from the catalogue K_sp (logK25, dH) + Pitzer` });
    }
    return tr;
  }, []);
  return (
    <Box data-figure="binary" style={plotBox()}>
      <Plot data={data} useResizeHandler style={{ width: "100%", height: "100%" }}
        layout={layout("Binary solubility: the catalogue's K_sp(T) against the measurement",
          "T  [K]", "solubility  [g salt / kg water]")} />
    </Box>
  );
}

function BranchFigures({ model, fitRep }: { model: ModelId; fitRep: ReturnType<typeof fitAt> }): JSX.Element {
  const figs = useMemo(() => (["NaCl", "KCl"] as const).map((sat) => {
    const tr: unknown[] = [];
    for (const c of [50, 100, 150]) {
      const curve = branchCurve(sat, c, model, fitRep.fit);
      tr.push({ x: curve.T, y: curve.S, type: "scatter", mode: "lines",
        name: `model, ${c} g ${sat === "NaCl" ? "KCl" : "NaCl"}/kg` });
      const rows = fitRep.inRows.concat(fitRep.outRows)
        .filter((r) => r.src.sat === sat && r.src.otherGkg === c);
      tr.push({ x: rows.map((r) => r.T), y: rows.map((r) => r.src.satGkg), type: "scatter",
        mode: "markers", name: `measured, ${c} g/kg` });
    }
    return { sat, tr };
  }), [model, fitRep]);
  return (
    <Group grow align="flex-start" data-figure="branches">
      {figs.map((f) => (
        <Box key={f.sat} style={plotBox(380)}>
          <Plot data={f.tr} useResizeHandler style={{ width: "100%", height: "100%" }}
            layout={layout(`${f.sat} saturated, in ${f.sat === "NaCl" ? "KCl" : "NaCl"} solutions`,
              "T  [K]", `${f.sat} solubility  [g / kg water]`)} />
        </Box>
      ))}
    </Group>
  );
}

function ResidualFigure({ model, fitRep }: { model: ModelId; fitRep: ReturnType<typeof fitAt> }): JSX.Element {
  const data = useMemo(() => {
    const pr = rowPredictions(model, fitRep);
    const ins = pr.filter((p) => p.inWindow), outs = pr.filter((p) => !p.inWindow);
    return [
      { x: ins.map((p) => p.row.T), y: ins.map((p) => p.errGkg), type: "scatter", mode: "markers",
        marker: { size: 9 }, name: "rows in the fit window (in-sample)" },
      { x: outs.map((p) => p.row.T), y: outs.map((p) => p.errGkg), type: "scatter", mode: "markers",
        name: "rows outside it (held out)" },
      { x: pr.map((p) => p.row.T), y: pr.map((p) => -p.row.src.delta), type: "scatter", mode: "markers",
        marker: { symbol: "x", size: 6 }, name: "Farelo et al.'s own model (−Δ, Tables 3-4)" },
    ];
  }, [model, fitRep]);
  return (
    <Box data-figure="residuals" style={plotBox()}>
      <Plot data={data} useResizeHandler style={{ width: "100%", height: "100%" }}
        layout={layout("Predicted − measured, every row of Tables 3 and 4", "T  [K]",
          "predicted − measured  [g / kg water]")} />
    </Box>
  );
}

function IsothermFigure({ T, model, fitRep }: { T: number; model: ModelId; fitRep: ReturnType<typeof fitAt> }): JSX.Element {
  const data = useMemo(() => {
    const tr: unknown[] = [];
    for (const id of (model === "zero" ? ["zero"] : ["zero", model]) as ModelId[]) {
      const iso = isothermAt(T, id, fitRep.fit);
      const lab = MODELS.find((m) => m.id === id)!.label;
      tr.push({ x: iso.branchM.map((p) => p.mM), y: iso.branchM.map((p) => p.mN), type: "scatter",
        mode: "lines", name: `NaCl branch, ${lab}` });
      tr.push({ x: iso.branchN.map((p) => p.mM), y: iso.branchN.map((p) => p.mN), type: "scatter",
        mode: "lines", name: `KCl branch, ${lab}` });
      if (iso.eu) tr.push({ x: [iso.eu.mM], y: [iso.eu.mN], type: "scatter", mode: "markers",
        marker: { size: 11, symbol: "diamond" }, name: `eutonic, ${lab}` });
    }
    const near = fitRep.inRows.concat(fitRep.outRows).filter((r) => Math.abs(r.T - T) <= FIT_HALF_WIDTH);
    tr.push({ x: near.map((r) => (r.sat === "M" ? r.mSat : r.mOther)),
      y: near.map((r) => (r.sat === "M" ? r.mOther : r.mSat)), type: "scatter", mode: "markers",
      marker: { size: 8, symbol: "circle-open" }, name: `measured rows within ±${FIT_HALF_WIDTH} K` });
    return tr;
  }, [T, model, fitRep]);
  return (
    <Box data-figure="isotherm" style={plotBox(400)}>
      <Plot data={data} useResizeHandler style={{ width: "100%", height: "100%" }}
        layout={layout(`Phase diagram at ${g(T)} K`, "m NaCl  [mol / kg water]", "m KCl  [mol / kg water]")} />
    </Box>
  );
}

function ModelTable({ fitRep }: { fitRep: ReturnType<typeof fitAt> }): JSX.Element {
  const rows = useMemo(() => scoreModels(fitRep), [fitRep]);
  const s = useSortable(rows, {
    model: (r) => r.label, theta: (r) => r.thetaText, psi: (r) => r.psi,
    win: (r) => r.window.rms, out: (r) => r.outside.rms, bias: (r) => r.outside.bias,
  });
  return (
    <Table withTableBorder fz="xs" data-table="models">
      <Table.Thead><Table.Tr>
        <SortTh s={s} k="model">model</SortTh><SortTh s={s} k="theta">θ [kg/mol]</SortTh>
        <SortTh s={s} k="psi">ψ [kg²/mol²]</SortTh>
        <SortTh s={s} k="win">rms, rows in the window [g/kg] (n = {fitRep.inRows.length})</SortTh>
        <SortTh s={s} k="out">rms, rows outside [g/kg] (n = {fitRep.outRows.length})</SortTh>
        <SortTh s={s} k="bias">bias outside [g/kg]</SortTh>
      </Table.Tr></Table.Thead>
      <Table.Tbody>
        {s.rows.map((r) => (
          <Table.Tr key={r.id} data-model={r.id}>
            <Table.Td>{r.label}{r.id === "fit" && <Badge ml={6} size="xs" variant="light">in-sample in the window</Badge>}</Table.Td>
            <Table.Td>{r.id === "holmes" ? r.thetaText : g(Number(r.thetaText))}</Table.Td>
            <Table.Td>{g(r.psi)}</Table.Td>
            <Table.Td>{g(r.window.rms)}</Table.Td>
            <Table.Td>{g(r.outside.rms)}</Table.Td>
            <Table.Td>{g(r.outside.bias)}</Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  );
}


function CommonIonTable({ model, fitRep }: { model: ModelId; fitRep: ReturnType<typeof fitAt> }): JSX.Element {
  const rows = useMemo(() => commonIonTable(model, fitRep.fit), [model, fitRep]);
  return (
    <Box data-revealed="common-ion">
      <OriginMark of={["page", "reference"]}
        note="solved with the chapter's arithmetic at 298.15 K; measured: Farelo et al. 1993, Tables 2 and 3" />
      <Table withTableBorder fz="xs" mt={4}>
        <Table.Thead><Table.Tr>
          <Table.Th>KCl [g/kg water]</Table.Th><Table.Th>common ion alone (γ frozen) [g NaCl/kg]</Table.Th>
          <Table.Th>θ = ψ = 0 [g/kg]</Table.Th><Table.Th>{MODELS.find((m) => m.id === model)!.label} [g/kg]</Table.Th>
          <Table.Th>measured [g/kg] (at T)</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {rows.map((r) => (
            <Table.Tr key={r.kclGkg}>
              <Table.Td>{r.kclGkg}</Table.Td><Table.Td>{g(r.frozen)}</Table.Td>
              <Table.Td>{g(r.zero)}</Table.Td><Table.Td>{g(r.model)}</Table.Td>
              <Table.Td>{g(r.measured)} ({g(r.measuredT)} K)</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      <Text size="xs" c="dimmed" mt={4}>
        The frozen column keeps γ_Na and γ_Cl at their values in the pure saturated NaCl solution: the
        common-ion effect alone. At every KCl content the full model lies below it, so the change of
        ionic strength adds to the fall of the NaCl solubility instead of opposing it; near 6 mol/kg
        the γ± of NaCl already rises with the ionic strength.
      </Text>
    </Box>
  );
}

function EutonicTable({ T, fitRep }: { T: number; fitRep: ReturnType<typeof fitAt> }): JSX.Element {
  const zero = useMemo(() => eutonicAt(T, "zero", fitRep.fit), [T, fitRep]);
  const fitted = useMemo(() => eutonicAt(T, "fit", fitRep.fit), [T, fitRep]);
  if (!zero || !fitted) return <Text size="sm" c="dimmed">No eutonic point is found at {g(T)} K.</Text>;
  return (
    <Box data-revealed="eutonic">
      <OriginMark of={["page", "assumption"]}
        note={`eutonic solved with the chapter's arithmetic; fitted model: θ and ψ from the rows within ±${FIT_HALF_WIDTH} K of ${g(fitRep.Tfit)} K`} />
      <Table withTableBorder fz="xs" mt={4}>
        <Table.Thead><Table.Tr><Table.Th /><Table.Th>m NaCl</Table.Th><Table.Th>m KCl</Table.Th>
          <Table.Th>total [mol/kg water]</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody>
          <Table.Tr><Table.Td>θ = ψ = 0</Table.Td><Table.Td>{g(zero.mM)}</Table.Td>
            <Table.Td>{g(zero.mN)}</Table.Td><Table.Td>{g(zero.mM + zero.mN)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>fitted θ, ψ</Table.Td><Table.Td>{g(fitted.mM)}</Table.Td>
            <Table.Td>{g(fitted.mN)}</Table.Td><Table.Td>{g(fitted.mM + fitted.mN)}</Table.Td></Table.Tr>
        </Table.Tbody>
      </Table>
      {Math.abs(T - fitRep.Tfit) > FIT_HALF_WIDTH && (
        <Text size="xs" c="dimmed" mt={4}>
          This temperature is outside the fit window: the fitted row is a held-out prediction here.
        </Text>
      )}
    </Box>
  );
}

function SixSystemsTable(): JSX.Element {
  const rows = useMemo(() => sixSystems(), []);
  return (
    <Box data-revealed="largest-mixing">
      <OriginMark of={["page", "reference"]}
        note="measured: Farelo, Fernandes & Avelino 2005 (rows 295-301 K); binaries-only and literature columns solved with the chapter's arithmetic" />
      <Table withTableBorder fz="xs" mt={4}>
        <Table.Thead><Table.Tr>
          <Table.Th>system</Table.Th><Table.Th>T [K]</Table.Th><Table.Th>second salt [mol/kg]</Table.Th>
          <Table.Th>measured [mol/kg]</Table.Th><Table.Th>θ = ψ = 0 [mol/kg]</Table.Th>
          <Table.Th>Pitzer &amp; Kim θ, ψ [mol/kg]</Table.Th><Table.Th>source</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {rows.flatMap((s) => s.rows.map((r, i) => (
            <Table.Tr key={`${s.sys.id}-${i}`} data-system={s.sys.id}>
              <Table.Td>{i === 0 ? s.sys.label : ""}</Table.Td><Table.Td>{g(r.T)}</Table.Td>
              <Table.Td>{g(r.mSecond)}</Table.Td><Table.Td>{g(r.measured)}</Table.Td>
              <Table.Td>{s.computed ? g(r.zero) : "not computed"}</Table.Td>
              <Table.Td>{g(r.lit)}</Table.Td>
              <Table.Td>Table {r.table}, p. {r.page}</Table.Td>
            </Table.Tr>
          )))}
        </Table.Tbody>
      </Table>
      {rows.map((s) => (
        <Text key={s.sys.id} size="xs" c="dimmed" mt={2}>
          {s.sys.label}: {s.computed
            ? `mean (measured − prediction with θ = ψ = 0) = ${g(s.meanDevZeroPct)} % of the measured solubility; ${s.why}`
            : `not computed: ${s.why}`}
        </Text>
      ))}
      <Text size="xs" c="dimmed" mt={4}>
        Each AlCl₃ brings three chlorides (a common-ion effect three times larger per mole) and an
        Al³⁺ that meets Na⁺ or K⁺ with unequal charge, the case in which the electrostatic E_θ term
        is not zero.
      </Text>
    </Box>
  );
}

function DesignTable({ model, fitRep }: { model: ModelId; fitRep: ReturnType<typeof fitAt> }): JSX.Element {
  const [Thot, setThot] = useState(353.15);
  const [Tcold, setTcold] = useState(298.15);
  const r = useMemo(() => coolingDesign(Thot, Tcold, model, fitRep.fit), [Thot, Tcold, model, fitRep]);
  return (
    <Box data-design="">
      <Badge color="grape" variant="light" mb={4} styles={{ root: { textTransform: "none" } }}>
        solubility balance only: no energy balance, no kinetics
      </Badge>
      <Group grow mt={4}>
        <Box><Text size="xs">hot brine, saturated with both: {g(Thot)} K</Text>
          <Slider size="xs" min={313.15} max={358.15} step={5} value={Thot} onChange={setThot} label={null} /></Box>
        <Box><Text size="xs">cooled to: {g(Tcold)} K</Text>
          <Slider size="xs" min={293.15} max={333.15} step={5} value={Tcold} onChange={setTcold} label={null} /></Box>
      </Group>
      <Box mt={8}>
        <OriginMark of={["page", "assumption"]}
          note={`solved with the chapter's arithmetic and the model "${MODELS.find((m) => m.id === model)!.label}"; the temperatures are set by the sliders`} />
        {r && Tcold < Thot ? (
          <Table withTableBorder fz="xs" mt={4}>
            <Table.Tbody>
              <Table.Tr><Table.Td>hot brine (eutonic at {g(Thot)} K)</Table.Td>
                <Table.Td>{g(r.hot.mM)} mol NaCl + {g(r.hot.mN)} mol KCl per kg water</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>KCl left in solution at {g(Tcold)} K</Table.Td>
                <Table.Td>{g(r.coldN)} mol/kg water</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>KCl crystallised</Table.Td>
                <Table.Td>{g(r.kclCrystallisedGkg)} g per kg water</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>NaCl saturation ratio at {g(Tcold)} K (IAP/K_sp)</Table.Td>
                <Table.Td>{g(r.naclSaturationRatioCold)} {r.naclSaturationRatioCold < 1
                  ? "(below 1: NaCl stays dissolved)" : "(at or above 1: NaCl crystallises too)"}</Table.Td></Table.Tr>
            </Table.Tbody>
          </Table>
        ) : <Text size="xs" c="dimmed" mt={4}>The result requires a cold temperature below the hot one.</Text>}
      </Box>
    </Box>
  );
}

// ---- Verify pieces ------------------------------------------------------------------

function EngineTable(): JSX.Element {
  const rows = useMemo(() => [
    ...ENGINE_MIXTURES.flatMap((e) => {
      const p = lnGammaPair(e.mNa, e.mK, e.T, NACL, KCL, THETA_CAT.value, PSI_CAT.value);
      return [
        { key: `${e.name}-Na`, what: `γ Na⁺, ${e.mNa} NaCl + ${e.mK} KCl, ${e.T} K`, engine: e.gammaNa, page: Math.exp(p.lnM) },
        { key: `${e.name}-K`, what: `γ K⁺, same solution`, engine: e.gammaK, page: Math.exp(p.lnN) },
        { key: `${e.name}-Cl`, what: `γ Cl⁻, same solution`, engine: e.gammaCl, page: Math.exp(p.lnX) },
      ];
    }),
    ...ENGINE_SINGLE_SALT.map((e) => ({
      key: `${e.salt}-${e.T}-${e.m}`, what: `γ± ${e.salt} alone, ${e.m} mol/kg, ${e.T} K`,
      engine: e.gammaPM, page: Math.exp(lnGammaPMSingle(e.m, e.T, e.salt === "NaCl" ? NACL : KCL)),
    })),
  ], []);
  return (
    <Box data-table="engine">
      <OriginMark of={["engine", "page"]}
        note={`engine: a recorded ${ENGINE_RECORD.binary} run at commit ${ENGINE_RECORD.commit} (${ENGINE_RECORD.date}), pitzerHMW speciate and pitzerActivity, every record from data/standards/; page: the chapter's arithmetic`} />
      <Table withTableBorder fz="xs" mt={4}>
        <Table.Thead><Table.Tr><Table.Th>quantity</Table.Th><Table.Th>engine</Table.Th>
          <Table.Th>chapter</Table.Th><Table.Th>|Δ ln γ|</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody>
          {rows.map((r) => (
            <Table.Tr key={r.key}><Table.Td>{r.what}</Table.Td>
              <Table.Td ff="monospace">{r.engine.toPrecision(9)}</Table.Td>
              <Table.Td ff="monospace">{r.page.toPrecision(9)}</Table.Td>
              <Table.Td ff="monospace">{Math.abs(Math.log(r.page / r.engine)).toExponential(1)}</Table.Td></Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      <Text size="xs" c="dimmed" mt={4}>
        The mixtures differ by 1e-8 to 4e-7 in ln γ, and only there: the engine's `pH 7.0` keeps
        H⁺ and OH⁻ (10⁻⁸ to 10⁻⁶ mol/kg) in solution, so its ionic strength is larger by that much,
        growing with temperature as water dissociates more.  The single-salt rows agree to the
        nine digits the engine writes.  Full digits are shown here because this table is a check,
        not a result.
      </Text>
    </Box>
  );
}

function RecordsTable(): JSX.Element {
  const rows = [
    { what: "NaCl single-salt Pitzer", file: NACL.file,
      value: `β⁰ ${NACL.beta0}, β¹ ${NACL.beta1}, Cφ ${NACL.Cphi}; T form ${NACL.tForm}`, source: NACL.source },
    { what: "KCl single-salt Pitzer", file: KCL.file,
      value: `β⁰ ${KCL.beta0}, β¹ ${KCL.beta1}, Cφ ${KCL.Cphi}; T form ${KCL.tForm}`, source: KCL.source },
    { what: "θ(K, Na)", file: THETA_CAT.file, value: String(THETA_CAT.value), source: THETA_CAT.source },
    { what: "ψ(K, Na, Cl)", file: PSI_CAT.file, value: String(PSI_CAT.value), source: PSI_CAT.source },
    { what: `halite K_sp`, file: KSP_NACL.file,
      value: `logK25 ${KSP_NACL.logK25}, dH ${KSP_NACL.dH} J/mol (calorimetric ΔH_sol ${KSP_NACL.calorimetricDH ?? "—"} J/mol)`,
      source: KSP_NACL.source },
    { what: `sylvite K_sp`, file: KSP_KCL.file,
      value: `logK25 ${KSP_KCL.logK25}, dH ${KSP_KCL.dH} J/mol (calorimetric ΔH_sol ${KSP_KCL.calorimetricDH ?? "—"} J/mol)`,
      source: KSP_KCL.source },
  ];
  const s = useSortable(rows, { what: (r) => r.what, file: (r) => r.file });
  return (
    <Box data-table="records">
      <OriginMark of="reference" note="the catalogue records, as the engine reads them" />
      <Table withTableBorder fz="xs" mt={4}>
        <Table.Thead><Table.Tr><SortTh s={s} k="what">record</SortTh><SortTh s={s} k="file">file</SortTh>
          <Table.Th>values</Table.Th><Table.Th>source it names</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody>
          {s.rows.map((r) => (
            <Table.Tr key={r.what}><Table.Td>{r.what}</Table.Td><Table.Td ff="monospace">{r.file}</Table.Td>
              <Table.Td>{r.value}</Table.Td><Table.Td>{r.source}</Table.Td></Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Box>
  );
}

function KspTable(): JSX.Element {
  const rows = [293.15, 298.15, 323.15, 343.15].flatMap((T) => (["NaCl", "KCl"] as const).map((s) => ({
    key: `${s}-${T}`, salt: s, T,
    lnCat: lnKspCatalogue(s, T), lnMeas: lnKspMeasured(s, T),
    mCat: binaryFromKsp(s, T, lnKspCatalogue(s, T)), mMeas: measuredBinaryMolality(s, T),
  })));
  const st = useSortable(rows, { salt: (r) => r.salt, T: (r) => r.T,
    dev: (r) => 100 * (r.mCat - r.mMeas) / r.mMeas });
  return (
    <Box data-table="ksp">
      <OriginMark of={["page", "reference"]}
        note="catalogue: logK25 and dH of the solid phase; measured: Farelo et al. 1993 Table 2 with the single-salt γ± of the chapter's arithmetic" />
      <Table withTableBorder fz="xs" mt={4}>
        <Table.Thead><Table.Tr><SortTh s={st} k="salt">salt</SortTh><SortTh s={st} k="T">T [K]</SortTh>
          <Table.Th>log₁₀ K_sp, catalogue</Table.Th><Table.Th>log₁₀ K_sp, from the measured binary</Table.Th>
          <Table.Th>binary m from the catalogue K_sp [mol/kg]</Table.Th><Table.Th>measured binary m [mol/kg]</Table.Th>
          <SortTh s={st} k="dev">deviation [%]</SortTh></Table.Tr></Table.Thead>
        <Table.Tbody>
          {st.rows.map((r) => (
            <Table.Tr key={r.key}><Table.Td>{r.salt}</Table.Td><Table.Td>{g(r.T)}</Table.Td>
              <Table.Td>{g(r.lnCat / Math.LN10)}</Table.Td><Table.Td>{g(r.lnMeas / Math.LN10)}</Table.Td>
              <Table.Td>{g(r.mCat)}</Table.Td><Table.Td>{g(r.mMeas)}</Table.Td>
              <Table.Td>{g(100 * (r.mCat - r.mMeas) / r.mMeas)}</Table.Td></Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Box>
  );
}

function DataTable({ model, fitRep }: { model: ModelId; fitRep: ReturnType<typeof fitAt> }): JSX.Element {
  const rows = useMemo(() => rowPredictions(model, fitRep), [model, fitRep]);
  const s = useSortable(rows, {
    table: (r) => r.row.src.table, T: (r) => r.row.T, other: (r) => r.row.src.otherGkg,
    meas: (r) => r.row.src.satGkg, pred: (r) => r.predGkg, err: (r) => r.errGkg,
    delta: (r) => r.row.src.delta, win: (r) => (r.inWindow ? 0 : 1),
  });
  return (
    <Box data-table="rows">
      <OriginMark of={["reference", "page"]}
        note="measured and Δ: Farelo et al. 1993, Tables 3 and 4 (p. 143), as published; prediction: the chapter's arithmetic, with the model chosen above" />
      <Box style={{ maxHeight: 360, overflowY: "auto" }} mt={4}>
        <Table withTableBorder fz="xs" stickyHeader>
          <Table.Thead><Table.Tr>
            <SortTh s={s} k="table">table</SortTh><SortTh s={s} k="T">T [K]</SortTh>
            <SortTh s={s} k="other">other salt [g/kg]</SortTh><SortTh s={s} k="meas">measured [g/kg]</SortTh>
            <SortTh s={s} k="pred">predicted [g/kg]</SortTh><SortTh s={s} k="err">pred − meas [g/kg]</SortTh>
            <SortTh s={s} k="delta">Farelo Δ (exp − calc) [g/kg]</SortTh><SortTh s={s} k="win">fit window</SortTh>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {s.rows.map((r, i) => (
              <Table.Tr key={i}>
                <Table.Td>{r.row.src.table} ({r.row.src.sat})</Table.Td><Table.Td>{r.row.T}</Table.Td>
                <Table.Td>{r.row.src.otherGkg}</Table.Td><Table.Td>{r.row.src.satGkg}</Table.Td>
                <Table.Td>{g(r.predGkg)}</Table.Td><Table.Td>{g(r.errGkg)}</Table.Td>
                <Table.Td>{r.row.src.delta}</Table.Td><Table.Td>{r.inWindow ? "in-sample" : "held out"}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}


// ---- Example 3, the live half ---------------------------------------------------

function SingleSaltLive({ run }: { run: ReturnType<typeof useMethodRun> }): JSX.Element {
  const files = run.result?.csvFiles;
  const tables = {
    "pitzer_nacl.csv": readGammaRows(csvNamed(files, "pitzer_nacl.csv")),
    "pitzer_kcl.csv": readGammaRows(csvNamed(files, "pitzer_kcl.csv")),
  };
  const aad = (op: string): number | undefined =>
    run.result?.operationResults?.find((o) => o.name === op)?.diagnostics?.["gamma_AAD_pct"];
  const rows = SINGLE_SALT_POINTS.flatMap((p) => {
    const r = nearestRow(tables[p.file as keyof typeof tables], p.m);
    if (!r) return [];
    const mine = Math.exp(lnGammaPMSingle(r.m, 298.15, p.salt === "NaCl" ? NACL : KCL));
    return [{ ...p, m: r.m, engine: r.gpm, mine }];
  });
  return (
    <Box data-live-engine="">
      <OriginMark of={["engine", "page"]}
        note={`engine: the shipped case ${SALT_MIXING_WITNESS}, operation pitzerActivity, run by choupoProps in the browser; chapter: the single-salt sum of saltMixingMath.ts at the same molality`} />
      {run.busy && (
        <Group gap={6} mt={4}><Loader size="xs" /><Text size="xs" c="dimmed">The engine is computing the single-salt kernel…</Text></Group>
      )}
      {run.err && (
        <Alert color="red" variant="light" mt={4} title="The engine stopped before the end of the run">{run.err}</Alert>
      )}
      {rows.length > 0 ? (
        <Table withTableBorder fz="xs" mt={4} data-table="live-single-salt">
          <Table.Thead><Table.Tr><Table.Th>salt, 298.15 K</Table.Th><Table.Th>m [mol/kg]</Table.Th>
            <Table.Th>γ±, engine</Table.Th><Table.Th>γ±, chapter</Table.Th><Table.Th>|Δ ln γ±|</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {rows.map((r) => (
              <Table.Tr key={`${r.salt}-${r.m}`}>
                <Table.Td>{r.salt}</Table.Td><Table.Td>{g(r.m)}</Table.Td>
                <Table.Td ff="monospace">{r.engine.toPrecision(6)}</Table.Td>
                <Table.Td ff="monospace">{r.mine.toPrecision(6)}</Table.Td>
                <Table.Td ff="monospace">{Math.abs(Math.log(r.mine / r.engine)).toExponential(1)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      ) : !run.busy && !run.err && <Text size="sm" c="dimmed">The comparison is drawn when the engine run has finished.</Text>}
      {(aad("gamma_nacl") !== undefined || aad("gamma_kcl") !== undefined) && (
        <Text size="xs" c="dimmed" mt={4}>
          The same run compares the engine's γ± with the evaluated tables of Hamer &amp; Wu (1972): mean absolute
          deviation {g(aad("gamma_nacl"))} % for NaCl and {g(aad("gamma_kcl"))} % for KCl, with the catalogue's
          parameters unrefitted.
        </Text>
      )}
    </Box>
  );
}

// ---- the page --------------------------------------------------------------------

export function SaltMixingTool(): JSX.Element {
  const [Tfit, setTfit] = useState<number>(FIT_TEMPERATURES[0]);
  const [fitPsi, setFitPsi] = useState(true);
  const [model, setModel] = useState<ModelId>("fit");
  const [Tiso, setTiso] = useState(298.15);
  const fitRep = useMemo(() => fitAt(Tfit, fitPsi), [Tfit, fitPsi]);
  const f = fitRep.fit;
  const scores = useMemo(() => scoreModels(fitRep), [fitRep]);
  const fitScore = scores.find((x) => x.id === "fit")!;
  const catScore = scores.find((x) => x.id === "catalogue")!;
  const run = useMethodRun(SALT_MIXING_WITNESS, [], "base", "choupoProps");

  // ---- the figure and its controls: first on the page ---------------------------
  const bench = (
    <Stack gap="xs" data-card="fit">
      <Group gap={12} align="flex-end" wrap="wrap">
        <Box>
          <Text size="xs" mb={2}>θ and ψ fitted to the rows within ±{FIT_HALF_WIDTH} K of</Text>
          <SegmentedControl size="xs" value={String(Tfit)} onChange={(v) => setTfit(Number(v))}
            data={FIT_TEMPERATURES.map((t) => ({ label: `${t} K`, value: String(t) }))} />
        </Box>
        <Checkbox size="xs" label="ψ fitted as well as θ" checked={fitPsi}
          onChange={(e) => setFitPsi(e.currentTarget.checked)} />
        <Box>
          <Text size="xs" mb={2}>model drawn in the figures</Text>
          <SegmentedControl size="xs" value={model} onChange={(v) => setModel(v as ModelId)}
            data={MODELS.map((m) => ({ label: m.label, value: m.id }))} />
        </Box>
      </Group>
      <Box data-fit-result="">
        <OriginMark of={["page", "reference", "assumption"]}
          note={`fitted with the chapter's arithmetic to ${f.n} measured rows (Farelo et al. 1993, Tables 3-4); the window and whether ψ is fitted are set by the controls`} />
        <Text size="sm" mt={4}>
          θ = <b>{g(f.theta)}</b> kg/mol, ψ = <b>{f.fitPsi ? g(f.psi) : "0 (not fitted)"}</b> kg²/mol²
          {f.corr !== null && <> · correlation of the two estimates {g(f.corr)}</>}
        </Text>
        <Text size="sm">
          in-sample rms ({fitScore.window.n} rows fitted): <b>{g(fitScore.window.rms)}</b> g/kg · held-out rms
          ({fitScore.outside.n} rows at other temperatures): <b>{g(fitScore.outside.rms)}</b> g/kg, bias{" "}
          {g(fitScore.outside.bias)} g/kg
        </Text>
      </Box>
      <Box>
        <Text size="xs">temperature of the phase diagram: {g(Tiso)} K</Text>
        <Slider size="xs" min={293.15} max={353.15} step={5} value={Tiso} onChange={setTiso} label={null} />
      </Box>
      <IsothermFigure T={Tiso} model={model} fitRep={fitRep} />
    </Stack>
  );

  // ---- Example 1: the solubility product at 298.15 K ------------------------------
  const T0 = 298.15;
  const mSat0 = measuredBinaryMolality("NaCl", T0);
  const gpm0 = Math.exp(lnGammaPMSingle(mSat0, T0, NACL));
  const exampleKsp = (
    <Example n={1} title="Solubility product of NaCl at 298.15 K from the measured solubility">
      <OriginMark of={["page", "reference"]}
        arithmetic="K_sp = (m_sat γ±)²; γ± from the single-salt Pitzer sum with the catalogue's NaCl record"
        note="m_sat: Farelo et al. 1993, Table 2 correlation; the record's logK25 is read from data/standards/components/NaCl.dat" />
      <Text size="sm" data-example-ksp="">
        m_sat = {g(mSat0)} mol/kg water and γ± = {g(gpm0)}, so K_sp = ({g(mSat0)} × {g(gpm0)})² = {g(Math.exp(lnKspMeasured("NaCl", T0)))}
        (mol/kg)², log₁₀ K_sp = {g(lnKspMeasured("NaCl", T0) / Math.LN10)}. The catalogue's record carries
        log₁₀ K₂₅ = {KSP_NACL.logK25} for halite at 25 °C.
      </Text>
    </Example>
  );

  // ---- Example 2: the common-ion effect -------------------------------------------
  const exampleCommon = (
    <Example n={2} title="Solubility of NaCl in KCl solutions at 298.15 K">
      <CommonIonTable model={model} fitRep={fitRep} />
    </Example>
  );

  // ---- Example 3: the chapter's gamma beside the engine's --------------------------
  const exampleEngine = (
    <Example n={3} title="Activity coefficients of the chapter beside the engine's">
      <Text size="sm">
        Single-salt kernel (live): the shipped case is run by the engine and read at the molalities below.
      </Text>
      <SingleSaltLive run={run} />
      <Text size="sm" mt={4}>
        Mixture (recorded): four NaCl + KCl solutions evaluated by the engine's PitzerHMW package and by the
        chapter's two-cation sum, with the catalogue's θ and ψ.
      </Text>
      <EngineTable />
    </Example>
  );

  // ---- Example 4: the K_sp routes --------------------------------------------------
  const exampleRoutes = (
    <Example n={4} title="Binary solubility from the catalogue's K_sp and from the measurement">
      <OriginMark of={["page", "reference"]}
        note="points and dotted lines: Farelo et al. 1993 Tables 1 and 2; the other lines: the catalogue K_sp (logK25, van't Hoff dH) solved with the catalogue's single-salt Pitzer" />
      <BinaryFigure />
      <Text size="xs" c="dimmed">
        Above 300 K the catalogue's sylvite constant, carried by a van&apos;t Hoff enthalpy of {KSP_KCL.dH} J/mol,
        falls away from the measured KCl solubility; the record lists a calorimetric dissolution enthalpy of{" "}
        {KSP_KCL.calorimetricDH ?? "—"} J/mol. The ternary estimates therefore anchor K_sp(T) on the measured
        binary (second route).
      </Text>
      <KspTable />
    </Example>
  );

  // ---- Example 5: the estimate beside the engine's ---------------------------------
  const exampleEstimate = (
    <Example n={5} title="Estimates of θ and ψ: the chapter's and the engine's">
      <OriginMark of={["page", "engine", "reference"]}
        note={`engine: recorded ${KNACL_CASE.operation} of the case ${KNACL_CASE.caseDir} at commit ${KNACL_CASE.engineCommit} (its expected file); chapter: fitted live; literature: Pitzer & Kim 1974, Table I`} />
      <Table withTableBorder fz="xs" data-table="estimates">
        <Table.Thead><Table.Tr><Table.Th>estimate</Table.Th><Table.Th>rows</Table.Th><Table.Th>θ [kg/mol]</Table.Th>
          <Table.Th>ψ [kg²/mol²]</Table.Th><Table.Th>correlation</Table.Th><Table.Th>in-sample error</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody>
          <Table.Tr data-estimate="chapter"><Table.Td>chapter, K_sp anchored on the measured binary, window ±{FIT_HALF_WIDTH} K of {g(Tfit)} K</Table.Td>
            <Table.Td>{f.n}</Table.Td><Table.Td>{g(f.theta)}</Table.Td><Table.Td>{f.fitPsi ? g(f.psi) : "0 (not fitted)"}</Table.Td>
            <Table.Td>{f.corr !== null ? g(f.corr) : "—"}</Table.Td><Table.Td>rms {g(fitScore.window.rms)} g/kg</Table.Td></Table.Tr>
          <Table.Tr data-estimate="engine"><Table.Td>engine, catalogue K(T) of the solids, window {KNACL_CASE.window}</Table.Td>
            <Table.Td>{KNACL_FIT.nFit}</Table.Td>
            <Table.Td>{g(KNACL_FIT.theta)} ± {g(KNACL_FIT.thetaSe)}</Table.Td>
            <Table.Td>{g(KNACL_FIT.psi)} ± {g(KNACL_FIT.psiSe)}</Table.Td>
            <Table.Td>{g(KNACL_FIT.correlation)}</Table.Td>
            <Table.Td>AAD {g(KNACL_FIT.inSampleAadPct)} %, max {g(KNACL_FIT.inSampleMaxPct)} %</Table.Td></Table.Tr>
          {LITERATURE_MIXING.map((l) => (
            <Table.Tr key={l.system}><Table.Td>{l.system}, {l.basis}, {l.T} ({l.where})</Table.Td><Table.Td>—</Table.Td>
              <Table.Td>{l.theta}</Table.Td><Table.Td>{l.psi}</Table.Td><Table.Td>—</Table.Td><Table.Td>—</Table.Td></Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      <Text size="xs" c="dimmed">
        The catalogue's θ and ψ ({THETA_CAT.value}, {PSI_CAT.value}), held without a fit, leave an in-sample rms
        of {g(catScore.window.rms)} g/kg in the chapter's window and, in the engine's case, a mean absolute
        deviation of {g(KNACL_HELD.aadPctNaCl)} % of the solubility on the {KNACL_HELD.nNaCl} NaCl-field rows and{" "}
        {g(KNACL_HELD.aadPctKCl)} % on the {KNACL_HELD.nKCl} KCl-field rows. In the engine's fit the NaCl field
        and the KCl field alone give different values of θ and ψ, a disagreement the engine's verdict on the fit records; the
        correlation of nearly −1 means that only a combination of the two is determined.
      </Text>
    </Example>
  );

  // ---- Example 6: held-out temperatures ---------------------------------------------
  const exampleHeldOut = (
    <Example n={6} title="Models scored inside and outside the fit window">
      <ModelTable fitRep={fitRep} />
      <Text size="xs" c="dimmed">
        A mixing parameter fitted to one salt pair at one temperature is in-sample there: its small error at {g(Tfit)} K
        says only that two numbers can follow {f.n} points. The held-out rows are the only ones that could have
        contradicted it. Farelo et al. report an experimental reproducibility of ±0.6 g/kg.
      </Text>
      <BranchFigures model={model} fitRep={fitRep} />
      <ResidualFigure model={model} fitRep={fitRep} />
    </Example>
  );

  // ---- Example 7..9 ----------------------------------------------------------------
  const exampleEutonic = (
    <Example n={7} title="Eutonic point of NaCl + KCl at the temperature of the phase diagram">
      <Text size="sm">Temperature of the phase diagram above the figure: {g(Tiso)} K.</Text>
      <EutonicTable T={Tiso} fitRep={fitRep} />
    </Example>
  );
  const exampleSix = (
    <Example n={8} title="NaCl or KCl in solutions of NH₄Cl, LiCl and AlCl₃">
      <SixSystemsTable />
    </Example>
  );
  const exampleCooling = (
    <Example n={9} title="KCl crystallised by cooling a brine saturated with both salts">
      <DesignTable model={model} fitRep={fitRep} />
    </Example>
  );

  // ---- records, rows and sources -----------------------------------------------------
  const dataNode = (
    <Stack gap="md">
      <Box><Title order={5}>Catalogue records read</Title><RecordsTable /></Box>
      <Box><Title order={5}>Every measured row, with the chosen model</Title><DataTable model={model} fitRep={fitRep} /></Box>
      <Box px="sm" py="xs" data-card="sources" style={{ border: `1px solid ${BORDER}`, borderRadius: 6 }}>
        <Title order={5} mb={4}>Sources of the measured data</Title>
        <Text size="xs">{FARELO_1993.cite} doi:{FARELO_1993.doi}. Tables 1-4, pp. 142-143;
          Table 2 constants {FARELO_TABLE2.NaCl.c.join(", ")} (NaCl) and {FARELO_TABLE2.KCl.c.join(", ")} (KCl).</Text>
        <Text size="xs" mt={4}>{FARELO_2005.cite} doi:{FARELO_2005.doi}. Tables 1, 2, 5, 6, 8 and 9,
          pp. 1471-1473, rows between 295 and 301 K.</Text>
        <Text size="xs" c="dimmed" mt={4}>Every row was checked against the printed table; one misreading of
          the text layer was corrected (1993 Table 4, first row, Δ = 0.27).</Text>
      </Box>
    </Stack>
  );

  const stepBlock = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: SALT_MIXING_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const node = (n: ReactNode): Piece => ({ kind: "bench", node: n });
  const blocks: LessonBlock[] = [
    //  The figure and its controls stand before the text: the figure's top is on the first screen.
    { id: "solubility-product", title: SALT_MIXING_STEPS[0]!.title,
      pieces: [node(bench), { kind: "step", n: 1 }, node(exampleKsp)] },
    stepBlock("common-ion", 2, node(exampleCommon)),
    stepBlock("pitzer-mixing", 3, node(exampleEngine)),
    stepBlock("ksp-origin", 4, node(exampleRoutes)),
    stepBlock("estimation", 5, node(exampleEstimate)),
    stepBlock("held-out", 6, node(exampleHeldOut)),
    stepBlock("eutonic", 7, node(exampleEutonic)),
    stepBlock("other-salts", 8, node(exampleSix)),
    stepBlock("cooling", 9, node(exampleCooling)),
    stepBlock("end-points", 10, node(<NH4NaFieldsCard />), node(<NH4NaZeroCard />), node(<NH4NaDiagnosisCard />)),
    { id: "records", title: "Records and measured rows", pieces: [node(dataNode)] },
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Salt mixtures: Pitzer mixing parameters from ternary solubility",
    question: SALT_MIXING_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          NaCl + KCl + water: θ = {g(f.theta)} kg/mol and ψ = {f.fitPsi ? g(f.psi) : "0"} kg²/mol² fitted to the
          {" "}{f.n} rows within ±{FIT_HALF_WIDTH} K of {g(Tfit)} K; the engine's fit of the 293.0-303.3 K rows gives
          θ = {g(KNACL_FIT.theta)} and ψ = {g(KNACL_FIT.psi)}, correlated at {g(KNACL_FIT.correlation)}.
        </Text>
        <OriginMark of={["page", "engine"]}
          note={`the first fit is the chapter's arithmetic; the second is the recorded ${KNACL_CASE.operation} of ${KNACL_CASE.caseDir}`} />
      </Group>
    ),
    steps: SALT_MIXING_STEPS, quiz: SALT_MIXING_QUIZ, limits: SALT_MIXING_LIMITS,
    blocks,
  };
  return <LessonDocument tool="salt-mixing" doc={doc} />;
}

export default SaltMixingTool;
