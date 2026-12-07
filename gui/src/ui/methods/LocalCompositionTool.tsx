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
  LOCAL-COMPOSITION MODELS -- Wilson, NRTL and UNIQUAC as a handbook chapter
  with a live engine (C535, docs/design/c535-handbook-chapter.md).

  One chapter for three models: they share the local-composition relation and
  differ in the excess function built on it.

  THE FIGURE is one choupoProps run in the browser: three propertyScan1D
  operations on acetone + methanol, one per model, at the temperature set
  (localCompositionBench.ts builds the scratch case and reads the catalogue's
  records).  The worked examples set the page's evaluation of each equation,
  from the same records, beside the engine's row; every number carries its
  origin mark.  The text is in localCompositionLesson.ts.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { Alert, Badge, Box, Group, Loader, Slider, Stack, Table, Text, Title } from "@mantine/core";

import { useCaseFilesRun } from "../../case/methodRun.js";
import { XYPlot } from "./AdsorptionIsothermsTool.js";
import { KnobField } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  LC_HOST, LC_MODELS, LC_PAIR, LC_ROWS, R_GAS, Z_COORD,
  curvature, excessGibbs, gammaScanFromCsv, lcCase, lcCsv, lcRecords, nrtlLnGamma, nrtlTauG,
  uniquacParts, uniquacTau, wilsonLambda, wilsonLnGamma, wilsonSizeOnly,
  type GammaScan, type LcModel, type LcRecords,
} from "./localCompositionBench.js";
import { LC_LIMITS, LC_OPENING, LC_QUIZ, LC_STEPS } from "./localCompositionLesson.js";
import { OriginMark, type EngineRun } from "./origin.js";

const INK = "var(--mantine-color-dimmed)";
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;
const COLOR: Readonly<Record<LcModel, string>> = {
  Wilson: "var(--mantine-color-blue-6)",
  NRTL: "var(--mantine-color-orange-6)",
  UNIQUAC: "var(--mantine-color-teal-7)",
};

/** Temperatures of the control: 298.15 K to 338.15 K in steps of 5 K. */
const T_MIN = 298.15, T_STEP = 5, T_STEPS = 8;
/** Composition step of the control: the spacing of the engine's rows. */
const X_STEP = 1 / (LC_ROWS - 1);

const fx = (v: number | null | undefined, d: number): string =>
  (v !== null && v !== undefined && Number.isFinite(v) ? v.toFixed(d) : "…");

/** A worked example: headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

const WAIT = (
  <Text size="sm" c="dimmed">The example is evaluated once the engine's run and the catalogue's records are in hand.</Text>
);

export function LocalCompositionTool(): JSX.Element {
  const [tStep, setTStep] = useState(5);
  const [row, setRow] = useState((LC_ROWS - 1) / 2);
  const T = T_MIN + T_STEP * tStep;
  const [c1, c2] = LC_PAIR;

  const run = useCaseFilesRun(() => lcCase(T), `local-composition:${T.toFixed(2)}`, "choupoProps");
  const live: EngineRun = { mode: "live", case: LC_HOST, busy: run.busy, runKey: T.toFixed(2) };

  const scans = useMemo(() => {
    const out = {} as Record<LcModel, GammaScan | null>;
    for (const m of LC_MODELS) out[m] = gammaScanFromCsv(run.result?.csvFiles?.[lcCsv(m)]);
    return out;
  }, [run.result]);
  const ready = LC_MODELS.every((m) => scans[m] !== null && scans[m]!.x1.length === LC_ROWS);

  const records = useMemo((): { rec: LcRecords | null; err: string | null } => {
    try { return { rec: lcRecords(), err: null }; }
    catch (e) { return { rec: null, err: e instanceof Error ? e.message : String(e) }; }
  }, []);
  const rec = records.rec;

  const x1 = row * X_STEP;
  const at = (m: LcModel): { g1: number; g2: number } | null => {
    const s = scans[m];
    const g1 = s?.g1[row], g2 = s?.g2[row];
    return ready && g1 !== undefined && g2 !== undefined ? { g1, g2 } : null;
  };

  const alerts = (run.err || records.err) ? (
    <Alert color="red" variant="light" title={run.err ? "The engine stopped the run" : "A catalogue record could not be read"}>
      <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{run.err ?? records.err}</Text>
    </Alert>
  ) : null;

  // ---- the figure and its controls: first on the page -------------------------
  const series = useMemo(() => {
    if (!ready) return [];
    const out: { name: string; color: string; line: (readonly [number, number])[]; dash?: string }[] = [];
    let top = 1;
    for (const m of LC_MODELS) {
      const s = scans[m]!;
      top = Math.max(top, ...s.g1, ...s.g2);
      out.push({ name: `${m}, γ1`, color: COLOR[m], line: s.x1.map((x, i) => [x, s.g1[i]!] as const) });
      out.push({ name: `${m}, γ2`, color: COLOR[m], dash: "5 4", line: s.x1.map((x, i) => [x, s.g2[i]!] as const) });
    }
    out.push({ name: "composition read", color: INK, dash: "2 3", line: [[x1, 1], [x1, top]] });
    return out;
  }, [ready, scans, x1]);

  const figureBench = (
    <Stack gap="xs" data-card="local-composition-figure">
      <Text size="xs" c={INK}>
        Activity coefficients of {c1} (1) and {c2} (2) at {T.toFixed(2)} K against the liquid mole fraction of {c1}
        {" "}(mol/mol), by the three models.  Full lines γ1, dashed lines γ2; both are dimensionless.
      </Text>
      <Box style={{ display: "grid", gap: 14, gridTemplateColumns: "minmax(200px, 240px) 1fr" }}>
        <Stack gap={10}>
          <OriginMark of="assumption" set={["temperature", "liquid composition x1"]} />
          <KnobField label={`temperature = ${T.toFixed(2)} K`}>
            <Slider min={0} max={T_STEPS} step={1} value={tStep} onChange={setTStep} label={null} />
          </KnobField>
          <KnobField label={`x1 = ${x1.toFixed(2)} mol/mol`}>
            <Slider min={0} max={LC_ROWS - 1} step={1} value={row} onChange={setRow} label={null} />
          </KnobField>
          {run.busy && (
            <Group gap={6} wrap="nowrap">
              <Loader size="xs" />
              <Text size="xs" c={INK}>computing the three scans…</Text>
            </Group>
          )}
          <Stack gap={4}>
            {LC_MODELS.map((m) => (
              <Badge key={m} variant="light" tt="none" style={{ color: COLOR[m] }}>
                {m}: γ1 = {fx(at(m)?.g1, 4)}, γ2 = {fx(at(m)?.g2, 4)}
              </Badge>
            ))}
          </Stack>
        </Stack>
        <Box style={{ minWidth: 0 }}>
          <OriginMark of="engine" run={live}
            note="three propertyScan1D operations, one per model, in a scratch copy of the named case with the components and the operations replaced; the pair parameters are the catalogue's records" />
          {ready ? (
            <XYPlot series={series} tight
              xLabel={`x1, liquid mole fraction of ${c1}, mol/mol`}
              yLabel="activity coefficient γ, dimensionless"
              ariaLabel={`Activity coefficients of ${c1} and ${c2} against liquid composition at one temperature, `
                + "computed by the engine with the Wilson, NRTL and UNIQUAC equations"} />
          ) : (
            <Text size="sm" c={INK}>
              {run.busy ? "computing the three scans…" : "the engine's scans have yet to arrive"}
            </Text>
          )}
          <Group gap={12} mt={4}>
            {LC_MODELS.map((m) => (
              <Text key={m} size="xs" style={{ color: COLOR[m] }}>━ {m}</Text>
            ))}
          </Group>
        </Box>
      </Box>
    </Stack>
  );

  // ---- Example 1: gamma and the excess Gibbs energy at one composition --------
  const exampleGE = (
    <Example n={1} title="Activity coefficients and excess Gibbs energy at one composition">
      <OriginMark of={["engine", "assumption"]} run={live} set={["temperature", "x1"]} />
      <OriginMark of="page" arithmetic="gE/RT = x1 ln γ1 + x2 ln γ2; gE = (gE/RT) × R × T, R = 8.314462618 J/(mol K)" />
      {ready ? (
        <Table.ScrollContainer minWidth={460}>
          <Table withTableBorder withColumnBorders fz="xs" data-example-ge="">
            <Table.Thead><Table.Tr>
              <Table.Th>model, x1 = {x1.toFixed(2)}, T = {T.toFixed(2)} K</Table.Th>
              <Table.Th>γ1 (engine)</Table.Th><Table.Th>γ2 (engine)</Table.Th>
              <Table.Th>gE/RT (page)</Table.Th><Table.Th>gE, J/mol (page)</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {LC_MODELS.map((m) => {
                const g = at(m)!;
                const ge = excessGibbs(x1, g.g1, g.g2);
                return (
                  <Table.Tr key={m}>
                    <Table.Td>{m}</Table.Td><Table.Td>{fx(g.g1, 4)}</Table.Td><Table.Td>{fx(g.g2, 4)}</Table.Td>
                    <Table.Td>{fx(ge, 4)}</Table.Td><Table.Td>{fx(ge * R_GAS * T, 1)}</Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      ) : WAIT}
      <Text size="sm">
        Both activity coefficients are above 1 at every composition of the figure: the pair deviates positively
        from Raoult's law and its excess Gibbs energy is positive.  At x1 = 0 the row gives γ2 = 1 and the
        infinite-dilution value of γ1; at x1 = 1, the reverse.
      </Text>
    </Example>
  );

  // ---- Example 2: Wilson ------------------------------------------------------
  const wl = rec ? wilsonLambda(T, rec.wilson.A12, rec.wilson.A21, rec.V) : null;
  const wPage = rec && wl ? wilsonLnGamma([x1, 1 - x1], [[1, wl.L12], [wl.L21, 1]]) : null;
  const wEng = at("Wilson");
  const exampleWilson = (
    <Example n={2} title="Wilson coefficients and activity coefficients">
      <OriginMark of="engine"
        note={`A12 and A21 are the catalogue's record, regressed by choupoProps in ${rec?.fittedInCase ?? "its curation case"}; V1 and V2 are the component records' Vliq`} />
      <OriginMark of="page" arithmetic="Λ12 = (V2/V1) exp(−A12/RT); Λ21 = (V1/V2) exp(−A21/RT); ln γ1 = 1 − ln(x1 + x2 Λ12) − x1/(x1 + x2 Λ12) − x2 Λ21/(x1 Λ21 + x2), and likewise for 2" />
      {rec && wl && wPage ? (
        <Text size="sm" data-example-wilson="">
          Record <code>{rec.wilson.file}</code>: A12 = {fx(rec.wilson.A12, 2)} J/mol, A21 = {fx(rec.wilson.A21, 2)} J/mol.
          Component records: V1 = {fx(rec.V[0] * 1e6, 2)} cm³/mol, V2 = {fx(rec.V[1] * 1e6, 2)} cm³/mol.
          At T = {T.toFixed(2)} K, RT = {fx(R_GAS * T, 1)} J/mol, so
          Λ12 = {fx(rec.V[1] / rec.V[0], 4)} × exp({fx(-rec.wilson.A12 / (R_GAS * T), 4)}) = {fx(wl.L12, 4)} and
          Λ21 = {fx(rec.V[0] / rec.V[1], 4)} × exp({fx(-rec.wilson.A21 / (R_GAS * T), 4)}) = {fx(wl.L21, 4)}.
          At x1 = {x1.toFixed(2)}: ln γ1 = {fx(wPage[0], 5)} and ln γ2 = {fx(wPage[1], 5)}, that is
          γ1 = {fx(Math.exp(wPage[0]), 5)} and γ2 = {fx(Math.exp(wPage[1]), 5)}.
        </Text>
      ) : WAIT}
      <OriginMark of={["engine", "assumption"]} run={live} set={["temperature", "x1"]} />
      {wEng && wPage ? (
        <Text size="sm" data-example-wilson-engine="">
          The engine's row of the Wilson scan gives γ1 = {fx(wEng.g1, 5)} and γ2 = {fx(wEng.g2, 5)}; the page's
          values differ from it by {Math.abs(Math.exp(wPage[0]) - wEng.g1).toExponential(1)} and
          {" "}{Math.abs(Math.exp(wPage[1]) - wEng.g2).toExponential(1)}.
        </Text>
      ) : WAIT}
    </Example>
  );

  // ---- Example 3: NRTL --------------------------------------------------------
  const nt = rec ? nrtlTauG(T, rec.nrtl) : null;
  const nPage = nt ? nrtlLnGamma([x1, 1 - x1], [[0, nt.tau12], [nt.tau21, 0]], [[1, nt.G12], [nt.G21, 1]]) : null;
  const nEng = at("NRTL");
  const exampleNrtl = (
    <Example n={3} title="NRTL energies, weights and activity coefficients">
      <OriginMark of="engine"
        note={`a, b and α are the catalogue's record, regressed by choupoProps in ${rec?.fittedInCase ?? "its curation case"}`} />
      <OriginMark of="page" arithmetic="τ12 = a12 + b12/T; τ21 = a21 + b21/T; G12 = exp(−α τ12); G21 = exp(−α τ21); ln γ1 = x2² [τ21 (G21/(x1 + x2 G21))² + τ12 G12/(x2 + x1 G12)²], and likewise for 2" />
      {rec && nt && nPage ? (
        <Text size="sm" data-example-nrtl="">
          Record <code>{rec.nrtl.file}</code>: a12 = {fx(rec.nrtl.a12, 4)}, b12 = {fx(rec.nrtl.b12, 3)} K,
          a21 = {fx(rec.nrtl.a21, 4)}, b21 = {fx(rec.nrtl.b21, 3)} K, α = {fx(rec.nrtl.alpha, 2)}.
          At T = {T.toFixed(2)} K: τ12 = {fx(nt.tau12, 4)}, τ21 = {fx(nt.tau21, 4)},
          G12 = {fx(nt.G12, 4)}, G21 = {fx(nt.G21, 4)}.
          At x1 = {x1.toFixed(2)}: ln γ1 = {fx(nPage[0], 5)} and ln γ2 = {fx(nPage[1], 5)}, that is
          γ1 = {fx(Math.exp(nPage[0]), 5)} and γ2 = {fx(Math.exp(nPage[1]), 5)}.
          In the textbook's units the two energies are R b12 = {fx(R_GAS * rec.nrtl.b12, 1)} J/mol and
          R b21 = {fx(R_GAS * rec.nrtl.b21, 1)} J/mol.
        </Text>
      ) : WAIT}
      <OriginMark of={["engine", "assumption"]} run={live} set={["temperature", "x1"]} />
      {nEng && nPage ? (
        <Text size="sm" data-example-nrtl-engine="">
          The engine's row of the NRTL scan gives γ1 = {fx(nEng.g1, 5)} and γ2 = {fx(nEng.g2, 5)}; the page's
          values differ from it by {Math.abs(Math.exp(nPage[0]) - nEng.g1).toExponential(1)} and
          {" "}{Math.abs(Math.exp(nPage[1]) - nEng.g2).toExponential(1)}.
        </Text>
      ) : WAIT}
    </Example>
  );

  // ---- Example 4: UNIQUAC -----------------------------------------------------
  const ut = rec ? uniquacTau(T, rec.uniquac) : null;
  const up = rec && ut ? uniquacParts([x1, 1 - x1], rec.r, rec.q, [[1, ut.tau12], [ut.tau21, 1]]) : null;
  const uEng = at("UNIQUAC");
  const exampleUniquac = (
    <Example n={4} title="UNIQUAC combinatorial and residual parts">
      <OriginMark of="engine"
        note={`a12 and a21 are the catalogue's record, regressed by choupoProps in ${rec?.fittedInCase ?? "its curation case"}; r and q are the component records' uniquac blocks`} />
      <OriginMark of="page" arithmetic={`φ, θ, l and the two parts as written in this section, with z = ${Z_COORD}; τ12 = exp(−(a12 + b12 T + c12 T²)/T)`} />
      {rec && ut && up ? (
        <>
          <Text size="sm" data-example-uniquac="">
            Record <code>{rec.uniquac.file}</code>: a12 = {fx(rec.uniquac.a12, 3)} K, a21 = {fx(rec.uniquac.a21, 3)} K,
            b = {fx(rec.uniquac.b12, 1)} and {fx(rec.uniquac.b21, 1)}, c = {fx(rec.uniquac.c12, 1)} and
            {" "}{fx(rec.uniquac.c21, 1)} 1/K.  Component records: r1 = {fx(rec.r[0], 4)}, q1 = {fx(rec.q[0], 4)},
            r2 = {fx(rec.r[1], 4)}, q2 = {fx(rec.q[1], 4)}.  At T = {T.toFixed(2)} K: τ12 = {fx(ut.tau12, 4)},
            τ21 = {fx(ut.tau21, 4)}.  At x1 = {x1.toFixed(2)}: φ1 = {fx(up.phi[0], 4)}, θ1 = {fx(up.theta[0], 4)},
            l1 = {fx(up.l[0], 4)}, l2 = {fx(up.l[1], 4)}.
          </Text>
          <Table.ScrollContainer minWidth={420}>
            <Table withTableBorder withColumnBorders fz="xs" data-example-uniquac-parts="">
              <Table.Thead><Table.Tr>
                <Table.Th>component</Table.Th><Table.Th>ln γ, combinatorial</Table.Th>
                <Table.Th>ln γ, residual</Table.Th><Table.Th>ln γ</Table.Th><Table.Th>γ (page)</Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                {[0, 1].map((i) => (
                  <Table.Tr key={i}>
                    <Table.Td>{LC_PAIR[i]} ({i + 1})</Table.Td>
                    <Table.Td>{fx(up.lnC[i], 5)}</Table.Td><Table.Td>{fx(up.lnR[i], 5)}</Table.Td>
                    <Table.Td>{fx(up.lnC[i]! + up.lnR[i]!, 5)}</Table.Td>
                    <Table.Td>{fx(Math.exp(up.lnC[i]! + up.lnR[i]!), 5)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        </>
      ) : WAIT}
      <OriginMark of={["engine", "assumption"]} run={live} set={["temperature", "x1"]} />
      {uEng && up ? (
        <Text size="sm" data-example-uniquac-engine="">
          The engine's row of the UNIQUAC scan gives γ1 = {fx(uEng.g1, 5)} and γ2 = {fx(uEng.g2, 5)}; the page's
          values differ from it by {Math.abs(Math.exp(up.lnC[0] + up.lnR[0]) - uEng.g1).toExponential(1)} and
          {" "}{Math.abs(Math.exp(up.lnC[1] + up.lnR[1]) - uEng.g2).toExponential(1)}.  The combinatorial part is
          the share of ln γ that the sizes of the two molecules account for with zero interaction energy.
        </Text>
      ) : WAIT}
    </Example>
  );

  // ---- Example 5: curvature of the Gibbs energy of mixing ---------------------
  const curv = ready ? LC_MODELS.map((m) => {
    const c = curvature(scans[m]!);
    const min = c.reduce((a, b) => (b.d2 < a.d2 ? b : a));
    return { m, min };
  }) : null;
  const exampleCurvature = (
    <Example n={5} title="Curvature of the Gibbs energy of mixing">
      <OriginMark of={["engine", "assumption"]} run={live} set={["temperature"]} />
      <OriginMark of="page" arithmetic="d²(gM/RT)/dx1² = 1/(x1 x2) + d²(gE/RT)/dx1²; gE/RT = x1 ln γ1 + x2 ln γ2 on each row; its second derivative as the difference [g(x+h) − 2 g(x) + g(x−h)]/h², h = 0.05, at the 19 interior rows" />
      {curv ? (
        <Table.ScrollContainer minWidth={420}>
          <Table withTableBorder withColumnBorders fz="xs" data-example-curvature="">
            <Table.Thead><Table.Tr>
              <Table.Th>model, T = {T.toFixed(2)} K</Table.Th>
              <Table.Th>smallest d²(gM/RT)/dx1²</Table.Th><Table.Th>at x1</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {curv.map(({ m, min }) => (
                <Table.Tr key={m}>
                  <Table.Td>{m}</Table.Td><Table.Td>{fx(min.d2, 3)}</Table.Td><Table.Td>{min.x1.toFixed(2)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      ) : WAIT}
      <Text size="sm">
        An ideal solution has d²(gM/RT)/dx1² = 1/(x1 x2), with its minimum of 4 at x1 = 0.5; a positive excess
        Gibbs energy lowers the curvature.  A value above zero at every interior row means one liquid phase over
        the whole composition range at this temperature, by each of the three models.  The ideal part is exact;
        the excess part is a second difference over rows 0.05 apart, the page's estimate of that derivative.
      </Text>
    </Example>
  );

  // ---- Example 6: Wilson with zero energy parameters --------------------------
  const sizeOnly = wilsonSizeOnly(0.5, 2);
  const exampleZero = (
    <Example n={6} title="Wilson equation with zero energy parameters">
      <OriginMark of="assumption" assumed="an equimolar binary with V2 = 2 V1 and A12 = A21 = 0, declared for this example" />
      <OriginMark of="page" arithmetic="Λ12 = V2/V1 = 2; Λ21 = V1/V2 = 0.5; ln γ1 = 1 − ln(0.5 + 0.5 × 2) − 0.5/1.5 − 0.25/0.75; ln γ2 = 1 − ln(0.5 × 0.5 + 0.5) − 0.5 × 2/1.5 − 0.5/0.75" />
      <Text size="sm" data-example-zero="">
        With A12 = A21 = 0 the Boltzmann factors are 1 and the coefficients are the volume ratios, Λ12 = 2 and
        Λ21 = 0.5.  At x1 = 0.5: ln γ1 = {fx(sizeOnly[0], 4)} (γ1 = {fx(Math.exp(sizeOnly[0]), 3)}) and
        ln γ2 = {fx(sizeOnly[1], 4)} (γ2 = {fx(Math.exp(sizeOnly[1]), 3)}).  Zero energies leave the Flory-Huggins
        size term, a negative deviation from Raoult's law.  The engine's neutral value for a pair that lacks
        parameters is Λ12 = Λ21 = 1, for which the same expression gives ln γ1 = ln γ2 = 0.
      </Text>
    </Example>
  );

  // ---- Example 7: infinite dilution -------------------------------------------
  const last = LC_ROWS - 1;
  const inf = ready ? LC_MODELS.map((m) => ({ m, g1: scans[m]!.g1[0]!, g2: scans[m]!.g2[last]!,
    mid1: scans[m]!.g1[last / 2]!, mid2: scans[m]!.g2[last / 2]! })) : null;
  const spread = (v: number[]): number => (Math.max(...v) - Math.min(...v)) / (v.reduce((a, b) => a + b, 0) / v.length);
  const exampleInfinite = (
    <Example n={7} title="Three models at mid-composition and at infinite dilution">
      <OriginMark of={["engine", "assumption"]} run={live} set={["temperature"]} />
      <OriginMark of="page" arithmetic="spread = (largest − smallest)/mean of the three models' values, in percent" />
      {inf ? (
        <>
          <Table.ScrollContainer minWidth={460}>
            <Table withTableBorder withColumnBorders fz="xs" data-example-infinite="">
              <Table.Thead><Table.Tr>
                <Table.Th>model, T = {T.toFixed(2)} K</Table.Th>
                <Table.Th>γ1 at x1 = 0.50</Table.Th><Table.Th>γ2 at x1 = 0.50</Table.Th>
                <Table.Th>γ1 at x1 = 0</Table.Th><Table.Th>γ2 at x1 = 1</Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                {inf.map((r) => (
                  <Table.Tr key={r.m}>
                    <Table.Td>{r.m}</Table.Td><Table.Td>{fx(r.mid1, 4)}</Table.Td><Table.Td>{fx(r.mid2, 4)}</Table.Td>
                    <Table.Td>{fx(r.g1, 4)}</Table.Td><Table.Td>{fx(r.g2, 4)}</Table.Td>
                  </Table.Tr>
                ))}
                <Table.Tr>
                  <Table.Td>spread, %</Table.Td>
                  <Table.Td>{fx(100 * spread(inf.map((r) => r.mid1)), 2)}</Table.Td>
                  <Table.Td>{fx(100 * spread(inf.map((r) => r.mid2)), 2)}</Table.Td>
                  <Table.Td>{fx(100 * spread(inf.map((r) => r.g1)), 2)}</Table.Td>
                  <Table.Td>{fx(100 * spread(inf.map((r) => r.g2)), 2)}</Table.Td>
                </Table.Tr>
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
          <Text size="sm">
            The three records were regressed to the same bubble temperatures.  The spread of the models at each
            composition is the part of γ that those measurements leave to the form of the equation.
          </Text>
        </>
      ) : WAIT}
    </Example>
  );

  // ---- the chapter: one section per quantity or model, titled by it ----------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: LC_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "activity-coefficient", title: LC_STEPS[0]!.title,
      pieces: [bench(figureBench), { kind: "step", n: 1 }, bench(exampleGE)] },
    section("local-composition", 2),
    section("wilson", 3, bench(exampleWilson)),
    section("nrtl", 4, bench(exampleNrtl)),
    section("uniquac", 5, bench(exampleUniquac)),
    section("liquid-liquid", 6, bench(exampleCurvature)),
    section("pair-without-parameters", 7, bench(exampleZero)),
    section("choice-of-model", 8, bench(exampleInfinite)),
  ];

  const g0 = LC_MODELS.map((m) => scans[m]?.g1[0]);
  const doc: LessonDoc = {
    form: "handbook",
    title: "Local-composition models: Wilson, NRTL, UNIQUAC",
    question: LC_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Acetone at infinite dilution in methanol at {T.toFixed(2)} K: γ1 = {fx(ready ? g0[0] : null, 3)} (Wilson),
          {" "}{fx(ready ? g0[1] : null, 3)} (NRTL), {fx(ready ? g0[2] : null, 3)} (UNIQUAC).
        </Text>
        <OriginMark of={["engine", "assumption"]} run={live} set={["temperature"]} />
      </Group>
    ),
    steps: LC_STEPS, quiz: LC_QUIZ, limits: LC_LIMITS,
    blocks,
  };
  return <LessonDocument tool="local-composition" doc={doc} alerts={alerts} />;
}

export default LocalCompositionTool;

export { LC_LIMITS, LC_OPENING, LC_QUIZ, LC_STEPS };
