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
  PonchonSavaritTool -- the chapter "Ponchon-Savarit method" (a handbook
  chapter, docs/design/c535-handbook-chapter.md).

  The engine computes the two saturation curves and the tie lines (operation
  enthalpyConcentration; witness props/scan/hxy01_ethanol_water_1atm, run in
  the browser).  The construction on them -- both difference points, the
  stages, the minimum reflux, and the McCabe-Thiele stages under constant
  molar overflow on the same tie-line compositions -- is geometry in
  case/ponchonSavarit.ts.  No thermophysical property is evaluated in
  TypeScript.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { Alert, Box, Group, Loader, Slider, Stack, Switch, Table, Text, Title }
  from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import {
  azeotropeX, differencePoints, hAt, mccabeMinimumReflux, mccabeStages, minimumReflux, ponchonRegime, readHxy, stepStages,
  type PonchonSpec, type StairStatus,
} from "../../case/ponchonSavarit.js";
import { refluxRegime } from "../../case/refluxRegime.js";
import { PonchonPlot } from "../plotting/PonchonPlot.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  PONCHON_LIMITS, PONCHON_OPENING, PONCHON_QUIZ, PONCHON_STEPS,
} from "./ponchonLesson.js";
import { OriginMark, type EngineRun } from "./origin.js";

/** The op's output file, case-root-relative as csvFiles keys are. */
export const PONCHON_CSV = "enthalpyConcentration.csv";

const INK = "var(--mantine-color-dimmed)";
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

export const PONCHON_WITNESS = "props/scan/hxy01_ethanol_water_1atm";

/** The feed and the bottoms of the chapter's column: a saturated-liquid feed
 *  and a bottoms composition, fixed; the distillate and the reflux are the
 *  reader's. */
export const PONCHON_FEED_Z = 0.30;
export const PONCHON_BOTTOMS_X = 0.02;

const kJ = (v: number | null | undefined, d = 1): string =>
  (v !== null && v !== undefined && Number.isFinite(v) ? (v / 1000).toFixed(d) : "…");
const fx = (v: number | null | undefined, d: number): string =>
  (v !== null && v !== undefined && Number.isFinite(v) ? v.toFixed(d) : "…");

const STATUS_TEXT: Readonly<Record<StairStatus, string>> = {
  complete: "the construction reaches the bottoms composition",
  pinch: "a line from the difference point meets a tie line: the reflux ratio is at or below the minimum",
  limit: "the construction is stopped at 60 stages, close to a pinch",
  gap: "the construction reaches a node the engine withheld",
};

/** A worked example: headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

const pending = (what: string): JSX.Element => (
  <Text size="sm" c="dimmed">{what} once the engine's curves are in hand and the distillate lies below the azeotrope.</Text>
);

export function PonchonSavaritTool(): JSX.Element {
  const run = useMethodRun(PONCHON_WITNESS, [], "ponchon-savarit", "choupoProps");
  const live: EngineRun = { mode: "live", case: PONCHON_WITNESS, busy: run.busy };
  const [xD, setXD] = useState(0.80);
  const [R, setR] = useState(2.0);
  const [ties, setTies] = useState(false);

  const rows = useMemo(
    () => readHxy(run.result?.csvFiles?.[PONCHON_CSV] ?? ""),
    [run.result]);
  const have = rows.length >= 2;
  const xAz = useMemo(() => (have ? azeotropeX(rows) : null), [rows, have]);
  const feasible = have && (xAz === null || xD < xAz);

  const c = useMemo(() => {
    if (!feasible) return null;
    const s: PonchonSpec = { xD, R, zF: PONCHON_FEED_Z, xB: PONCHON_BOTTOMS_X };
    const pts = differencePoints(rows, s);
    if (!pts) return null;
    const stair = stepStages(rows, s, pts), rmin = minimumReflux(rows, s);
    return {
      pts, stair, rmin, regime: ponchonRegime(stair, R, rmin ? rmin.Rmin : null),
      mt: mccabeStages(rows, s), mtRmin: mccabeMinimumReflux(rows, s),
    };
  }, [rows, feasible, xD, R]);

  const alerts = run.err ? (
    <Alert color="red" variant="light" title="The engine stopped the run">
      <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{run.err}</Text>
    </Alert>
  ) : null;

  // ---- the diagram and its controls: first on the page -----------------------
  const diagramBench = (
    <Stack gap="xs" data-card="ponchon-diagram">
      <Text size="xs" c={INK}>
        Ethanol and water at 101 325 Pa; abscissa: mole fraction of ethanol, x in the liquid and y in the
        vapour (mol/mol); ordinate: molar enthalpy (kJ/mol) from the elements at 298.15 K.  Total condenser,
        saturated-liquid feed z_F = {PONCHON_FEED_Z.toFixed(2)}, bottoms x_B = {PONCHON_BOTTOMS_X.toFixed(2)},
        partial reboiler.
      </Text>
      <OriginMark of={["engine", "page", "assumption"]} run={live}
        set={["distillate composition x_D", "reflux ratio R"]}
        assumed="the feed and bottoms compositions and the saturated-liquid feed"
        arithmetic="Δ_D = h_D + (R+1)(h_V,1 − h_D); Δ_B on the line through Δ_D and the feed point; stages by tie lines and lines through Δ_D or Δ_B"
        note="the curves and the tie lines are the engine's run; the difference points and the stages are the page's geometry on them" />
      <Group gap={20} align="flex-end" wrap="wrap">
        <Box style={{ minWidth: 210 }}>
          <Text size="xs" c={INK}>distillate composition x_D = {xD.toFixed(2)}</Text>
          <Slider min={0.5} max={0.88} step={0.01} value={xD} onChange={setXD}
            label={null} thumbLabel="Distillate composition x_D, mole fraction of ethanol (mol/mol)" />
        </Box>
        <Box style={{ minWidth: 210 }}>
          <Text size="xs" c={INK}>reflux ratio R = {R.toFixed(2)}</Text>
          <Slider min={0.3} max={6} step={0.1} value={R} onChange={setR}
            label={null} thumbLabel="Reflux ratio R, mol of reflux per mol of distillate (mol/mol)" />
        </Box>
        <Switch size="xs" checked={ties} label="all tie lines of the engine"
          onChange={(e) => setTies(e.currentTarget.checked)} />
      </Group>
      {run.busy ? (
        <Group gap={8} p="md"><Loader size="sm" />
          <Text size="sm" c="dimmed">computing the enthalpy-concentration curves…</Text>
        </Group>
      ) : have ? (
        <Box style={{ height: 420 }}>
          <PonchonPlot rows={rows} xD={xD} R={R} showTies={ties}
            construction={c ? { feed: { x: PONCHON_FEED_Z, y: c.pts.hF }, points: c.pts, stages: c.stair.stages } : null} />
        </Box>
      ) : !run.err ? (
        <Alert color="yellow" variant="light" title="Curves withheld">
          <Text size="sm">
            The run returned fewer than two solved equilibria.  A node the engine withheld keeps its grid
            coordinate and empty fields; such rows are left out, and the curves are broken there.
          </Text>
        </Alert>
      ) : null}
      {have && !feasible && (
        <Alert color="yellow" variant="light" title="Distillate at or above the azeotrope">
          <Text size="sm">
            The engine's curve has its azeotrope at x = {fx(xAz, 3)}; the construction is drawn for a
            distillate below it.
          </Text>
        </Alert>
      )}
      {c && (
        <Text size="sm" data-ponchon-readout="">
          Δ_D = {kJ(c.pts.deltaD.y)} kJ/mol, Δ_B = {kJ(c.pts.deltaB.y)} kJ/mol.{" "}
          <span data-ponchon-regime={c.regime.regime}>
            {c.regime.regime === "finite"
              ? `${c.stair.stages.length} stages${c.stair.feedStage !== null ? `, feed on stage ${c.stair.feedStage}` : ""}: ${STATUS_TEXT[c.stair.status]}.`
              : c.regime.sentence}
          </span>
          {c.rmin && c.rmin.Rmin > 0 ? `  R_min = ${c.rmin.Rmin.toFixed(2)}.` : ""}
        </Text>
      )}
    </Stack>
  );

  // ---- Example 1: the heat of vaporisation along the locus -------------------
  const lam = have ? rows.map((r) => r.H - r.h) : [];
  const lamMin = lam.length ? Math.min(...lam) : null, lamMax = lam.length ? Math.max(...lam) : null;
  const first = rows[0], last = rows[rows.length - 1];
  const exampleLambda = (
    <Example n={1} title="Enthalpy difference across the tie lines">
      <OriginMark of="engine" run={live} />
      <OriginMark of="page" arithmetic="λ = h_V − h_L on each row; the spread as (λ_max − λ_min)/λ_min" />
      {have && first && last && lamMin !== null && lamMax !== null ? (
        <Text size="sm" data-example-lambda="">
          On the engine's rows λ = h_V − h_L is {kJ(first.H - first.h)} kJ/mol at x = {fx(first.x1, 2)}, pure water
          at {fx(first.T, 1)} K, and {kJ(last.H - last.h)} kJ/mol at x = {fx(last.x1, 2)}, pure ethanol
          at {fx(last.T, 1)} K: the heats of vaporisation of the two components as the engine prices them.  Over
          all tie lines λ lies between {kJ(lamMin)} and {kJ(lamMax)} kJ/mol, a spread
          of {fx((lamMax - lamMin) / lamMin * 100, 1)} %; between the pure ends the vapour end is richer in ethanol
          than the liquid end, and λ includes that change of composition.
          {xAz !== null ? `  The tie lines shrink to zero length at the azeotrope, x = ${xAz.toFixed(3)}.` : ""}
        </Text>
      ) : pending("The values are read")}
    </Example>
  );

  // ---- Example 2: the rectifying difference point ----------------------------
  const exampleDeltaD = (
    <Example n={2} title="Rectifying difference point and condenser duty">
      <OriginMark of={["engine", "assumption"]} run={live} set={["x_D", "R"]} />
      <OriginMark of="page" arithmetic="|Q_C|/D = (R + 1)(h_V,1 − h_D); Δ_D = h_D + |Q_C|/D"
        note="h_D and h_V,1 by linear interpolation of the engine's rows at x_D" />
      {c ? (
        <Text size="sm" data-example-delta-d="">
          At x_D = {xD.toFixed(2)}: h_D = {kJ(c.pts.hD)} kJ/mol on the liquid curve and h_V,1 = {kJ(c.pts.H1)} kJ/mol
          on the vapour curve, so h_V,1 − h_D = {kJ(c.pts.H1 - c.pts.hD)} kJ/mol.  With R = {R.toFixed(2)} the
          condenser removes |Q_C|/D = {(R + 1).toFixed(2)} × {kJ(c.pts.H1 - c.pts.hD)} = {kJ(c.pts.qCperD)} kJ per mole
          of distillate, and Δ_D = {kJ(c.pts.hD)} + {kJ(c.pts.qCperD)} = {kJ(c.pts.deltaD.y)} kJ/mol.
        </Text>
      ) : pending("The point is placed")}
    </Example>
  );

  // ---- Example 3: the stripping difference point -----------------------------
  const qCF = c ? c.pts.DoverF * c.pts.qCperD : null, qRF = c ? c.pts.BoverF * c.pts.qRperB : null;
  const exampleDeltaB = (
    <Example n={3} title="Stripping difference point and reboiler duty">
      <OriginMark of={["engine", "assumption"]} run={live} set={["x_D", "R"]} assumed="z_F, x_B and the saturated-liquid feed" />
      <OriginMark of="page" arithmetic="D/F = (z_F − x_B)/(x_D − x_B); Δ_B = Δ_D + (h_F − Δ_D)(x_B − x_D)/(z_F − x_D); Q_R/B = h_B − Δ_B" />
      {c && qCF !== null && qRF !== null ? (
        <Text size="sm" data-example-delta-b="">
          D/F = ({PONCHON_FEED_Z.toFixed(2)} − {PONCHON_BOTTOMS_X.toFixed(2)}) / ({xD.toFixed(2)} − {PONCHON_BOTTOMS_X.toFixed(2)})
          = {fx(c.pts.DoverF, 3)} and B/F = {fx(c.pts.BoverF, 3)}.  The feed point is (z_F, h_F) with
          h_F = {kJ(c.pts.hF)} kJ/mol.  The line from Δ_D through it reaches x_B at Δ_B = {kJ(c.pts.deltaB.y)} kJ/mol;
          with h_B = {kJ(c.pts.hB)} kJ/mol the reboiler adds Q_R/B = {kJ(c.pts.qRperB)} kJ per mole of bottoms.  Per
          mole of feed: |Q_C| = {kJ(qCF)} kJ and Q_R = {kJ(qRF)} kJ.  The overall energy balance,
          h_F + Q_R/F = (D/F) h_D + (B/F) h_B + |Q_C|/F, reads {kJ(c.pts.hF + qRF, 2)} = {kJ(c.pts.DoverF * c.pts.hD
            + c.pts.BoverF * c.pts.hB + qCF, 2)} kJ per mole of feed; the equality is the collinearity of the three points.
        </Text>
      ) : pending("The point is placed")}
    </Example>
  );

  // ---- Example 4: the flow ratio below the top stage -------------------------
  const s1 = c?.stair.stages[0], s2 = c?.stair.stages[1];
  const exampleLever = (
    <Example n={4} title="Liquid-to-vapour ratio below the top stage">
      <OriginMark of={["engine", "assumption"]} run={live} set={["x_D", "R"]} />
      <OriginMark of="page" arithmetic="L₁/V₂ = (x_D − y₂)/(x_D − x₁); constant molar overflow gives R/(R + 1)" />
      {s1 && s2 && s1.LoverV !== null && s1.section === "rectifying" ? (
        <Text size="sm" data-example-lever="">
          The liquid from stage 1 is x₁ = {fx(s1.x, 4)}, in equilibrium with y₁ = x_D.  The line from Δ_D
          through (x₁, h_L,1) meets the vapour curve at y₂ = {fx(s2.y, 4)}.  Then
          L₁/V₂ = ({xD.toFixed(2)} − {fx(s2.y, 4)}) / ({xD.toFixed(2)} − {fx(s1.x, 4)}) = {fx(s1.LoverV, 4)}, against
          L₀/V₁ = R/(R + 1) = {fx(R / (R + 1), 4)} at the top:
          a change of {fx((s1.LoverV / (R / (R + 1)) - 1) * 100, 2)} % over one stage.
        </Text>
      ) : pending("The ratio is evaluated where the first two stages lie in the rectifying section,")}
    </Example>
  );

  // ---- Example 5: the stages --------------------------------------------------
  const exampleStages = (
    <Example n={5} title="Stages for the set distillate and reflux">
      <OriginMark of={["engine", "assumption"]} run={live} set={["x_D", "R"]} assumed="z_F, x_B and the saturated-liquid feed" />
      <OriginMark of="page" arithmetic="x_n from y_n on a tie line; y_(n+1) where the line from Δ_D (above the feed) or Δ_B (below) through (x_n, h_n) meets the vapour curve; L/V by the lever rule" />
      {c && c.stair.stages.length > 0 ? (
        <>
          <Table.ScrollContainer minWidth={520}>
            <Table withTableBorder withColumnBorders fz="xs" data-example-stages="">
              <Table.Thead><Table.Tr>
                <Table.Th>{c.regime.regime === "finite" ? "stage" : "step"}</Table.Th><Table.Th>T, K</Table.Th><Table.Th>x_n</Table.Th><Table.Th>y_n</Table.Th>
                <Table.Th>line below from</Table.Th><Table.Th>L/V below the stage</Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                {c.stair.stages.map((st) => (
                  <Table.Tr key={st.n}>
                    <Table.Td>{st.n}{st.n === c.stair.feedStage ? " (feed)" : ""}</Table.Td>
                    <Table.Td>{fx(st.T, 2)}</Table.Td>
                    <Table.Td>{fx(st.x, 4)}</Table.Td><Table.Td>{fx(st.y, 4)}</Table.Td>
                    <Table.Td>{st.LoverV === null ? "" : st.section === "stripping" ? "Δ_B" : "Δ_D"}</Table.Td>
                    <Table.Td>{st.LoverV === null ? "" : fx(st.LoverV, 4)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
          <Text size="sm" data-ponchon-regime={c.regime.regime}>
            {c.regime.regime === "finite"
              ? `${c.stair.stages.length} equilibrium stages, the last being the reboiler${c.stair.feedStage !== null ? `; the feed enters on stage ${c.stair.feedStage}` : ""}: ${STATUS_TEXT[c.stair.status]}.`
              : `${c.regime.sentence} The table lists the ${c.stair.stages.length} steps drawn, not stages of a column.`}
          </Text>
        </>
      ) : pending("The stages are stepped off")}
    </Example>
  );

  // ---- Example 6: minimum reflux ---------------------------------------------
  const exampleRmin = (
    <Example n={6} title="Minimum reflux ratio">
      <OriginMark of={["engine", "assumption"]} run={live} set={["x_D"]} assumed="z_F, x_B and the saturated-liquid feed" />
      <OriginMark of="page" arithmetic="each tie line between x_B and x_D extended to x_D; R_min = (Δ_D,min − h_V,1)/(h_V,1 − h_D)" />
      {c && c.rmin && c.rmin.Rmin <= 0 ? (
        <Text size="sm" data-example-rmin="">
          For x_D = {xD.toFixed(2)} the vapour in equilibrium with the feed is richer than the distillate: every
          extended tie line reaches x_D below h_V,1, R_min is at or below zero, and the separation needs no reflux.
        </Text>
      ) : c && c.rmin ? (
        <Text size="sm" data-example-rmin="">
          For x_D = {xD.toFixed(2)} the highest extension is that of the tie line with its liquid end at
          x = {fx(c.rmin.xPinch, 3)}{c.rmin.atFeed ? ", the tie line of the feed" : ", away from the feed at z_F = "
            + PONCHON_FEED_Z.toFixed(2) + ": a tangent pinch"}.  It gives R_min = {fx(c.rmin.Rmin, 3)}; the reflux
          ratio set is {fx(R / c.rmin.Rmin, 2)} times the minimum.
        </Text>
      ) : pending("The minimum is evaluated")}
    </Example>
  );

  // ---- Example 7: the same column under constant molar overflow --------------
  const lv = (sec: "rectifying" | "stripping"): number[] =>
    (c?.stair.stages ?? []).filter((st) => st.section === sec && st.LoverV !== null).map((st) => st.LoverV!);
  const range = (v: number[]): string => (v.length ? `${Math.min(...v).toFixed(4)} to ${Math.max(...v).toFixed(4)}` : "…");
  const exampleCmo = (
    <Example n={7} title="The same column under constant molar overflow">
      <OriginMark of={["engine", "assumption"]} run={live} set={["x_D", "R"]} assumed="z_F, x_B and the saturated-liquid feed" />
      <OriginMark of="page" arithmetic="McCabe-Thiele: y = R/(R+1)·x + x_D/(R+1) above the feed, the line through (x_B, x_B) below; the same tie-line compositions" />
      {c ? (
        <Table.ScrollContainer minWidth={520}>
          <Table withTableBorder withColumnBorders fz="xs" data-example-cmo="">
            <Table.Thead><Table.Tr>
              <Table.Th>quantity</Table.Th><Table.Th>Ponchon-Savarit</Table.Th><Table.Th>constant molar overflow</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              <Table.Tr><Table.Td>equilibrium stages at R = {R.toFixed(2)}</Table.Td>
                <Table.Td>{c.regime.regime === "finite" ? c.stair.stages.length : c.regime.regime === "infeasible" ? "infeasible" : c.regime.regime === "limiting" ? "∞ (limiting pinch)" : "undetermined"}</Table.Td>
                <Table.Td>{(() => {
                  const g = c.mtRmin && c.mtRmin.Rmin > 0 ? refluxRegime(R, c.mtRmin.Rmin) : "above";
                  return g === "infeasible" ? "infeasible" : g === "limiting" ? "∞ (limiting pinch)"
                    : c.mt.status === "complete" ? c.mt.n : "undetermined";
                })()}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>feed stage</Table.Td>
                <Table.Td>{c.stair.feedStage ?? "…"}</Table.Td><Table.Td>{c.mt.feedStage ?? "…"}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>L/V, rectifying section</Table.Td>
                <Table.Td>{range(lv("rectifying"))}</Table.Td><Table.Td>{fx(c.mt.LoverVrect, 4)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>L/V, stripping section</Table.Td>
                <Table.Td>{range(lv("stripping"))}</Table.Td><Table.Td>{fx(c.mt.LoverVstrip, 4)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>minimum reflux ratio</Table.Td>
                <Table.Td>{c.rmin && c.rmin.Rmin <= 0 ? "none required" : fx(c.rmin?.Rmin, 3)}</Table.Td>
                <Table.Td>{c.mtRmin && c.mtRmin.Rmin <= 0 ? "none required" : fx(c.mtRmin?.Rmin, 3)}</Table.Td></Table.Tr>
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      ) : pending("The two constructions are compared")}
      <Text size="sm">
        Both columns use the engine's tie-line compositions, the same pressure, feed, products and reflux
        ratio; they differ in the energy balance alone.  The liquid curve of this case carries ideal mixing
        (see the limits), so the comparison is that of this model.
      </Text>
      <Text size="xs" c={INK}>
        Case <code>{PONCHON_WITNESS}</code>, run in the browser.  The construction is computed
        in <code>case/ponchonSavarit.ts</code>.
      </Text>
    </Example>
  );

  // ---- the chapter: one section per quantity or method, titled by it ---------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: PONCHON_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The diagram stands before its own text: its top is on the first screen.
    { id: "diagram", title: PONCHON_STEPS[0]!.title, pieces: [bench(diagramBench), { kind: "step", n: 1 }] },
    section("enthalpy", 2, bench(exampleLambda)),
    section("tie-lines", 3),
    section("delta-d", 4, bench(exampleDeltaD)),
    section("delta-b", 5, bench(exampleDeltaB)),
    section("lever", 6, bench(exampleLever)),
    section("stages", 7, bench(exampleStages)),
    section("minimum-reflux", 8, bench(exampleRmin)),
    section("constant-molar-overflow", 9, bench(exampleCmo)),
  ];

  const hDnow = have ? hAt(rows, xD) : null;
  const doc: LessonDoc = {
    form: "handbook",
    title: "Ponchon-Savarit method",
    question: PONCHON_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Ethanol and water at 101 325 Pa, x_D = {xD.toFixed(2)}, R = {R.toFixed(2)}: h_D = {kJ(hDnow)} kJ/mol,
          Δ_D = {kJ(c?.pts.deltaD.y)} kJ/mol.
        </Text>
        <OriginMark of={["engine", "page"]} run={live} />
      </Group>
    ),
    steps: PONCHON_STEPS, quiz: PONCHON_QUIZ, limits: PONCHON_LIMITS,
    blocks,
  };
  return <LessonDocument tool="ponchon-savarit" doc={doc} alerts={alerts} />;
}
