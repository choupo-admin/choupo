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
  COSMO-SAC -- a handbook chapter (C535): the activity coefficient of a liquid
  mixture from the sigma-profiles of its molecules, one section per quantity,
  each relation as src/thermo/activityCoefficient/CosmoSac.cpp evaluates it.

  WHAT THE ENGINE COMPUTES HERE.  gamma_1 and gamma_2 of ethanol (1) and
  water (2) against composition at the temperature set, in a scratch copy of
  a bundled case: props/molecular/cosmoSAC01_water_ethanol for the 2002
  constants (its case-local profiles are synthetic teaching surrogates) and
  props/molecular/cosmoSAC03_ethanol_water_predictive for LVPP-HFTZVP-2018
  (open LVPP profiles).  cosmoSacHand.ts builds each copy.

  WHAT THE PAGE COMPUTES.  The engine publishes gamma and none of the
  intermediates, so the exchange energies, the segment activity coefficients,
  the two parts of ln gamma and the sweep counts in the worked examples are
  the page's arithmetic (cosmoSacHand.ts) on the profiles of the case-local
  records and on the constants read from CosmoSac.cpp itself, both imported as
  files.  Each is marked as the page's, and Example 6 sets the result beside
  the engine's.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { Alert, Badge, Box, Group, Loader, SegmentedControl, Slider, Stack, Table, Text, Title }
  from "@mantine/core";

import COSMO_CPP from "../../../../src/thermo/activityCoefficient/CosmoSac.cpp?raw";
import ETHANOL_2002 from "../../../../tutorials/props/molecular/cosmoSAC01_water_ethanol/constant/components/ethanol.dat?raw";
import WATER_2002 from "../../../../tutorials/props/molecular/cosmoSAC01_water_ethanol/constant/components/water.dat?raw";
import ETHANOL_LVPP from "../../../../tutorials/props/molecular/cosmoSAC03_ethanol_water_predictive/constant/components/ethanol.dat?raw";
import WATER_LVPP from "../../../../tutorials/props/molecular/cosmoSAC03_ethanol_water_predictive/constant/components/water.dat?raw";

import { filesToCaseFiles, tutorialByName } from "../../cases/tutorials.js";
import { useCaseFilesRun, type MethodRunState } from "../../case/methodRun.js";
import { XYPlot } from "./AdsorptionIsothermsTool.js";
import { KnobField } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark, type EngineRun } from "./origin.js";
import {
  COSMO_MAX_SWEEPS, COSMO_NGRID, COSMO_VARIANTS, cosmoConstantsFrom, cosmoScratchFiles, exchangeEnergy,
  handCosmo, parseCosmoSet, parseGammaScan, scanRow, sigmaAt,
  type CosmoConstants, type CosmoSet, type CosmoVariant, type GammaScan,
} from "./cosmoSacHand.js";
import { COSMO_LIMITS, COSMO_OPENING, COSMO_QUIZ, COSMO_STEPS } from "./cosmoSacTheoryLesson.js";

const INK = "var(--mantine-color-dimmed)";
const C1 = "var(--mantine-color-blue-6)", C2 = "var(--mantine-color-orange-7)";
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

/** The constants, read from the engine source. */
export const COSMO_CONSTANT_SETS = cosmoConstantsFrom(COSMO_CPP);

/** The components of the chapter: ethanol (1) and water (2), as each host case's own records spell them. */
export const COSMO_SETS: Readonly<Record<CosmoVariant["id"], readonly [CosmoSet, CosmoSet]>> = {
  "2002": [parseCosmoSet(ETHANOL_2002, "VT2005"), parseCosmoSet(WATER_2002, "VT2005")],
  lvpp: [parseCosmoSet(ETHANOL_LVPP, "LVPP-HFTZVP-2018"), parseCosmoSet(WATER_LVPP, "LVPP-HFTZVP-2018")],
};
export const COSMO_COMPONENTS = ["ethanol", "water"] as const;

const constantsOf = (id: CosmoVariant["id"]): CosmoConstants =>
  id === "2002" ? COSMO_CONSTANT_SETS.c2002 : COSMO_CONSTANT_SETS.lvpp;

const fx = (v: number | null | undefined, d: number): string =>
  (v !== null && v !== undefined && Number.isFinite(v) ? v.toFixed(d) : "…");
const ex = (v: number, d: number): string => v.toExponential(d);

/** One engine run: the gamma scan of ethanol + water at T under one variant. */
function useGammaRun(variant: CosmoVariant, T_K: number): MethodRunState {
  return useCaseFilesRun(() => {
    const host = tutorialByName(variant.host);
    if (!host?.files.rawFiles) throw new Error(`case '${variant.host}' is not in the bundled corpus`);
    return filesToCaseFiles(variant.host, cosmoScratchFiles(host.files.rawFiles, "ethanol", "water", T_K));
  }, `${variant.id}|${T_K}`, "choupoProps");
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

/** Bin of the grid nearest to a charge density. */
const binOf = (k: CosmoConstants, sigma: number): number => Math.round((sigma - k.sigmaMin) / k.dSigma);

/** Share of a component's area outside the hydrogen-bond cutoffs, on each side. */
function hbShares(k: CosmoConstants, s: CosmoSet): { neg: number; pos: number } {
  let neg = 0, pos = 0, tot = 0;
  s.profile.forEach((a, g) => {
    tot += a;
    if (sigmaAt(k, g) < -k.sigmaHB) neg += a;
    else if (sigmaAt(k, g) > k.sigmaHB) pos += a;
  });
  return { neg: neg / tot, pos: pos / tot };
}

export function CosmoSacTheoryTool(): JSX.Element {
  const [variantId, setVariantId] = useState<CosmoVariant["id"]>("lvpp");
  const [T, setT] = useState(298.15);
  const [x1, setX1] = useState(0.5);
  const variant = COSMO_VARIANTS.find((v) => v.id === variantId) ?? COSMO_VARIANTS[0]!;
  const other = COSMO_VARIANTS.find((v) => v.id !== variant.id)!;
  const k = constantsOf(variant.id);
  const sets = COSMO_SETS[variant.id];

  const run = useGammaRun(variant, T);
  const runOther = useGammaRun(other, T);
  const live = (v: CosmoVariant, r: MethodRunState): EngineRun => ({ mode: "live", case: v.host, busy: r.busy, runKey: `${v.id}|${T}` });
  const scan: GammaScan | null = useMemo(() => parseGammaScan(run.result?.csvFiles?.["gamma_cosmo.csv"]), [run.result]);
  const scanOther: GammaScan | null = useMemo(
    () => parseGammaScan(runOther.result?.csvFiles?.["gamma_cosmo.csv"]), [runOther.result]);
  const row = scan ? scanRow(scan, x1) : null;
  const eg1 = scan && row !== null ? scan.g1[row]! : null;
  const eg2 = scan && row !== null ? scan.g2[row]! : null;
  //  The hand calculation is made at the engine's own composition grid point.
  const xs = scan && row !== null ? scan.x[row]! : x1;
  const hand = useMemo(() => handCosmo(k, sets, T, [xs, 1 - xs]), [k, sets, T, xs]);

  const err = run.err ?? runOther.err;
  const alerts = err ? (
    <Alert color="red" variant="light" title="The run ended with an error">
      <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{err}</Text>
    </Alert>
  ) : null;

  const state = `ethanol (1) + water (2), ${variant.label}, T = ${T.toFixed(2)} K, x₁ = ${xs.toFixed(3)}`;
  const sigmas = useMemo(() => Array.from({ length: COSMO_NGRID }, (_, g) => sigmaAt(k, g)), [k]);

  // ---- the figure and its controls: first on the page -------------------------
  const figure = (
    <Stack gap="xs" data-card="cosmo-figure">
      <Text size="xs" c={INK}>
        Activity coefficients of ethanol (1) and water (2) at {T.toFixed(2)} K against the liquid mole fraction x₁
        of ethanol (mol/mol), under the constants of the {variant.label} set; logarithmic ordinate, dimensionless.
        The set and temperature controls re-run the engine; the composition control selects a row of the run.
      </Text>
      <Box style={{ display: "grid", gap: 14, gridTemplateColumns: "minmax(200px, 250px) 1fr" }}>
        <Stack gap={10}>
          <OriginMark of="assumption" set={["constant set", "temperature T", "composition x₁"]} />
          <KnobField label="constant set">
            <SegmentedControl orientation="vertical" fullWidth size="xs" value={variantId}
              onChange={(v) => setVariantId(v as CosmoVariant["id"])}
              data={COSMO_VARIANTS.map((v) => ({ value: v.id, label: v.label }))} />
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
          <OriginMark of="engine" run={live(variant, run)}
            note="choupoProps, operation propertyScan1D with model cosmoSAC, in a scratch copy of the case: its component list and its operation are replaced, its thermodynamic package is kept" />
          {scan ? (
            <XYPlot ylog
              series={[
                { name: "γ₁, ethanol", color: C1, line: scan.x.map((x, i) => [x, scan.g1[i]!] as const),
                  points: row !== null ? [[scan.x[row]!, scan.g1[row]!] as const] : [] },
                { name: "γ₂, water", color: C2, line: scan.x.map((x, i) => [x, scan.g2[i]!] as const),
                  points: row !== null ? [[scan.x[row]!, scan.g2[row]!] as const] : [] },
              ]}
              xLabel="x₁, mole fraction of ethanol in the liquid (mol/mol)"
              yLabel="activity coefficient γ (-)"
              ariaLabel="Activity coefficients of ethanol and water against liquid composition, computed by the engine with COSMO-SAC" />
          ) : (
            <Text size="sm" c={INK}>
              {run.busy ? "computing the activity coefficients…" : "the activity coefficients have yet to arrive"}
            </Text>
          )}
        </Box>
      </Box>
      <Box>
        <OriginMark of={["reference", "page"]}
          note="the profiles are the case-local component records of the host case; the page divides each bin by the cavity area"
          arithmetic="p_i(σ) = A_i(σ) / A_i, one value per bin of the grid" />
        <XYPlot
          series={[
            { name: "p(σ), ethanol", color: C1, line: sigmas.map((s, g) => [s, sets[0].profile[g]! / sets[0].area] as const) },
            { name: "p(σ), water", color: C2, line: sigmas.map((s, g) => [s, sets[1].profile[g]! / sets[1].area] as const) },
          ]}
          xLabel="screening charge density σ (e/Å²)"
          yLabel="fraction of the surface per bin p(σ) (-)"
          ariaLabel={`Sigma-profiles of ethanol and water of the ${variant.label} set`} />
      </Box>
    </Stack>
  );

  // ---- Example 1: the profiles --------------------------------------------------
  const exampleProfiles = (
    <Example n={1} title="Cavity data and sigma-profiles of ethanol and water">
      <OriginMark of={["reference", "page"]} set={["constant set"]}
        note="area, volume and profile are read from the component records of the host case"
        arithmetic="Σ A_i(σ) summed over the 51 bins; share = Σ over the bins beyond ±σ_HB / Σ over all bins" />
      <Table.ScrollContainer minWidth={520}>
        <Table withTableBorder withColumnBorders fz="xs" data-example-profiles="">
          <Table.Thead><Table.Tr>
            {["component", "A, Å²", "V, Å³", "Σ A(σ), Å²", "share σ < −σ_HB", "share σ > +σ_HB"].map(th)}
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {sets.map((s, i) => {
              const sh = hbShares(k, s);
              return (
                <Table.Tr key={COSMO_COMPONENTS[i]}>
                  {[COSMO_COMPONENTS[i], s.area.toFixed(3), s.volume.toFixed(3),
                    s.profile.reduce((a, b) => a + b, 0).toFixed(3), sh.neg.toFixed(4), sh.pos.toFixed(4)].map(td)}
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      <Text size="sm">
        The hydrogen-bond cutoff of the {variant.label} set is σ_HB = {k.sigmaHB} e/Å².  The screening charge σ is
        opposite in sign to the molecule's own surface charge, so the area beyond the cutoff on the positive side is
        the acceptor surface (lone pairs) and on the negative side the donor surface (polar hydrogen); the
        hydrogen-bond term of the exchange energy acts between the two.
      </Text>
    </Example>
  );

  // ---- Example 2: constants and exchange energies ---------------------------------
  const K2 = COSMO_CONSTANT_SETS.c2002, KL = COSMO_CONSTANT_SETS.lvpp;
  const constRows: readonly (readonly [string, number, number, string, string])[] = [
    ["a_eff", K2.aEff, KL.aEff, "Å²", "effective segment area"],
    ["α'", K2.alphaP, KL.alphaP, "kcal Å⁴/(mol e²)", "misfit constant"],
    ["c_HB", K2.cHB, KL.cHB, "kcal Å⁴/(mol e²)", "hydrogen-bond constant"],
    ["σ_HB", K2.sigmaHB, KL.sigmaHB, "e/Å²", "hydrogen-bond cutoff"],
    ["z", K2.z, KL.z, "-", "coordination number"],
    ["r₀", K2.r0, KL.r0, "Å³", "volume normalisation"],
    ["q₀", K2.q0, KL.q0, "Å²", "area normalisation"],
    ["R", K2.R, KL.R, "kcal/(mol K)", "gas constant in the units of the fitted constants"],
  ];
  const pairs: readonly (readonly [number, number])[] = [
    [0, 0], [0.01, 0.01], [0.02, 0.02], [0.005, -0.005], [0.012, -0.012], [0.02, -0.02],
  ];
  const exampleEnergy = (
    <Example n={2} title="Constants of the two sets and exchange energy of segment pairs">
      <OriginMark of={["reference", "page"]}
        note="the constants are the constexpr lines of src/thermo/activityCoefficient/CosmoSac.cpp, read from the file; for the LVPP-HFTZVP-2018 set a_eff and α' are formed from the inputs r_eff, f_pol and ε₀ declared there"
        arithmetic="a_eff = π r_eff²; α' = 0.3 f_pol a_eff^(3/2) / ε₀" />
      <Table.ScrollContainer minWidth={520}>
        <Table withTableBorder withColumnBorders fz="xs" data-example-constants="">
          <Table.Thead><Table.Tr>
            {["symbol", "2002", "LVPP-HFTZVP-2018", "unit", "quantity"].map(th)}
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {constRows.map(([sym, a, b, unit, what]) => (
              <Table.Tr key={sym}>{[sym, String(Number(a.toPrecision(7))), String(Number(b.toPrecision(7))), unit, what].map(td)}</Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      <OriginMark of={["page", "assumption"]} set={["constant set", "temperature T"]}
        arithmetic="misfit = (α'/2)(σ_m + σ_n)²; hydrogen bond = c_HB max(0, σ_acc − σ_HB) min(0, σ_don + σ_HB); ΔW is their sum" />
      <Table.ScrollContainer minWidth={520}>
        <Table withTableBorder withColumnBorders fz="xs" data-example-dw="">
          <Table.Thead><Table.Tr>
            {["σ_m, e/Å²", "σ_n, e/Å²", "misfit, kcal/mol", "hydrogen bond, kcal/mol", "ΔW, kcal/mol", `ΔW/RT at ${T.toFixed(2)} K`].map(th)}
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {pairs.map(([a, b]) => {
              const w = exchangeEnergy(k, a, b);
              const mis = 0.5 * k.alphaP * (a + b) * (a + b);
              return (
                <Table.Tr key={`${a}/${b}`}>
                  {[a.toFixed(3), b.toFixed(3), mis.toFixed(4), (w - mis).toFixed(4), w.toFixed(4), (w / (k.R * T)).toFixed(3)].map(td)}
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      <Text size="sm">
        Constants of the {variant.label} set.  A pair of equal densities of one sign is repelled by the misfit
        term; a pair of opposite densities cancels it, and beyond ±σ_HB the hydrogen-bond term lowers the energy
        below zero.
      </Text>
    </Example>
  );

  // ---- Example 3: segment activity coefficients -------------------------------------
  const probe = [-0.02, -0.01, 0, 0.01, 0.02];
  const exampleSegment = (
    <Example n={3} title="Segment activity coefficients of the mixture and of the pure liquids">
      <OriginMark of={["page", "assumption"]} set={["constant set", "temperature T", "composition x₁"]}
        arithmetic="Γ(σ_m) = 1 / Σ_n p(σ_n) Γ(σ_n) exp(−ΔW(σ_m, σ_n)/RT), damped fixed point from Γ = 1, tolerance 1e-8, cap 500 sweeps" />
      <Table.ScrollContainer minWidth={520}>
        <Table withTableBorder withColumnBorders fz="xs" data-example-segment="">
          <Table.Thead><Table.Tr>
            {["σ, e/Å²", "ln Γ, mixture", "ln Γ, pure ethanol", "ln Γ, pure water"].map(th)}
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {probe.map((s) => {
              const g = binOf(k, s);
              return (
                <Table.Tr key={s}>
                  {[sigmaAt(k, g).toFixed(3), hand.lnGmix[g]!.toFixed(4), hand.lnGpure[0]![g]!.toFixed(4),
                    hand.lnGpure[1]![g]!.toFixed(4)].map(td)}
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      <Text size="sm" data-example-sweeps="">
        {state}.  Sweeps used: mixture {hand.sweepsMix}, pure ethanol {hand.sweepsPure[0]}, pure water {hand.sweepsPure[1]};
        the cap is {COSMO_MAX_SWEEPS}.{" "}
        {[hand.sweepsMix, ...hand.sweepsPure].some((n) => n >= COSMO_MAX_SWEEPS)
          ? "A count equal to the cap marks a profile on which the fixed point had not reached the tolerance; the engine uses the values at the cap."
          : "Every solution reached the tolerance before the cap."}
      </Text>
    </Example>
  );

  // ---- Example 4: the residual part ------------------------------------------------------
  const exampleResidual = (
    <Example n={4} title="Residual part at the composition set">
      <OriginMark of={["page", "assumption"]} set={["constant set", "temperature T", "composition x₁"]}
        arithmetic="ln γᵢᴿ = (Aᵢ/a_eff) Σₖ pᵢ(σₖ) [ln Γ_S(σₖ) − ln Γᵢ(σₖ)]" />
      <Table.ScrollContainer minWidth={520}>
        <Table withTableBorder withColumnBorders fz="xs" data-example-residual="">
          <Table.Thead><Table.Tr>
            {["component", "A, Å²", "A/a_eff", "Σ p [ln Γ_S − ln Γ_i]", "ln γᴿ"].map(th)}
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {sets.map((s, i) => (
              <Table.Tr key={COSMO_COMPONENTS[i]}>
                {[COSMO_COMPONENTS[i], s.area.toFixed(3), (s.area / k.aEff).toFixed(3),
                  (hand.lnR[i]! * k.aEff / s.area).toFixed(5), hand.lnR[i]!.toFixed(4)].map(td)}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      <Text size="sm">{state}.  The mixture profile is the area-weighted average of the two profiles of Example 1.</Text>
    </Example>
  );

  // ---- Example 5: the combinatorial part ----------------------------------------------------
  const exampleComb = (
    <Example n={5} title="Combinatorial part at the composition set">
      <OriginMark of={["page", "assumption"]} set={["constant set", "composition x₁"]}
        arithmetic="r = V/r₀; q = A/q₀; l = (z/2)(r − q) − (r − 1); φᵢ/xᵢ = rᵢ/Σxⱼrⱼ; θᵢ/φᵢ = (qᵢ/Σxⱼqⱼ)/(rᵢ/Σxⱼrⱼ); ln γᵢᶜ = ln(φᵢ/xᵢ) + (z/2) qᵢ ln(θᵢ/φᵢ) + lᵢ − (φᵢ/xᵢ) Σxⱼlⱼ" />
      <Table.ScrollContainer minWidth={520}>
        <Table withTableBorder withColumnBorders fz="xs" data-example-comb="">
          <Table.Thead><Table.Tr>
            {["component", "r", "q", "l", "φ/x", "θ/φ", "ln γᶜ"].map(th)}
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {sets.map((_, i) => (
              <Table.Tr key={COSMO_COMPONENTS[i]}>
                {[COSMO_COMPONENTS[i], hand.r[i]!.toFixed(4), hand.q[i]!.toFixed(4), hand.l[i]!.toFixed(4),
                  hand.phiOverX[i]!.toFixed(4), hand.thetaOverPhi[i]!.toFixed(4), hand.lnC[i]!.toFixed(4)].map(td)}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      <Text size="sm">
        {state}.  The lattice coordination number is z = {k.z}; the parameters follow from the cavity volumes and
        areas of Example 1, and the values are independent of temperature.
      </Text>
    </Example>
  );

  // ---- Example 6: by hand and by the engine; infinite dilution -----------------------------------
  const d1 = eg1 !== null ? Math.abs(hand.gamma[0]! - eg1) : null;
  const d2 = eg2 !== null ? Math.abs(hand.gamma[1]! - eg2) : null;
  const n = scan ? scan.x.length : 0;
  const exampleGamma = (
    <Example n={6} title="Activity coefficients by hand and by the engine">
      <OriginMark of={["engine", "assumption"]} run={live(variant, run)} set={["constant set", "temperature T", "composition x₁"]} />
      <OriginMark of="page" arithmetic="γᵢ = exp(ln γᵢᶜ + ln γᵢᴿ), from Examples 4 and 5" />
      <Table.ScrollContainer minWidth={520}>
        <Table withTableBorder withColumnBorders fz="xs" data-example-gamma="">
          <Table.Thead><Table.Tr>
            {["component", "ln γᶜ", "ln γᴿ", "γ, page", "γ, engine", "difference"].map(th)}
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {COSMO_COMPONENTS.map((c, i) => (
              <Table.Tr key={c}>
                {[c, fx(hand.lnC[i], 4), fx(hand.lnR[i], 4), fx(hand.gamma[i], 6), fx(i === 0 ? eg1 : eg2, 6),
                  (i === 0 ? d1 : d2) !== null ? ex((i === 0 ? d1 : d2)!, 1) : "…"].map(td)}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      {scan && n > 1 ? (
        <Text size="sm" data-example-infinite="">
          At {T.toFixed(2)} K the first and the last row of the engine's scan give γ₁∞ = {fx(scan.g1[0], 3)} (ethanol in
          water, x₁ = {fx(scan.x[0], 1)}) and γ₂∞ = {fx(scan.g2[n - 1], 3)} (water in ethanol, x₁ = {fx(scan.x[n - 1], 1)}).
          Their logarithms are {fx(Math.log(scan.g1[0]!), 3)} and {fx(Math.log(scan.g2[n - 1]!), 3)}.  In the pure
          liquids the engine's rows give γ₂ = {fx(scan.g2[0], 6)} at x₁ = 0 and γ₁ = {fx(scan.g1[n - 1], 6)} at x₁ = 1.
        </Text>
      ) : (
        <Text size="sm" c="dimmed">The infinite-dilution values are read once the engine's scan is in hand.</Text>
      )}
    </Example>
  );

  // ---- Example 7: the two constant sets -------------------------------------------------------------
  const pair: readonly (readonly [CosmoVariant, GammaScan | null, MethodRunState])[] =
    [[variant, scan, run], [other, scanOther, runOther]];
  const exampleSets = (
    <Example n={7} title="Ethanol and water under the two constant sets">
      <OriginMark of={["engine", "assumption"]} run={live(variant, run)} set={["temperature T", "composition x₁"]}
        note="two engine runs at the same temperature, one per constant set, each in a scratch copy of its own host case" />
      <Table.ScrollContainer minWidth={520}>
        <Table withTableBorder withColumnBorders fz="xs" data-example-sets="">
          <Table.Thead><Table.Tr>
            {["constant set", "profiles", `γ₁ at x₁ = ${x1.toFixed(3)}`, `γ₂ at x₁ = ${x1.toFixed(3)}`, "γ₁∞", "γ₂∞"].map(th)}
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {[...pair].sort((a, b) => (a[0].id === "2002" ? -1 : 1) - (b[0].id === "2002" ? -1 : 1)).map(([v, s]) => {
              const r = s ? scanRow(s, x1) : null;
              return (
                <Table.Tr key={v.id}>
                  {[v.label, v.id === "2002" ? "synthetic surrogates" : "LVPP, open",
                    s && r !== null ? fx(s.g1[r], 4) : "…", s && r !== null ? fx(s.g2[r], 4) : "…",
                    s ? fx(s.g1[0], 3) : "…", s ? fx(s.g2[s.x.length - 1], 3) : "…"].map(td)}
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      <Text size="sm">
        The profiles of the 2002 row are the synthetic profiles of the case props/molecular/cosmoSAC01_water_ethanol;
        its numbers show the behaviour of the model and are no prediction.  The LVPP row uses the open profiles of the
        case props/molecular/cosmoSAC03_ethanol_water_predictive.
      </Text>
    </Example>
  );

  // ---- the chapter: one section per quantity, titled by it ---------------------------------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, kk: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: COSMO_STEPS.find((s) => s.n === kk)!.title, pieces: [{ kind: "step", n: kk }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "activity-coefficient", title: COSMO_STEPS[0]!.title, pieces: [bench(figure), { kind: "step", n: 1 }] },
    section("sigma-profile", 2, bench(exampleProfiles)),
    section("exchange-energy", 3, bench(exampleEnergy)),
    section("segment-activity", 4, bench(exampleSegment)),
    section("residual", 5, bench(exampleResidual)),
    section("combinatorial", 6, bench(exampleComb)),
    section("infinite-dilution", 7, bench(exampleGamma)),
    section("constant-sets", 8, bench(exampleSets)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "COSMO-SAC",
    question: COSMO_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">{state}: γ₁ = {fx(eg1, 3)}, γ₂ = {fx(eg2, 3)}.</Text>
        <OriginMark of={["engine", "assumption"]} run={live(variant, run)} set={["constant set", "temperature T", "composition x₁"]} />
      </Group>
    ),
    steps: COSMO_STEPS, quiz: COSMO_QUIZ, limits: COSMO_LIMITS,
    blocks,
  };
  return <LessonDocument tool="cosmo-sac-theory" doc={doc} alerts={alerts} />;
}

export default CosmoSacTheoryTool;

export { COSMO_LIMITS, COSMO_OPENING, COSMO_QUIZ, COSMO_STEPS };
