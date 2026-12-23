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
  SOUR-WATER STRIPPING: SPECIATION AND THE REACTIVE COLUMN -- a handbook
  chapter with a live engine (C535, docs/design/c535-handbook-chapter.md).

  The chapter runs tutorials/steady/distillation/stripper02_sour_water_h2s
  (bundled identifier steady/distillation/stripper02_sour_water_h2s) in the
  browser, with one control written into the case's own dictionary by
  methodRun's textual override: the reflux ratio (the `refluxRatio` of the
  tower in system/flowsheetDict).

    * the main run is the case at the reflux ratio set: its per-stage profile
      (temperature, pH, molalities, mole fractions) feeds the figure and
      Examples 1 to 4;
    * the reflux sweep (eight runs, 0.3 to 1.0) is Example 5;
    * the stored result of the case at its own controls (reflux ratio 0.5) is
      the recorded paragraph of Example 4.  Its values are quoted by
      bin/curate/check_process_prose.py and check_lesson_typed_numbers.py and
      are kept as the golden prints them.

  The page computes no thermodynamic property: an apparent dissociation
  exponent, a charge balance, a share and an effective distribution ratio are
  its arithmetic, in sourWaterBench.ts, marked as the page's.  The text is in
  sourWaterLesson.ts.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { Alert, Badge, Box, Group, Loader, Slider, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun, useMethodRunSweep } from "../../case/methodRun.js";
import { XYPlot } from "./AdsorptionIsothermsTool.js";
import { KnobField } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark, type EngineRun } from "./origin.js";
import { StripperChargesFigure } from "./sourWaterFigures.js";
import {
  SOURWATER_LIMITS, SOURWATER_OPENING, SOURWATER_QUIZ, SOURWATER_STEPS,
} from "./sourWaterLesson.js";
import {
  chargeBalance, dictNumber, effectiveK, gammaH, molecularShare, pK1Apparent, pK1Record, profileOf,
  refluxOverride, SOURWATER_WITNESS, type Profile,
} from "./sourWaterBench.js";

const INK = "var(--mantine-color-dimmed)";
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;
const C_PH = "var(--mantine-color-blue-6)";

/** Reflux ratio of the control: 0.3 to 1.0 in steps of 0.1; the case's own value is 0.5. */
const R_MIN = 0.3, R_STEP = 0.1, R_STEPS = 7, R_DEFAULT = 2;
const rOf = (i: number): number => dictNumber(R_MIN + R_STEP * i);

const fx = (v: number | null | undefined, d: number): string =>
  (v !== null && v !== undefined && Number.isFinite(v) ? v.toFixed(d) : "…");
const fe = (v: number | null | undefined): string =>
  (v === null || v === undefined || !Number.isFinite(v) ? "…" : v === 0 ? "0" : Math.abs(v) < 1e-3 ? v.toExponential(3) : v.toPrecision(5));

/** The stored result of the case at its own controls, one cell per profile stage the golden pins
 *  (profile row index = stage - 1); a cell the golden does not pin is "n/p" (not pinned). */
export const SOURWATER_TABLE = [
  { q: "pH", s1: "8.4947876", s2: "8.2130876", s8: "7.6355899" },
  { q: "m_HCO3  [mol/kg]", s1: "n/p", s2: "0.14858030", s8: "7.6463758e-06" },
  { q: "m_HS  [mol/kg]", s1: "0", s2: "0.27828666", s8: "0.28899549" },
  { q: "m_H2Saq  [mol/kg]", s1: "0", s2: "n/p", s8: "0.007862483" },
  //  T: the golden pins the distillate and bottoms streams, which leave at the stage-1 and stage-8
  //  temperatures (356.19447 K and 371.45114 K in the profile, equal to its printed precision).
  { q: "T  [K]", s1: "356.194469110", s2: "n/p", s8: "371.451137452" },
] as const;

/** A stored value as the page draws it, five significant digits; "n/p" and "0" as they stand. */
const stored = (s: string): string => {
  const v = Number(s);
  return s === "n/p" || v === 0 ? s : Math.abs(v) < 1e-3 ? v.toExponential(4) : v.toPrecision(5);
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

const WAIT = (
  <Text size="sm" c="dimmed">The example is evaluated once the engine's runs are in hand.</Text>
);

const cell = (p: Profile, name: string, j: number): number | null => {
  const v = p[name]?.[j];
  return v !== undefined && Number.isFinite(v) ? v : null;
};

export function SourWaterTool(): JSX.Element {
  const [rStep, setRStep] = useState(R_DEFAULT);
  const R = rOf(rStep);

  const main = useMethodRun(SOURWATER_WITNESS, [refluxOverride(R)], `${R}`, "choupoSolve");
  const sets = useMemo(
    () => Array.from({ length: R_STEPS + 1 }, (_, i) => [refluxOverride(rOf(i))]), []);
  const sweep = useMethodRunSweep(SOURWATER_WITNESS, sets, "reflux", "choupoSolve");

  const live: EngineRun = { mode: "live", case: SOURWATER_WITNESS, busy: main.busy, runKey: `${R}` };
  const liveS: EngineRun = { mode: "live", case: SOURWATER_WITNESS, busy: sweep.busy, runKey: "reflux" };

  const prof = profileOf(main.result?.profiles, "tower");
  const N = prof ? prof.pH!.length : 0;
  const sweepProf = sweep.results.map((r) => profileOf(r?.profiles, "tower"));
  const sweepReady = sweepProf.length === R_STEPS + 1 && sweepProf.every((p) => p !== null);

  const errs = [main.err, ...sweep.errs].filter((e): e is string => !!e);
  const alerts = errs.length > 0 ? (
    <Alert color="red" variant="light" title="The engine stopped a run">
      <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{errs[0]}</Text>
    </Alert>
  ) : null;

  // ---- the figure and its control: first on the page --------------------------
  const series = useMemo(() => {
    if (!prof) return [];
    const pts = prof.pH!.map((v, j) => [j + 1, v] as const);
    return [{ name: "pH", color: C_PH, line: pts, points: pts }];
  }, [prof]);

  const figureBench = (
    <Stack gap="xs" data-card="sour-water-figure">
      <Text size="xs" c={INK}>
        pH of the liquid on each stage of the eight-stage reactive column, stage 1 at the top and stage 8 the
        reboiler, at a reflux ratio of {R.toFixed(1)} (the case's own value is 0.5).
      </Text>
      <Box style={{ display: "grid", gap: 14, gridTemplateColumns: "minmax(200px, 240px) 1fr" }}>
        <Stack gap={10}>
          <OriginMark of="assumption" set={["reflux ratio"]} />
          <KnobField label={`reflux ratio = ${R.toFixed(1)}`}>
            <Slider min={0} max={R_STEPS} step={1} value={rStep} onChange={setRStep} label={null} />
          </KnobField>
          {(main.busy || sweep.busy) && (
            <Group gap={6} wrap="nowrap">
              <Loader size="xs" />
              <Text size="xs" c={INK}>the engine is running the case…</Text>
            </Group>
          )}
          <Stack gap={4}>
            <Badge variant="light" tt="none">reboiler T = {fx(prof ? cell(prof, "T", N - 1) : null, 2)} K</Badge>
            <Badge variant="light" tt="none">pH: top {fx(prof ? cell(prof, "pH", 0) : null, 3)}, reboiler {fx(prof ? cell(prof, "pH", N - 1) : null, 3)}</Badge>
          </Stack>
        </Stack>
        <Box style={{ minWidth: 0 }}>
          <OriginMark of="engine" run={live} note="the case run in this browser at the reflux ratio set; the pH column of the tower's profile" />
          {prof ? (
            <XYPlot series={series} tight
              xLabel="stage (1 = top, 8 = reboiler)"
              yLabel="pH of the stage liquid"
              ariaLabel="pH of the liquid on each stage of the sour-water stripper, computed by the engine from the speciation of every stage" />
          ) : (
            <Text size="sm" c={INK}>{main.busy ? "the engine is running the case…" : "the engine's run has yet to arrive"}</Text>
          )}
        </Box>
      </Box>
    </Stack>
  );

  // ---- Example 1: apparent dissociation exponent of H2S(aq) ---------------------
  const exampleK1 = (
    <Example n={1} title="Apparent dissociation exponent of hydrogen sulfide on each stage">
      <OriginMark of="engine" run={live} set={["reflux ratio"]} note="the columns T, pH, m_H2Saq and m_HS of the tower's profile" />
      <OriginMark of="page" arithmetic="pK = pH − log10(m_HS/m_H2S), with the molalities of the profile; record exponent = log10 K_f(T0) + ΔH/(R ln 10)(1/T0 − 1/T) with log10 K_f(T0) = 6.994 and ΔH = −22175 J/mol of the record H2Saq-formation, T0 = 298.15 K, T the stage temperature" />
      {prof ? (
        <Table.ScrollContainer minWidth={560}>
          <Table withTableBorder withColumnBorders fz="xs" data-example-k1="">
            <Table.Thead><Table.Tr>
              <Table.Th>stage</Table.Th><Table.Th>T, K</Table.Th><Table.Th>pH</Table.Th>
              <Table.Th>m(H2S aq), mol/kg</Table.Th><Table.Th>m(HS-), mol/kg</Table.Th>
              <Table.Th>share as molecule</Table.Th><Table.Th>pK apparent</Table.Th><Table.Th>pK of the record</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {Array.from({ length: N }, (_, j) => {
                const T = cell(prof, "T", j), pH = cell(prof, "pH", j), mm = cell(prof, "m_H2Saq", j) ?? 0, mi = cell(prof, "m_HS", j) ?? 0;
                const sh = molecularShare(mi, mm), pk = pH !== null ? pK1Apparent(pH, mi, mm) : null;
                return (
                  <Table.Tr key={j}>
                    <Table.Td>{j + 1}</Table.Td><Table.Td>{fx(T, 2)}</Table.Td><Table.Td>{fx(pH, 4)}</Table.Td>
                    <Table.Td>{fe(mm)}</Table.Td><Table.Td>{fe(mi)}</Table.Td>
                    <Table.Td>{sh === null ? "no sulfide" : sh.toFixed(4)}</Table.Td>
                    <Table.Td>{pk === null ? "undefined" : pk.toFixed(3)}</Table.Td>
                    <Table.Td>{T !== null ? pK1Record(T).toFixed(3) : "…"}</Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      ) : WAIT}
      <Text size="sm">
        The two exponents differ by the logarithm of the ratio of activity coefficients, which the printed
        molalities do not contain.  A stage whose sulfide molalities are both zero has no exponent.
      </Text>
    </Example>
  );

  // ---- Example 2: charge balance --------------------------------------------------
  const exampleCharge = (
    <Example n={2} title="Charge balance and hydrogen-ion activity coefficient of each stage">
      <OriginMark of="engine" run={live} set={["reflux ratio"]} note="the species molalities m_NH4, m_H, m_HCO3, m_CO3, m_HS and m_OH and the pH of the tower's profile" />
      <OriginMark of="page" arithmetic="cations = m_NH4 + m_H; anions = m_HCO3 + 2 m_CO3 + m_HS + m_OH; relative difference = (cations − anions)/(cations + anions); γ_H = 10^(−pH)/m_H" />
      {prof ? (
        <Table.ScrollContainer minWidth={480}>
          <Table withTableBorder withColumnBorders fz="xs" data-example-charge="">
            <Table.Thead><Table.Tr>
              <Table.Th>stage</Table.Th><Table.Th>cations, mol(+)/kg</Table.Th><Table.Th>anions, mol(-)/kg</Table.Th>
              <Table.Th>relative difference</Table.Th><Table.Th>ionic strength, mol/kg</Table.Th><Table.Th>γ(H+)</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {Array.from({ length: N }, (_, j) => {
                const b = chargeBalance(prof, j);
                const g = gammaH(cell(prof, "pH", j) ?? NaN, cell(prof, "m_H", j) ?? 0);
                return (
                  <Table.Tr key={j}>
                    <Table.Td>{j + 1}</Table.Td><Table.Td>{fx(b.pos, 6)}</Table.Td><Table.Td>{fx(b.neg, 6)}</Table.Td>
                    <Table.Td>{b.rel.toExponential(1)}</Table.Td><Table.Td>{fx(cell(prof, "ionicStrength", j), 4)}</Table.Td>
                    <Table.Td>{fx(g, 3)}</Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      ) : WAIT}
      <Text size="sm">
        The electroneutrality equation holds to the precision of the printed molalities (eight digits), and the
        activity coefficient of the hydrogen ion that follows from the printed pH and molality is the
        coefficient the engine applied at the ionic strength of the stage.
      </Text>
    </Example>
  );

  // ---- Example 3: effective K-values ----------------------------------------------
  const COMPS = [["water", "water"], ["NH3", "NH3"], ["CO2", "CO2"], ["H2S", "H2S"]] as const;
  const exampleK = (
    <Example n={3} title="Effective distribution ratios of the apparent components on each stage">
      <OriginMark of="engine" run={live} set={["reflux ratio"]} note="the apparent mole fractions x_i and y_i of the tower's profile" />
      <OriginMark of="page" arithmetic="K_i = y_i/x_i, with the apparent liquid and vapour mole fractions of the profile" />
      {prof ? (
        <Table.ScrollContainer minWidth={420}>
          <Table withTableBorder withColumnBorders fz="xs" data-example-keff="">
            <Table.Thead><Table.Tr>
              <Table.Th>stage</Table.Th>
              {COMPS.map(([, label]) => <Table.Th key={label}>K({label})</Table.Th>)}
              <Table.Th>y(H2S)</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {Array.from({ length: N }, (_, j) => (
                <Table.Tr key={j}>
                  <Table.Td>{j + 1}</Table.Td>
                  {COMPS.map(([c, label]) => <Table.Td key={label}>{cell(prof, `x_${c}`, j) === 0 ? "none" : fe(effectiveK(prof, c, j))}</Table.Td>)}
                  <Table.Td>{fe(cell(prof, "y_H2S", j))}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      ) : WAIT}
      <Text size="sm">
        Each ratio is the apparent vapour mole fraction over the apparent liquid mole fraction of the stage,
        so that it contains the effect of the speciation of the liquid.  The ratio of H2S is zero on every
        stage that holds sulfide (the top stage is free of it), the vapour carrying no hydrogen sulfide under the volatile list of the case.
      </Text>
    </Example>
  );

  // ---- the stripper with its flows, beside the charge of every stage liquid ---------
  const flow = (n: string) => main.result?.streams.find((s) => s.name === n);
  const feed = flow("feed"), distillate = flow("distillate"), bottoms = flow("bottoms");
  const chargesFigure = prof && feed && distillate && bottoms ? (
    <StripperChargesFigure prof={prof} feed={feed} distillate={distillate} bottoms={bottoms}
      mark={<><OriginMark of="engine" run={live} set={["reflux ratio"]} note="the streams feed, distillate and bottoms, and the ion molalities of the tower's profile" />
        <OriginMark of="page" arithmetic="flow = F x_i, from kmol/s to kmol/h; charge = m_NH4; m_HCO3 + 2 m_CO3; m_HS" /></>} />
  ) : null;

  // ---- Example 4: the profile, live and recorded ------------------------------------
  const stages = N > 0 ? [0, 1, N - 1] : [];
  const exampleProfile = (
    <Example n={4} title="pH and sulfide and carbonate molalities down the column">
      <OriginMark of="engine" run={live} set={["reflux ratio"]} note="the columns pH, m_HCO3, m_HS, m_H2Saq and T of the tower's profile, at the reflux ratio set" />
      {prof ? (
        <Table.ScrollContainer minWidth={420}>
          <Table withTableBorder withColumnBorders fz="xs" data-example-profile="">
            <Table.Thead><Table.Tr>
              <Table.Th>quantity</Table.Th>
              {stages.map((j) => <Table.Th key={j}>stage {j + 1}</Table.Th>)}
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {([["pH", "pH"], ["m_HCO3, mol/kg", "m_HCO3"], ["m_HS, mol/kg", "m_HS"], ["m_H2Saq, mol/kg", "m_H2Saq"], ["T, K", "T"]] as const).map(([label, col]) => (
                <Table.Tr key={col}>
                  <Table.Td>{label}</Table.Td>
                  {stages.map((j) => <Table.Td key={j}>{col === "pH" ? fx(cell(prof, col, j), 5) : col === "T" ? fx(cell(prof, col, j), 3) : fe(cell(prof, col, j))}</Table.Td>)}
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      ) : WAIT}
      <Stack gap={4} data-example-recorded="">
        <OriginMark of="engine" run={{ mode: "recorded", case: "steady/distillation/stripper02_sour_water_h2s", commit: "9f045aa536" }}
          note="the stored result of the case, at its own controls (reflux ratio 0.5), read off the run's own profile" />
        <Text size="sm">
          Stored result of the case at its own controls, for comparison with the table above at the same
          settings.  Stages 1 (top), 2 (feed) and 8 (reboiler) of the profile; a cell marked n/p is a value
          the stored result does not pin.  The top stage carries no sulfide, so bicarbonate and bisulfide are
          followed from stage 2.  Its two temperatures are those of the distillate and bottoms streams,
          equal to the temperatures of the first and last stage of the profile.
        </Text>
        <Table.ScrollContainer minWidth={420}>
          <Table withTableBorder withColumnBorders fz="xs" data-example-recorded-table="">
            <Table.Thead><Table.Tr>
              <Table.Th>quantity</Table.Th><Table.Th>stage 1 (top)</Table.Th>
              <Table.Th>stage 2 (feed)</Table.Th><Table.Th>stage 8 (reboiler)</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {SOURWATER_TABLE.map((r) => (
                <Table.Tr key={r.q}>
                  <Table.Td>{r.q}</Table.Td><Table.Td>{stored(r.s1)}</Table.Td><Table.Td>{stored(r.s2)}</Table.Td><Table.Td>{stored(r.s8)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      </Stack>
    </Example>
  );

  // ---- Example 5: the reflux sweep ---------------------------------------------------
  const sw = sweepReady ? sweepProf.map((p, i) => ({
    R: rOf(i), top: cell(p!, "pH", 0), feed: cell(p!, "pH", 1), bot: cell(p!, "pH", p!.pH!.length - 1),
    hs: cell(p!, "m_HS", p!.pH!.length - 1), tb: cell(p!, "T", p!.pH!.length - 1),
  })) : null;
  const exampleSweep = (
    <Example n={5} title="pH of the top, feed and reboiler stages against the reflux ratio">
      <OriginMark of="engine" run={liveS} note="eight runs of the case, one per reflux ratio, in this browser" />
      {sw ? (
        <Table.ScrollContainer minWidth={460}>
          <Table withTableBorder withColumnBorders fz="xs" data-example-sweep="">
            <Table.Thead><Table.Tr>
              <Table.Th>reflux ratio</Table.Th><Table.Th>pH, stage 1</Table.Th><Table.Th>pH, stage 2</Table.Th>
              <Table.Th>pH, stage 8</Table.Th><Table.Th>m_HS, stage 8, mol/kg</Table.Th><Table.Th>T, stage 8, K</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {sw.map((r) => (
                <Table.Tr key={r.R}>
                  <Table.Td>{r.R.toFixed(1)}</Table.Td><Table.Td>{fx(r.top, 4)}</Table.Td><Table.Td>{fx(r.feed, 4)}</Table.Td>
                  <Table.Td>{fx(r.bot, 4)}</Table.Td><Table.Td>{fx(r.hs, 5)}</Table.Td><Table.Td>{fx(r.tb, 2)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      ) : WAIT}
      {sw && (
        <Text size="sm">
          Between a reflux ratio of {sw[0]!.R.toFixed(1)} and {sw[sw.length - 1]!.R.toFixed(1)} the pH of the
          reboiler stage goes from {fx(sw[0]!.bot, 3)} to {fx(sw[sw.length - 1]!.bot, 3)}, and that of the top
          stage from {fx(sw[0]!.top, 3)} to {fx(sw[sw.length - 1]!.top, 3)}.
        </Text>
      )}
    </Example>
  );

  // ---- the chapter: one section per quantity or method, titled by it -----------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: SOURWATER_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "weak-electrolyte-equilibria", title: SOURWATER_STEPS[0]!.title,
      pieces: [bench(figureBench), { kind: "step", n: 1 }, bench(exampleK1)] },
    section("speciation-equations", 2, bench(exampleCharge)),
    section("reactive-stage-k", 3, bench(exampleK)),
    section("ph-profile", 4, ...(chargesFigure ? [bench(chargesFigure)] : []), bench(exampleProfile), bench(exampleSweep)),
    section("anchors", 5),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Sour-water stripping: speciation and the reactive column",
    question: SOURWATER_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          At a reflux ratio of {R.toFixed(1)} the pH of the stage liquid is {fx(prof ? cell(prof, "pH", 0) : null, 3)} on
          the top stage and {fx(prof ? cell(prof, "pH", N - 1) : null, 3)} on the reboiler stage, whose temperature is{" "}
          {fx(prof ? cell(prof, "T", N - 1) : null, 2)} K.
        </Text>
        <OriginMark of="engine" run={live} set={["reflux ratio"]} />
      </Group>
    ),
    steps: SOURWATER_STEPS, quiz: SOURWATER_QUIZ, limits: SOURWATER_LIMITS,
    blocks,
  };
  return <LessonDocument tool="sour-water" doc={doc} alerts={alerts} />;
}

export default SourWaterTool;

export { SOURWATER_LIMITS, SOURWATER_OPENING, SOURWATER_QUIZ, SOURWATER_STEPS };
