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
  UNIFAC -- a handbook chapter (C535): the activity coefficient of a liquid
  mixture from the groups of its molecules, one section per quantity, each
  relation as src/thermo/activityCoefficient/UNIFAC.cpp evaluates it.

  WHAT THE ENGINE COMPUTES HERE.  gamma_1 and gamma_2 against composition at
  the temperature set, with `model UNIFAC`, in a scratch copy of the bundled
  case props/compare/compare_vle_etoh_water (its component list and its
  operation replaced; unifacHand.ts builds the copy).  A second run of the
  same kind holds the pair of Example 7, whose main-group pair the published
  table lacks, so the engine's own advisory is on the page.

  WHAT THE PAGE COMPUTES.  The engine publishes gamma and none of the
  intermediates, so r, q, the group fractions, Psi, ln Gamma and the two
  parts of ln gamma in the worked examples are the page's arithmetic
  (unifacHand.ts) on the tables the engine reads, imported as files.  Each is
  marked as the page's, and Example 5 sets the result beside the engine's.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { Alert, Badge, Box, Group, Loader, SegmentedControl, Slider, Stack, Table, Text, Title }
  from "@mantine/core";

import GROUPS_DAT from "../../../../data/standards/parameters/UNIFAC/groups.dat?raw";
import INTERACTIONS_DAT from "../../../../data/standards/parameters/UNIFAC/interactions.dat?raw";
import ETHANOL_DAT from "../../../../data/standards/components/ethanol.dat?raw";
import WATER_DAT from "../../../../data/standards/components/water.dat?raw";
import ACETONE_DAT from "../../../../data/standards/components/acetone.dat?raw";
import HEXANE_DAT from "../../../../data/standards/components/nHexane.dat?raw";
import ETHYL_ACETATE_DAT from "../../../../data/standards/components/ethylAcetate.dat?raw";
import PERFLUOROOCTANE_DAT from "../../../../data/standards/components/perfluorooctane.dat?raw";

import { filesToCaseFiles, tutorialByName } from "../../cases/tutorials.js";
import { useCaseFilesRun, type MethodRunState } from "../../case/methodRun.js";
import { XYPlot } from "./AdsorptionIsothermsTool.js";
import { KnobField } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark, type EngineRun } from "./origin.js";
import {
  UNIFAC_HOST, UNIFAC_SCAN_CSV, UNIFAC_Z, componentGroups, handUnifac, parseGammaScan, parseUnifacTables,
  scanRow, unifacScratchFiles, type GammaScan, type GroupCount, type HandUnifac,
} from "./unifacHand.js";
import { UNIFAC_LIMITS, UNIFAC_OPENING, UNIFAC_QUIZ, UNIFAC_STEPS } from "./unifacTheoryLesson.js";

const INK = "var(--mantine-color-dimmed)";
const C1 = "var(--mantine-color-blue-6)", C2 = "var(--mantine-color-orange-7)";
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

/** The published tables, as the catalogue holds them. */
export const UNIFAC_TABLES = parseUnifacTables(GROUPS_DAT, INTERACTIONS_DAT);

export interface UnifacPair {
  id: string;
  /** Catalogue names, as the case's component list spells them. */
  c1: string; c2: string;
  /** Names for the reader. */
  n1: string; n2: string;
  g1: readonly GroupCount[]; g2: readonly GroupCount[];
}

const groupsOf = (dat: string, name: string): readonly GroupCount[] => {
  const g = componentGroups(dat);
  if (!g) throw new Error(`component record '${name}' declares no UNIFAC groups`);
  return g;
};

/** The pairs of the chapter.  The last is the pair of Example 7: its
 *  main-group pair is outside the published table. */
export const UNIFAC_PAIRS: readonly UnifacPair[] = [
  { id: "ethanol-water", c1: "ethanol", c2: "water", n1: "ethanol", n2: "water",
    g1: groupsOf(ETHANOL_DAT, "ethanol"), g2: groupsOf(WATER_DAT, "water") },
  { id: "acetone-water", c1: "acetone", c2: "water", n1: "acetone", n2: "water",
    g1: groupsOf(ACETONE_DAT, "acetone"), g2: groupsOf(WATER_DAT, "water") },
  { id: "hexane-ethanol", c1: "nHexane", c2: "ethanol", n1: "n-hexane", n2: "ethanol",
    g1: groupsOf(HEXANE_DAT, "nHexane"), g2: groupsOf(ETHANOL_DAT, "ethanol") },
  { id: "ethylacetate-perfluorooctane", c1: "ethylAcetate", c2: "perfluorooctane",
    n1: "ethyl acetate", n2: "perfluorooctane",
    g1: groupsOf(ETHYL_ACETATE_DAT, "ethylAcetate"), g2: groupsOf(PERFLUOROOCTANE_DAT, "perfluorooctane") },
];
export const UNIFAC_GAP_PAIR = UNIFAC_PAIRS[3]!;
const PAIR_LABEL: Readonly<Record<string, string>> = {
  "ethanol-water": "ethanol + water",
  "acetone-water": "acetone + water",
  "hexane-ethanol": "n-hexane + ethanol",
  "ethylacetate-perfluorooctane": "ethyl acetate + perfluorooctane",
};

const fx = (v: number | null | undefined, d: number): string =>
  (v !== null && v !== undefined && Number.isFinite(v) ? v.toFixed(d) : "…");
const census = (g: readonly GroupCount[]): string => g.map((k) => `${k.count} ${k.group}`).join(", ");

/** One engine run: the gamma scan of a pair at T, in the scratch copy. */
function useGammaRun(pair: UnifacPair, T_K: number): MethodRunState {
  return useCaseFilesRun(() => {
    const host = tutorialByName(UNIFAC_HOST);
    if (!host?.files.rawFiles) throw new Error(`case '${UNIFAC_HOST}' is not in the bundled corpus`);
    return filesToCaseFiles(UNIFAC_HOST, unifacScratchFiles(host.files.rawFiles, pair.c1, pair.c2, T_K));
  }, `${pair.id}|${T_K}`, "choupoProps");
}

/** The engine's statement of an unlisted group pair, from the run's advisories
 *  or, failing that, from its log. */
function gapAdvisory(run: MethodRunState): string | null {
  const adv = run.result?.advisories?.find((a) => a.locus === "UNIFAC group interactions");
  if (adv) return adv.message;
  const m = /UNIFAC: the published interaction table [^\n]*/.exec(run.log ?? run.result?.log ?? "");
  return m ? m[0] : null;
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

const th = (s: React.ReactNode, k: string | number): JSX.Element => <Table.Th key={k}>{s}</Table.Th>;
const td = (s: React.ReactNode, k: string | number): JSX.Element => <Table.Td key={k}>{s}</Table.Td>;

/** Main groups in play, each with the index of one of its subgroups. */
function mainsOf(h: HandUnifac): { main: string; k: number }[] {
  const out: { main: string; k: number }[] = [];
  h.mainOf.forEach((m, k) => { if (!out.some((o) => o.main === m)) out.push({ main: m, k }); });
  return out;
}

export function UnifacTheoryTool(): JSX.Element {
  const [pairId, setPairId] = useState(UNIFAC_PAIRS[0]!.id);
  const [T, setT] = useState(323.15);
  const [x1, setX1] = useState(0.5);
  const pair = UNIFAC_PAIRS.find((p) => p.id === pairId) ?? UNIFAC_PAIRS[0]!;

  const run = useGammaRun(pair, T);
  const runGap = useGammaRun(UNIFAC_GAP_PAIR, T);
  const live: EngineRun = { mode: "live", case: UNIFAC_HOST, busy: run.busy, runKey: `${pair.id}|${T}` };
  const liveGap: EngineRun = { mode: "live", case: UNIFAC_HOST, busy: runGap.busy, runKey: `gap|${T}` };

  const scan: GammaScan | null = useMemo(
    () => parseGammaScan(run.result?.csvFiles?.[UNIFAC_SCAN_CSV]), [run.result]);
  const scanGap: GammaScan | null = useMemo(
    () => parseGammaScan(runGap.result?.csvFiles?.[UNIFAC_SCAN_CSV]), [runGap.result]);
  const row = scan ? scanRow(scan, x1) : null;
  const eg1 = scan && row !== null ? scan.g1[row]! : null;
  const eg2 = scan && row !== null ? scan.g2[row]! : null;

  const hand = useMemo(() => handUnifac(UNIFAC_TABLES, [pair.g1, pair.g2], T, [x1, 1 - x1]), [pair, T, x1]);
  const handGap = useMemo(
    () => handUnifac(UNIFAC_TABLES, [UNIFAC_GAP_PAIR.g1, UNIFAC_GAP_PAIR.g2], T, [0.5, 0.5]), [T]);

  const err = run.err ?? runGap.err;
  const alerts = err ? (
    <Alert color="red" variant="light" title="The run ended with an error">
      <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{err}</Text>
    </Alert>
  ) : null;

  const state = `${pair.n1} (1) + ${pair.n2} (2), T = ${T.toFixed(2)} K, x₁ = ${x1.toFixed(3)}`;

  // ---- the figure and its controls: first on the page -------------------------
  const figure = (
    <Stack gap="xs" data-card="unifac-figure">
      <Text size="xs" c={INK}>
        Activity coefficients of {pair.n1} (1) and {pair.n2} (2) at {T.toFixed(2)} K against the liquid mole
        fraction x₁ of {pair.n1} (mol/mol); logarithmic ordinate, dimensionless.  The pair and temperature
        controls re-run the engine; the composition control selects a row of the run.
      </Text>
      <Box style={{ display: "grid", gap: 14, gridTemplateColumns: "minmax(200px, 250px) 1fr" }}>
        <Stack gap={10}>
          <OriginMark of="assumption" set={["pair", "temperature T", "composition x₁"]} />
          <KnobField label="pair">
            <SegmentedControl orientation="vertical" fullWidth size="xs" value={pairId} onChange={setPairId}
              data={UNIFAC_PAIRS.map((p) => ({ value: p.id, label: PAIR_LABEL[p.id] ?? p.id }))} />
          </KnobField>
          <KnobField label={`temperature T = ${T.toFixed(2)} K`}>
            <Slider min={283.15} max={363.15} step={5} value={T} onChange={setT} label={null} />
          </KnobField>
          <KnobField label={`composition x₁ = ${x1.toFixed(3)}`}>
            <Slider min={0} max={1} step={0.025} value={x1} onChange={setX1} label={null} />
          </KnobField>
          {run.busy && (
            <Group gap={6} wrap="nowrap">
              <Loader size="xs" />
              <Text size="xs" c={INK}>computing the activity coefficients…</Text>
            </Group>
          )}
          <Stack gap={4}>
            <Badge variant="light" color="blue" tt="none">γ₁ = {fx(eg1, 4)}</Badge>
            <Badge variant="light" color="orange" tt="none">γ₂ = {fx(eg2, 4)}</Badge>
          </Stack>
        </Stack>
        <Box style={{ minWidth: 0 }}>
          <OriginMark of="engine" run={live}
            note="choupoProps, operation propertyScan1D with model UNIFAC, in a scratch copy of the case: its component list and its operation are replaced, its thermodynamic package is kept" />
          {scan ? (
            <XYPlot ylog
              series={[
                { name: `γ₁, ${pair.n1}`, color: C1, line: scan.x.map((x, i) => [x, scan.g1[i]!] as const),
                  points: row !== null ? [[scan.x[row]!, scan.g1[row]!] as const] : [] },
                { name: `γ₂, ${pair.n2}`, color: C2, line: scan.x.map((x, i) => [x, scan.g2[i]!] as const),
                  points: row !== null ? [[scan.x[row]!, scan.g2[row]!] as const] : [] },
              ]}
              xLabel={`x₁, mole fraction of ${pair.n1} in the liquid (mol/mol)`}
              yLabel="activity coefficient γ (-)"
              ariaLabel={`Activity coefficients of ${pair.n1} and ${pair.n2} against liquid composition, computed by the engine with UNIFAC`} />
          ) : (
            <Text size="sm" c={INK}>
              {run.busy ? "computing the activity coefficients…" : "the activity coefficients have yet to arrive"}
            </Text>
          )}
        </Box>
      </Box>
    </Stack>
  );

  // ---- Example 1: r and q -----------------------------------------------------
  const exampleSize = (
    <Example n={1} title="Volume and area parameters of the two molecules">
      <OriginMark of={["reference", "page"]}
        note="R, Q and the main groups are the catalogue record parameters/UNIFAC/groups.dat; the counts are each component's own record"
        arithmetic="r = Σ ν R; q = Σ ν Q; l = (z/2)(r − q) − (r − 1), z = 10" />
      <Text size="sm">
        {pair.n1} is {census(pair.g1)}; {pair.n2} is {census(pair.g2)}.
      </Text>
      <Table.ScrollContainer minWidth={440}>
        <Table withTableBorder withColumnBorders fz="xs" data-example-size="">
          <Table.Thead><Table.Tr>
            {["subgroup", "main group", "R", "Q", `ν in ${pair.n1}`, `ν in ${pair.n2}`].map(th)}
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {hand.groups.map((g, k) => (
              <Table.Tr key={g}>
                {[g, hand.mainOf[k], hand.R[k]!.toFixed(4), hand.Q[k]!.toFixed(3), hand.nu[0]![k], hand.nu[1]![k]].map(td)}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      <Text size="sm">
        {pair.n1}: r₁ = {fx(hand.r[0], 4)}, q₁ = {fx(hand.q[0], 3)}, l₁ = {fx(hand.l[0], 4)}.{" "}
        {pair.n2}: r₂ = {fx(hand.r[1], 4)}, q₂ = {fx(hand.q[1], 3)}, l₂ = {fx(hand.l[1], 4)}.
        The ratio q/r is {fx(hand.q[0]! / hand.r[0]!, 3)} and {fx(hand.q[1]! / hand.r[1]!, 3)}: the surface
        offered per unit of volume.
      </Text>
    </Example>
  );

  // ---- Example 2: the combinatorial part --------------------------------------
  const exampleComb = (
    <Example n={2} title="Combinatorial part at the composition set">
      <OriginMark of={["page", "assumption"]} set={["pair", "composition x₁"]}
        arithmetic="φᵢ/xᵢ = rᵢ/Σxⱼrⱼ; θᵢ/φᵢ = (qᵢ/Σxⱼqⱼ)/(rᵢ/Σxⱼrⱼ); ln γᵢᶜ = ln(φᵢ/xᵢ) + (z/2) qᵢ ln(θᵢ/φᵢ) + lᵢ − (φᵢ/xᵢ) Σxⱼlⱼ" />
      <Text size="sm" data-example-comb="">
        At x₁ = {x1.toFixed(3)}, with the parameters of Example 1: φ₁/x₁ = {fx(hand.phiOverX[0], 4)},
        θ₁/φ₁ = {fx(hand.thetaOverPhi[0], 4)}, ln γ₁ᶜ = {fx(hand.lnC[0], 4)}; φ₂/x₂ = {fx(hand.phiOverX[1], 4)},
        θ₂/φ₂ = {fx(hand.thetaOverPhi[1], 4)}, ln γ₂ᶜ = {fx(hand.lnC[1], 4)}.  The lattice coordination
        number is z = {UNIFAC_Z}.  The values are independent of temperature.
      </Text>
    </Example>
  );

  // ---- Example 3: the interaction factors -------------------------------------
  const mains = mainsOf(hand);
  const unlisted = (m: string, n: string): boolean => hand.absent.includes(`${m}/${n}`);
  const examplePsi = (
    <Example n={3} title="Interaction factors at the temperature set">
      <OriginMark of={["reference", "page", "assumption"]} set={["pair", "temperature T"]}
        note="a is the catalogue record parameters/UNIFAC/interactions.dat"
        arithmetic="Ψ(m,n) = exp(−a(m,n)/T); 1 within a main group" />
      {mains.length < 2 ? (
        <Text size="sm">
          Every subgroup of this pair belongs to the main group {mains[0]?.main}: all interaction factors are 1.
        </Text>
      ) : (
        <Table.ScrollContainer minWidth={440}>
          <Table withTableBorder withColumnBorders fz="xs" data-example-psi="">
            <Table.Thead><Table.Tr>
              {["main group m", "main group n", "a(m,n), K", `Ψ(m,n) at ${T.toFixed(2)} K`].map(th)}
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {mains.flatMap((m) => mains.filter((n) => n.main !== m.main).map((n) => (
                <Table.Tr key={`${m.main}/${n.main}`}>
                  {[m.main, n.main,
                    unlisted(m.main, n.main) ? "unlisted in the table; taken as 0" : hand.a[m.k]![n.k]!.toFixed(2),
                    hand.psi[m.k]![n.k]!.toFixed(4)].map(td)}
                </Table.Tr>
              )))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}
      <Text size="sm">
        The table is asymmetric: a(m,n) and a(n,m) are separate entries.  Subgroups of one main group have Ψ = 1.
      </Text>
    </Example>
  );

  // ---- Example 4: group fractions and group activity coefficients -------------
  const exampleGroups = (
    <Example n={4} title="Group fractions and group activity coefficients">
      <OriginMark of={["page", "assumption"]} set={["pair", "temperature T", "composition x₁"]}
        arithmetic="X(m) = Σᵢ ν(m,i) xᵢ / Σᵢ Σₙ ν(n,i) xᵢ; Θ(m) = Q(m) X(m) / Σₙ Q(n) X(n); ln Γ(k) = Q(k) [1 − ln Σ Θ(m) Ψ(m,k) − Σ Θ(m) Ψ(k,m) / Σ Θ(n) Ψ(n,m)]" />
      <Table.ScrollContainer minWidth={520}>
        <Table withTableBorder withColumnBorders fz="xs" data-example-groups="">
          <Table.Thead><Table.Tr>
            {["subgroup", "X, mixture", "Θ, mixture", "ln Γ, mixture", `ln Γ, pure ${pair.n1}`, `ln Γ, pure ${pair.n2}`].map(th)}
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {hand.groups.map((g, k) => (
              <Table.Tr key={g}>
                {[g, hand.Xmix[k]!.toFixed(4), hand.thetaMix[k]!.toFixed(4), hand.lnGmix[k]!.toFixed(4),
                  hand.nu[0]![k]! > 0 ? hand.lnGpure[0]![k]!.toFixed(4) : "–",
                  hand.nu[1]![k]! > 0 ? hand.lnGpure[1]![k]!.toFixed(4) : "–"].map(td)}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      <Text size="sm">
        {state}.  A dash marks a subgroup the pure component lacks; its reference value is unused.
      </Text>
    </Example>
  );

  // ---- Example 5: by hand and by the engine -----------------------------------
  const d1 = eg1 !== null ? Math.abs(hand.gamma[0]! - eg1) : null;
  const d2 = eg2 !== null ? Math.abs(hand.gamma[1]! - eg2) : null;
  const exampleGamma = (
    <Example n={5} title="Activity coefficients by hand and by the engine">
      <OriginMark of={["engine", "assumption"]} run={live} set={["pair", "temperature T", "composition x₁"]} />
      <OriginMark of="page" arithmetic="ln γᵢᴿ = Σₖ ν(k,i) [ln Γ(k) − ln Γ(k), pure i]; γᵢ = exp(ln γᵢᶜ + ln γᵢᴿ)" />
      <Table.ScrollContainer minWidth={520}>
        <Table withTableBorder withColumnBorders fz="xs" data-example-gamma="">
          <Table.Thead><Table.Tr>
            {["component", "ln γᶜ", "ln γᴿ", "γ, page", "γ, engine", "difference"].map(th)}
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr>
              {[pair.n1, fx(hand.lnC[0], 4), fx(hand.lnR[0], 4), fx(hand.gamma[0], 6), fx(eg1, 6),
                d1 !== null ? d1.toExponential(1) : "…"].map(td)}
            </Table.Tr>
            <Table.Tr>
              {[pair.n2, fx(hand.lnC[1], 4), fx(hand.lnR[1], 4), fx(hand.gamma[1], 6), fx(eg2, 6),
                d2 !== null ? d2.toExponential(1) : "…"].map(td)}
            </Table.Tr>
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      <Text size="sm">
        {state}.  The residual parts sum the rows of Example 4 with the counts of Example 1; the combinatorial
        parts are those of Example 2.  The engine's values are the row of its scan at this composition, printed
        to nine significant figures in its output.
      </Text>
    </Example>
  );

  // ---- Example 6: infinite dilution -------------------------------------------
  const n = scan ? scan.x.length : 0;
  const exampleInf = (
    <Example n={6} title="Activity coefficients at infinite dilution">
      <OriginMark of={["engine", "assumption"]} run={live} set={["pair", "temperature T"]}
        note="the first and the last row of the engine's scan, x₁ = 0 and x₁ = 1" />
      {scan && n > 1 ? (
        <Text size="sm" data-example-infinite="">
          {pair.n1} (1) + {pair.n2} (2) at {T.toFixed(2)} K: γ₁∞ = {fx(scan.g1[0], 3)} at x₁ = {fx(scan.x[0], 1)},
          where γ₂ = {fx(scan.g2[0], 3)}; γ₂∞ = {fx(scan.g2[n - 1], 3)} at x₁ = {fx(scan.x[n - 1], 1)},
          where γ₁ = {fx(scan.g1[n - 1], 3)}.  Their logarithms are {fx(Math.log(scan.g1[0]!), 3)} and{" "}
          {fx(Math.log(scan.g2[n - 1]!), 3)}.
        </Text>
      ) : (
        <Text size="sm" c="dimmed">The two values are read once the engine's scan is in hand.</Text>
      )}
    </Example>
  );

  // ---- Example 7: an unlisted group pair ----------------------------------------
  const advisory = gapAdvisory(runGap);
  const rowGap = scanGap ? scanRow(scanGap, 0.5) : null;
  const gp = UNIFAC_GAP_PAIR;
  const exampleGap = (
    <Example n={7} title="Ethyl acetate and perfluorooctane: an unlisted group pair">
      <OriginMark of={["reference", "page"]}
        note="the main-group pairs are looked up in the catalogue record parameters/UNIFAC/interactions.dat"
        arithmetic="every ordered pair of the main groups of the two molecules, looked up in the table" />
      <Text size="sm" data-example-gap="">
        {gp.n1} is {census(gp.g1)}; {gp.n2} is {census(gp.g2)}.  Their main groups
        are {mainsOf(handGap).map((m) => m.main).join(", ")}.  Unlisted in the
        table: {handGap.absent.length > 0 ? handGap.absent.join(", ") : "none"}.
      </Text>
      <OriginMark of={["engine", "assumption"]} run={liveGap} set={["temperature T"]}
        note="the same scan for this pair; the statement below is the engine's advisory for the run" />
      {advisory && (
        <Text size="xs" ff="monospace" data-example-advisory="" style={{ whiteSpace: "pre-wrap" }}>{advisory}</Text>
      )}
      {scanGap && rowGap !== null ? (
        <Text size="sm">
          At {T.toFixed(2)} K and x₁ = {fx(scanGap.x[rowGap], 3)} the engine gives γ₁ = {fx(scanGap.g1[rowGap], 4)} and
          γ₂ = {fx(scanGap.g2[rowGap], 4)}; the page's arithmetic with a = 0 for the unlisted pair
          gives {fx(handGap.gamma[0], 4)} and {fx(handGap.gamma[1], 4)}, of which the combinatorial parts
          are ln γ₁ᶜ = {fx(handGap.lnC[0], 4)} and ln γ₂ᶜ = {fx(handGap.lnC[1], 4)}.  The unlisted pair is athermal;
          the combinatorial part and the other group pairs keep their values, so
          the mixture does not become ideal.
        </Text>
      ) : (
        <Text size="sm" c="dimmed">The engine's values are read once its scan for this pair is in hand.</Text>
      )}
      <OriginMark of="page" arithmetic="the hand calculation of Examples 1 to 5 for this pair at x₁ = 0.5, with Ψ = 1 for the unlisted pair" />
    </Example>
  );

  // ---- the chapter: one section per quantity, titled by it -------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, k: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: UNIFAC_STEPS.find((s) => s.n === k)!.title, pieces: [{ kind: "step", n: k }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "activity-coefficient", title: UNIFAC_STEPS[0]!.title, pieces: [bench(figure), { kind: "step", n: 1 }] },
    section("group-parameters", 2, bench(exampleSize)),
    section("combinatorial", 3, bench(exampleComb)),
    section("interaction", 4, bench(examplePsi)),
    section("group-activity", 5, bench(exampleGroups)),
    section("residual", 6, bench(exampleGamma)),
    section("infinite-dilution", 7, bench(exampleInf)),
    section("unlisted-parameters", 8, bench(exampleGap)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "UNIFAC",
    question: UNIFAC_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">{state}: γ₁ = {fx(eg1, 3)}, γ₂ = {fx(eg2, 3)}.</Text>
        <OriginMark of={["engine", "assumption"]} run={live} set={["pair", "temperature T", "composition x₁"]} />
      </Group>
    ),
    steps: UNIFAC_STEPS, quiz: UNIFAC_QUIZ, limits: UNIFAC_LIMITS,
    blocks,
  };
  return <LessonDocument tool="unifac-theory" doc={doc} alerts={alerts} />;
}

export default UnifacTheoryTool;

export { UNIFAC_LIMITS, UNIFAC_OPENING, UNIFAC_QUIZ, UNIFAC_STEPS };
